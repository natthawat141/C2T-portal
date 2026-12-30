import {
  constants,
  existsSync,
  lstatSync,
  realpathSync,
  statSync,
} from "node:fs";
import { mkdtemp, open, rm, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, sep } from "node:path";
import { databaseUrl } from "../src/database/config.js";
import { Database } from "../src/database/database.module.js";
import { portalDb, PostgresDatabase } from "../src/database/postgres.js";
import {
  getObject,
  isObjectKey,
  objectKey,
  putObject,
  validateStorage,
} from "../src/storage/objects.js";

type Source = Database | PostgresDatabase;
type Reference = { key: string; mime: string; size: number | bigint | null };

// The selected database snapshot is the manifest. Do not list the bucket or
// export unrelated uploads. Read metadata in one snapshot before network I/O.
async function references(db: Source) {
  const rows = portalDb()
    ? await db.$queryRaw<Reference[]>`
      SELECT "objectKey" AS key, mime, "byteSize" AS size FROM "OfficeFile"
      WHERE "objectKey" IS NOT NULL
      UNION ALL
      SELECT body->>'key', body->'file'->>'mime', (body->'file'->>'size')::integer
      FROM "OfficeFact" WHERE kind IN ('eventMaterial','staffAvatar')`
    : await (db as Database).$transaction(async (tx) => {
        const tables = await tx.$queryRaw<
          { name: string }[]
        >`SELECT name FROM sqlite_master WHERE type='table'`;
        const has = (name: string) => tables.some((t) => t.name === name);
        if (!["OfficeFile", "OfficeFact", "Member", "Enrollment"].some(has))
          throw new Error("No portal tables");
        const refs: Reference[] = [];
        if (has("OfficeFile"))
          refs.push(
            ...(await tx.$queryRaw<Reference[]>`
          SELECT objectKey AS key, mime, byteSize AS size FROM OfficeFile WHERE objectKey IS NOT NULL`),
          );
        if (has("OfficeFact"))
          refs.push(
            ...(await tx.$queryRaw<Reference[]>`
          SELECT json_extract(body,'$.key') AS key, json_extract(body,'$.file.mime') AS mime,
                 json_extract(body,'$.file.size') AS size FROM OfficeFact WHERE kind IN ('eventMaterial','staffAvatar')`),
          );
        const avatars: { url: string }[] = [];
        if (has("Member"))
          avatars.push(
            ...(await tx.$queryRaw<{ url: string }[]>`
          SELECT json_extract(profile,'$.avatarUrl') AS url FROM Member WHERE json_extract(profile,'$.avatarUrl') LIKE '/api/v1/community/avatar/%'`),
          );
        if (has("Enrollment"))
          avatars.push(
            ...(await tx.$queryRaw<{ url: string }[]>`
          SELECT json_extract(draft,'$.avatarUrl') AS url FROM Enrollment WHERE json_extract(draft,'$.avatarUrl') LIKE '/api/v1/community/avatar/%'`),
          );
        for (const { url } of avatars)
          refs.push({
            key: "object:v1:" + url.split("/").at(-1),
            mime: "image/jpeg",
            size: null,
          });
        return refs;
      });
  const unique = new Map<string, Reference>();
  for (const row of rows) {
    if (
      !isObjectKey(row.key) ||
      !row.mime ||
      !/^[\w.+-]+\/[\w.+-]+$/.test(row.mime)
    )
      throw new Error("Bad object metadata");
    const prior = unique.get(row.key);
    if (
      row.size !== null &&
      prior?.size != null &&
      Number(row.size) !== Number(prior.size)
    )
      throw new Error("Inconsistent file sizes");
    if (!prior || row.size !== null) unique.set(row.key, row);
  }
  return [...unique.values()];
}

function safePath(path: string) {
  if (
    !isAbsolute(path) ||
    path.split(sep).some((part) => part === ".." || part === ".") ||
    !basename(path)
  )
    throw new Error("Use an absolute path");
  const parent = realpathSync(dirname(path));
  for (let dir = parent; ; dir = dirname(dir)) {
    if (existsSync(join(dir, ".git")))
      throw new Error("Keep snapshots outside Git");
    if (dir === dirname(dir)) break;
  }
  const stat = statSync(parent);
  if (!stat.isDirectory() || (stat.mode & 0o022 && !(stat.mode & 0o1000)))
    throw new Error("Unsafe snapshot parent");
  return join(parent, basename(path));
}

function requirePrivate(path: string) {
  const s = lstatSync(path);
  if (
    !s.isDirectory() ||
    s.mode & 0o077 ||
    s.uid !== process.getuid?.() ||
    existsSync(join(path, ".git"))
  )
    throw new Error("Use a private snapshot directory");
}

function verify(row: Reference, bytes: Buffer) {
  if (
    !bytes.length ||
    (row.size != null && Number(row.size) !== bytes.length) ||
    objectKey(bytes) !== row.key
  )
    throw new Error("Snapshot integrity check failed");
}

async function readCopy(path: string, row: Reference) {
  const handle = await open(
    path,
    constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK,
  );
  try {
    const s = await handle.stat();
    if (
      !s.isFile() ||
      s.nlink !== 1 ||
      s.uid !== process.getuid?.() ||
      s.mode & 0o077 ||
      s.size > 50 * 1024 * 1024
    )
      throw new Error("Invalid snapshot file");
    const bytes = await handle.readFile();
    verify(row, bytes);
    return bytes;
  } finally {
    await handle.close();
  }
}

export async function transferObjects(
  db: Source,
  mode: "--export" | "--import",
  path: string,
  apply = false,
) {
  let folder = safePath(path);
  const refs = await references(db);
  if (apply) {
    if (!process.env.C2T_STORAGE) throw new Error("Specify storage");
    validateStorage();
  }
  const file = (row: Reference) =>
    join(folder, row.key.slice("object:v1:".length));
  if (mode === "--export") {
    if (apply) {
      folder = await mkdtemp(folder + "-");
      requirePrivate(folder);
      try {
        for (const row of refs) {
          const bytes = await getObject(row.key);
          verify(row, bytes);
          await writeFile(file(row), bytes, { flag: "wx", mode: 0o600 });
          await readCopy(file(row), row);
        }
      } catch (error) {
        // This invocation owns the newly allocated private directory only.
        await rm(folder, { recursive: true, force: true });
        throw error;
      }
    }
  } else {
    requirePrivate(folder);
    // Refuse incomplete or corrupt backups before the first destination write.
    for (const row of refs) await readCopy(file(row), row);
    if (apply)
      for (const row of refs) {
        const bytes = await readCopy(file(row), row);
        if ((await putObject(bytes, row.mime)) !== row.key)
          throw new Error("Unexpected destination key");
        verify(row, await getObject(row.key));
      }
  }
  return {
    mode,
    apply,
    objects: refs.length,
    ...(mode === "--export" && apply && { folder }),
  };
}

async function run() {
  const [mode, path, flag, ...extra] = process.argv.slice(2);
  if (
    (mode !== "--import" && mode !== "--export") ||
    !path ||
    (flag !== undefined && flag !== "--apply") ||
    extra.length
  )
    throw new Error("Invalid arguments");
  const { DATABASE_URL, C2T_POSTGRES_URL } = process.env;
  if (
    Boolean(DATABASE_URL) === Boolean(C2T_POSTGRES_URL) ||
    (DATABASE_URL && !statSync(databaseUrl().slice(5)).isFile())
  )
    throw new Error("Select one database snapshot");
  const db = portalDb() ? new PostgresDatabase() : new Database();
  try {
    await db.onModuleInit();
    console.log(
      JSON.stringify(await transferObjects(db, mode, path, flag === "--apply")),
    );
  } finally {
    await db.onModuleDestroy();
  }
}
if (import.meta.main)
  await run().catch(() => {
    console.error(
      "Object transfer stopped. Select one database, configured storage and a private location outside Git. Check snapshot completeness and integrity. Usage: transfer-objects.js --export /absolute/prefix | --import /absolute/folder [--apply]",
    );
    process.exitCode = 1;
  });
