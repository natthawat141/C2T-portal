import { readFileSync } from "node:fs";
import pg from "pg";
import { install } from "./portal-schema.mjs";

const target = new URL(process.env.C2T_MIGRATION_URL || "about:blank");
if (
  !["postgresql:", "postgres:"].includes(target.protocol) ||
  target.search ||
  target.hash ||
  !target.username
)
  throw Error("Set C2T_MIGRATION_URL for the migration account");
const local = ["127.0.0.1", "localhost", "[::1]"].includes(target.hostname);
const client = new pg.Client({
  connectionString: target.href,
  ssl: local
    ? false
    : {
        rejectUnauthorized: true,
        ...(process.env.C2T_PG_CA
          ? { ca: readFileSync(process.env.C2T_PG_CA, "utf8") }
          : {}),
      },
});
try {
  await client.connect();
  await install(client, { newOnly: !process.argv.includes("--upgrade") });
  console.log(
    "Installed",
    (
      await client.query("SELECT name FROM c2t.schema_history ORDER BY name")
    ).rows.map((x) => x.name),
  );
} finally {
  await client.end();
}
