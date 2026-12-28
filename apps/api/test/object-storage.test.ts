import assert from "node:assert/strict";
import { test } from "node:test";
import { tmpdir } from "node:os";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import {
  getObject,
  isObjectKey,
  putObject,
  validateStorage,
} from "../src/storage/objects.js";
import { ServiceUnavailableException } from "@nestjs/common";

test("private object storage refuses invalid, missing and corrupt objects", async () => {
  const dir = await mkdtemp(join(tmpdir(), "c2t-objects-"));
  Object.assign(process.env, {
    C2T_STORAGE: "local",
    C2T_OBJECT_DIR: dir,
    NODE_ENV: "test",
  });
  try {
    const data = Buffer.from("test file");
    const [first, second] = await Promise.all(
      [1, 2].map(() => putObject(data, "text/plain")),
    );
    assert(first && isObjectKey(first));
    assert.equal(first, second);
    assert.deepEqual(await getObject(first), data);
    for (const bad of [
      "../x",
      first + "/other",
      first.toUpperCase(),
      "object:v1:" + "0".repeat(64),
    ])
      await assert.rejects(getObject(bad), ServiceUnavailableException);
    const sha = first.split(":")[2]!;
    await writeFile(join(dir, "v1", sha.slice(0, 2), sha), "wrong");
    await assert.rejects(getObject(first), ServiceUnavailableException);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("R2 errors never silently choose the database, local disk or another environment", () => {
  const env = process.env;
  Object.assign(env, { NODE_ENV: "production", C2T_STORAGE: "local" });
  assert.throws(validateStorage);
  Object.assign(env, {
    C2T_STORAGE: "r2",
    C2T_R2_AUTH: "wrangler",
    C2T_R2_ACCOUNT_ID: "a".repeat(32),
    C2T_R2_PREFIX: "dev",
    C2T_R2_BUCKET: "test-bucket",
  });
  assert.throws(validateStorage);
  env.C2T_R2_PREFIX = "prod";
  assert.throws(validateStorage);
  Object.assign(env, {
    C2T_R2_AUTH: "s3",
    C2T_R2_ACCESS_KEY_ID: "simulation",
    C2T_R2_SECRET_ACCESS_KEY: "",
  });
  assert.throws(validateStorage);
  env.C2T_R2_SECRET_ACCESS_KEY = "simulation";
  validateStorage();
  env.NODE_ENV = "development";
  assert.throws(validateStorage);
  env.C2T_R2_PREFIX = "../other";
  assert.throws(validateStorage);
  env.C2T_R2_PREFIX = "dev";
  env.C2T_R2_AUTH = "wrangler";
  validateStorage();
  env.C2T_OFFICE_TEST = "disposable";
  assert.throws(validateStorage);
});
