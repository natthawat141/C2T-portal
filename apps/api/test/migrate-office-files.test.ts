import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { migrateOfficeFiles } from "../scripts/migrate-office-files.js";
import { Database } from "../src/database/database.module.js";
import { getObject, objectKey, putObject } from "../src/storage/objects.js";

test("office file migration verifies each copy and resumes without replacing changed or migrated rows", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "c2t-files-"));
  const env = {
    NODE_ENV: "test",
    C2T_POSTGRES_URL: "",
    DATABASE_URL: "file:" + join(dir, "files.db"),
    C2T_STORAGE: "local",
    C2T_OBJECT_DIR: join(dir, "objects"),
  };
  Object.assign(process.env, env);
  const db = new Database();
  t.after(async () => {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  });

  await db.$executeRaw`CREATE TABLE "OfficeFile" (
    id TEXT PRIMARY KEY, scope TEXT NOT NULL, mime TEXT NOT NULL,
    body BLOB NOT NULL, "objectKey" TEXT, "byteSize" INTEGER)`;
  const original = Buffer.from("%PDF-1.4 sample");
  const replacement = Buffer.from("%PDF-1.4 update");
  await db.$executeRaw`INSERT INTO "OfficeFile" (id, scope, mime, body)
    VALUES ('a', 'c1', 'application/pdf', ${original})`;
  const read = async () => {
    const [row] = await db.$queryRaw<
      { body: Uint8Array; objectKey: string | null; byteSize: number | null }[]
    >`SELECT body, "objectKey", "byteSize" FROM "OfficeFile" WHERE id='a'`;
    assert(row);
    return { ...row, body: Buffer.from(row.body) };
  };
  const script = fileURLToPath(
    new URL("../scripts/migrate-office-files.js", import.meta.url),
  );
  const cli = (...args: string[]) =>
    spawnSync(process.execPath, [script, ...args], {
      cwd: dir,
      env,
      encoding: "utf8",
    });
  const dry = cli();
  assert.equal(dry.status, 0, dry.stderr);
  assert.deepEqual(JSON.parse(dry.stdout), {
    apply: false,
    found: 1,
    migrated: 0,
    invalid: 0,
    changed: 0,
  });
  assert(!existsSync(env.C2T_OBJECT_DIR));
  assert.equal(cli("--apply", "typo").status, 1);
  env.C2T_STORAGE = "";
  assert.equal(cli("--apply").status, 1);
  env.C2T_STORAGE = "local";
  assert(!existsSync(env.C2T_OBJECT_DIR));

  await assert.rejects(
    migrateOfficeFiles(db, true, {
      putObject,
      getObject: async () => replacement,
    }),
    /verification failed/,
  );
  assert.deepEqual(await read(), {
    body: original,
    objectKey: null,
    byteSize: null,
  });

  const raced = await migrateOfficeFiles(db, true, {
    putObject,
    getObject: async (key) => {
      await db.$executeRaw`UPDATE "OfficeFile" SET body=${replacement} WHERE id='a'`;
      return getObject(key);
    },
  });
  assert.equal(raced.changed, 1);
  assert.deepEqual(await read(), {
    body: replacement,
    objectKey: null,
    byteSize: null,
  });

  const applied = cli("--apply");
  assert.equal(applied.status, 0, applied.stderr);
  assert.equal(JSON.parse(applied.stdout).migrated, 1);
  assert.deepEqual(await read(), {
    body: Buffer.alloc(0),
    objectKey: objectKey(replacement),
    byteSize: replacement.length,
  });
  assert.deepEqual(await getObject(objectKey(replacement)), replacement);
  assert.equal((await migrateOfficeFiles(db, true)).found, 0);

  await db.$executeRaw`INSERT INTO "OfficeFile" (id, scope, mime, body)
    VALUES ('b', 'c2', 'application/pdf', X'')`;
  assert.equal((await migrateOfficeFiles(db)).invalid, 1);
  assert.equal((await migrateOfficeFiles(db, true)).invalid, 1);
});
