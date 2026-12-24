import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const api = fileURLToPath(new URL("../apps/api", import.meta.url));
const dir = join(api, ".local", "pg-build");
mkdirSync(dir, { recursive: true });
const schema = join(dir, "schema.prisma");
writeFileSync(
  schema,
  readFileSync(join(api, "prisma/postgres/schema.prisma"), "utf8").replace(
    "../../.local/generated-postgres",
    "../../src/generated/postgres",
  ),
);
execFileSync(
  process.execPath,
  [
    fileURLToPath(
      new URL("../node_modules/prisma/build/index.js", import.meta.url),
    ),
    "generate",
    "--schema",
    schema,
  ],
  { cwd: dir, stdio: "inherit" },
);
