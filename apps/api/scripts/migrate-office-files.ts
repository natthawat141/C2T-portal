import { statSync } from "node:fs";
import { databaseUrl } from "../src/database/config.js";
import { Database } from "../src/database/database.module.js";
import { portalDb, PostgresDatabase } from "../src/database/postgres.js";
import {
  getObject,
  objectKey,
  putObject,
  validateStorage,
} from "../src/storage/objects.js";

type OfficeDatabase = Database | PostgresDatabase;
type LegacyFile = {
  id: string;
  scope: string;
  mime: string;
  body: Uint8Array | null;
};

// Run after the OfficeFile schema upgrade. Keep the original accessible until
// the destination returns the same bytes, without holding a DB lock over I/O.
export async function migrateOfficeFiles(
  db: OfficeDatabase,
  apply = false,
  storage = { putObject, getObject },
) {
  const counts = { found: 0, migrated: 0, invalid: 0, changed: 0 };
  // A dry run needs counts only. Never transfer the old file contents to
  // the operator's process just to inventory them.
  if (!apply) {
    const [inventory] = await db.$queryRaw<
      { found: bigint; invalid: bigint }[]
    >`
      SELECT count(*) AS found, count(*) FILTER (
        WHERE coalesce(length(body), 0) = 0 OR trim(mime) = ''
      ) AS invalid FROM "OfficeFile" WHERE "objectKey" IS NULL`;
    if (!inventory) throw new Error("Office file inventory unavailable");
    return {
      ...counts,
      found: Number(inventory.found),
      invalid: Number(inventory.invalid),
    };
  }
  let after = "";
  for (;;) {
    const [file] = await db.$queryRaw<LegacyFile[]>`
      SELECT id, scope, mime, body FROM "OfficeFile"
      WHERE "objectKey" IS NULL AND id > ${after} ORDER BY id LIMIT 1`;
    if (!file) return counts;
    counts.found++;
    after = file.id;
    if (!file.body?.length || !file.mime.trim()) {
      counts.invalid++;
      continue;
    }
    const bytes = Buffer.from(file.body);
    const key = await storage.putObject(bytes, file.mime);
    if (
      key !== objectKey(bytes) ||
      !(await storage.getObject(key)).equals(bytes)
    )
      throw new Error("Office file verification failed");

    // Existing SQLite installations have a NOT NULL constraint on body.
    const cleared = portalDb() ? null : Buffer.alloc(0);
    const updated = await db.$executeRaw`
      UPDATE "OfficeFile"
      SET "objectKey" = ${key}, "byteSize" = ${bytes.length}, body = ${cleared}
      WHERE id = ${file.id} AND scope = ${file.scope} AND mime = ${file.mime}
        AND "objectKey" IS NULL AND body = ${bytes}`;
    if (updated) counts.migrated++;
    else counts.changed++;
  }
}

async function run(apply: boolean) {
  const { DATABASE_URL, C2T_POSTGRES_URL, C2T_STORAGE } = process.env;
  if (Boolean(DATABASE_URL) === Boolean(C2T_POSTGRES_URL))
    throw new Error("Choose one database");
  if (DATABASE_URL && !statSync(databaseUrl().slice(5)).isFile())
    throw new Error("Choose an existing SQLite database");
  if (apply) {
    if (!C2T_STORAGE) throw new Error("Choose a storage destination");
    validateStorage();
  }
  const db = C2T_POSTGRES_URL ? new PostgresDatabase() : new Database();
  try {
    await db.onModuleInit();
    const counts = await migrateOfficeFiles(db, apply);
    console.log(JSON.stringify({ apply, ...counts }));
    if (counts.invalid || counts.changed) process.exitCode = 1;
  } finally {
    await db.onModuleDestroy();
  }
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !apply)
    throw new Error(
      "Usage: node dist/scripts/migrate-office-files.js [--apply]",
    );
  await run(apply).catch(() => {
    console.error(
      "Migration stopped. Select one existing, upgraded database via DATABASE_URL or C2T_POSTGRES_URL and set C2T_STORAGE for --apply. Verified copies can be safely resumed.",
    );
    process.exitCode = 1;
  });
}
