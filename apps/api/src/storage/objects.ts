import { wranglerObject } from "./wrangler.js";
import { ServiceUnavailableException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import {
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export function objectKey(data: Buffer) {
  return "object:v1:" + createHash("sha256").update(data).digest("hex");
}

export function isObjectKey(value: unknown): value is string {
  return typeof value === "string" && /^object:v1:[0-9a-f]{64}$/.test(value);
}

function settings() {
  const env = process.env;
  const mode = env.C2T_STORAGE ?? "local";
  const production = env.NODE_ENV === "production";
  if (mode === "local" && !production)
    return {
      mode,
      dir: resolve(env.C2T_OBJECT_DIR || ".local/objects"),
    } as const;
  const account = env.C2T_R2_ACCOUNT_ID;
  const bucket = env.C2T_R2_BUCKET;
  const prefix = env.C2T_R2_PREFIX;
  const accessKeyId = env.C2T_R2_ACCESS_KEY_ID;
  const secretAccessKey = env.C2T_R2_SECRET_ACCESS_KEY;
  if (
    mode !== "r2" ||
    !account ||
    !/^[a-f0-9]{32}$/.test(account) ||
    !bucket ||
    !/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket) ||
    !prefix ||
    !/^[a-z0-9][a-z0-9_-]{0,62}$/.test(prefix) ||
    (production ? prefix !== "prod" : prefix === "prod")
  )
    throw new Error("Configure private R2 object storage for this environment");
  if (
    env.C2T_R2_AUTH === "wrangler" &&
    env.NODE_ENV === "development" &&
    prefix === "dev" &&
    !env.C2T_OFFICE_TEST
  )
    return { mode: "wrangler", account, bucket, prefix } as const;
  if (
    (env.C2T_R2_AUTH && env.C2T_R2_AUTH !== "s3") ||
    !accessKeyId?.trim() ||
    !secretAccessKey?.trim()
  )
    throw new Error("Configure the bucket-scoped R2 S3 access key and secret");
  return {
    mode,
    account,
    bucket,
    prefix,
    accessKeyId,
    secretAccessKey,
  } as const;
}

export function validateStorage() {
  settings();
}

type Remote = Extract<ReturnType<typeof settings>, { mode: "r2" }>;
let active: { config: Remote; client: S3Client } | undefined;
function client(config: Remote) {
  if (!active || JSON.stringify(active.config) !== JSON.stringify(config)) {
    active?.client.destroy();
    active = {
      config,
      client: new S3Client({
        endpoint: "https://" + config.account + ".r2.cloudflarestorage.com",
        region: "auto",
        credentials: {
          accessKeyId: config.accessKeyId,
          secretAccessKey: config.secretAccessKey,
        },
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
        maxAttempts: 2,
      }),
    };
  }
  return active.client;
}

function relativePath(key: string) {
  if (!isObjectKey(key)) throw new Error("Invalid object reference");
  const sha = key.slice("object:v1:".length);
  return "v1/" + sha.slice(0, 2) + "/" + sha;
}

function unavailable() {
  return new ServiceUnavailableException(
    "เปิดหรือบันทึกไฟล์ไม่ได้ชั่วคราว กรุณาลองอีกครั้ง",
  );
}

// Keys are immutable by content. Access always goes through the owning record,
// never a public bucket URL or a client-supplied storage path.
export async function putObject(bytes: Buffer, mime: string): Promise<string> {
  const key = objectKey(bytes);
  const path = relativePath(key);
  const config = settings();
  try {
    if (config.mode === "local") {
      const target = resolve(config.dir, path);
      await mkdir(dirname(target), { recursive: true, mode: 0o700 });
      const temp = target + "." + randomUUID();
      try {
        await writeFile(temp, bytes, { flag: "wx", mode: 0o600 });
        await rename(temp, target);
      } finally {
        await unlink(temp).catch(() => undefined);
      }
    } else if (config.mode === "wrangler") {
      await wranglerObject(
        config.account,
        config.bucket + "/" + config.prefix + "/" + path,
        { bytes, mime },
      );
    } else {
      await client(config).send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: config.prefix + "/" + path,
          Body: bytes,
          ContentType: mime,
          ContentMD5: createHash("md5").update(bytes).digest("base64"),
        }),
        { abortSignal: AbortSignal.timeout(90000) },
      );
    }
    return key;
  } catch {
    throw unavailable();
  }
}

export async function getObject(key: string): Promise<Buffer> {
  const config = settings();
  try {
    const path = relativePath(key);
    let data: Buffer;
    if (config.mode === "local")
      data = await readFile(resolve(config.dir, path));
    else if (config.mode === "wrangler")
      data = await wranglerObject(
        config.account,
        config.bucket + "/" + config.prefix + "/" + path,
      );
    else {
      const { Body, ContentLength } = await client(config).send(
        new GetObjectCommand({
          Bucket: config.bucket,
          Key: config.prefix + "/" + path,
        }),
        { abortSignal: AbortSignal.timeout(90000) },
      );
      if (!Body || !ContentLength || ContentLength > 50 * 1024 * 1024) {
        if (Body && "destroy" in Body) Body.destroy();
        throw unavailable();
      }
      data = Buffer.from(await Body.transformToByteArray());
    }
    if (objectKey(data) !== key) throw unavailable();
    return data;
  } catch {
    throw unavailable();
  }
}
