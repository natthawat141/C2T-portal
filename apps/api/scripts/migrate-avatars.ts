import { existsSync } from "node:fs";
import { UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "../src/generated/prisma/client.js";
import { Database } from "../src/database/database.module.js";
import { databaseUrl } from "../src/database/config.js";
import { avatarBytes, avatarReference } from "../src/member/avatar.js";
import {
  getObject,
  putObject,
  validateStorage,
} from "../src/storage/objects.js";

// SQLite stores the shared profile on Member and an unpublished draft on each
// Enrollment. Update just the image if it hasn't changed while copying.
export async function migrateAvatars(db: Database, apply = false) {
  const counts = { found: 0, migrated: 0, invalid: 0, changed: 0 };
  for (const [table, column, owner] of [
    [Prisma.sql`"Member"`, Prisma.sql`profile`, Prisma.sql`id`],
    [Prisma.sql`"Enrollment"`, Prisma.sql`draft`, Prisma.sql`memberId`],
  ] as const) {
    let after = "";
    for (;;) {
      const rows = await db.$queryRaw<
        { id: string; ownerId: string; avatar: string }[]
      >`SELECT id, ${owner} AS ownerId, json_extract(${column}, '$.avatarUrl') AS avatar
         FROM ${table} WHERE id > ${after}
         AND json_extract(${column}, '$.avatarUrl') LIKE 'data:%'
         ORDER BY id LIMIT 25`;
      if (!rows.length) break;
      for (const row of rows) {
        counts.found++;
        after = row.id;
        try {
          const bytes = avatarBytes(row.avatar);
          const { key, url } = avatarReference(row.ownerId, bytes);
          if (!apply) continue;
          await putObject(bytes, "image/jpeg");
          if (!(await getObject(key)).equals(bytes))
            throw new Error("Avatar verification failed");
          const updated = await db.$executeRaw`UPDATE ${table}
            SET ${column} = json_set(${column}, '$.avatarUrl', ${url})
            WHERE id = ${row.id} AND json_extract(${column}, '$.avatarUrl') = ${row.avatar}`;
          if (updated) counts.migrated++;
          else counts.changed++;
        } catch (error) {
          if (!(error instanceof UnprocessableEntityException)) throw error;
          counts.invalid++;
        }
      }
    }
  }
  return counts;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const apply = args.length === 1 && args[0] === "--apply";
  if (args.length && !apply)
    throw new Error("Usage: node dist/scripts/migrate-avatars.js [--apply]");
  if (process.env.C2T_POSTGRES_URL || !existsSync(databaseUrl().slice(5)))
    throw new Error("Select an existing SQLite member database");
  if (apply) {
    if (!process.env.C2T_STORAGE) throw Error("Choose a storage destination");
    validateStorage();
  }
  const db = new Database();
  try {
    const counts = await migrateAvatars(db, apply);
    console.log(JSON.stringify({ apply, ...counts }));
    if (counts.changed || counts.invalid) process.exitCode = 1;
  } catch {
    console.error(
      "Avatar migration stopped. Verified copies can be safely resumed.",
    );
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
}
