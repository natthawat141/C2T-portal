import { readFileSync, readdirSync } from "node:fs";
import { createHash } from "node:crypto";

const base = new URL(
  "../apps/api/prisma/postgres/migrations/",
  import.meta.url,
);
const migrationNames = readdirSync(base)
  .filter((x) => /^\d+_/.test(x))
  .sort();
function migration(name) {
  const source = readFileSync(new URL(name + "/migration.sql", base), "utf8");
  return { source, digest: createHash("sha256").update(source).digest("hex") };
}

export function currentHistory(history) {
  return (
    history.length === migrationNames.length &&
    migrationNames.every(
      (name, i) =>
        history[i].name === name &&
        history[i].digest === migration(name).digest,
    )
  );
}

export async function install(client, { newOnly = false, beforeCommit } = {}) {
  await client.query("BEGIN");
  try {
    await client.query("SELECT pg_advisory_xact_lock(342781010)");
    const exists = (
      await client.query("SELECT to_regnamespace('c2t') IS NOT NULL AS present")
    ).rows[0].present;
    if (exists && newOnly) throw Error("C2T_SCHEMA_EXISTS");
    if (!exists) {
      await client.query(
        "CREATE SCHEMA c2t; REVOKE ALL ON SCHEMA c2t FROM PUBLIC; CREATE TABLE c2t.schema_history(name text PRIMARY KEY,digest text NOT NULL,applied_at timestamptz NOT NULL DEFAULT now())",
      );
    }
    await client.query(
      "SET LOCAL search_path = c2t, pg_catalog; SET LOCAL TIME ZONE 'UTC'",
    );
    const history = (
      await client.query(
        "SELECT name,digest FROM c2t.schema_history ORDER BY name",
      )
    ).rows;
    if (history.some((h, i) => migrationNames[i] !== h.name))
      throw Error("C2T_UNKNOWN_VERSION");
    for (const [i, name] of migrationNames.entries()) {
      const { source, digest } = migration(name);
      if (history[i]) {
        if (history[i].digest !== digest) throw Error("C2T_MIGRATION_DRIFT");
        continue;
      }
      const sql =
        name === "0001_baseline"
          ? source
              .replace(/^BEGIN;$/m, "")
              .replace(/^COMMIT;$/m, "")
              .replace('CREATE SCHEMA IF NOT EXISTS "public";', "")
          : source;
      await client.query(sql);
      await client.query(
        "INSERT INTO schema_history(name,digest) VALUES($1,$2)",
        [name, digest],
      );
    }
    if (beforeCommit) await beforeCommit(client);
    await client.query("COMMIT");
  } catch (e) {
    await client.query("ROLLBACK");
    throw e;
  }
}
