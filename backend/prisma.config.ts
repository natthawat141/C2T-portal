import { closeSync, mkdirSync, openSync } from "node:fs";
import { dirname } from "node:path";
import { defineConfig } from "prisma/config";
import { databaseUrl } from "./src/database/config.js";

const url = databaseUrl();
// The SQLite schema engine needs a file on first deploy. Never truncate an existing database.
if (process.argv.includes("migrate")) {
  const file = url.slice("file:".length);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  closeSync(openSync(file, "a", 0o600));
}
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url },
});
