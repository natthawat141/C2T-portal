import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function migrateTestDatabase() {
  if (!process.env.DATABASE_URL?.startsWith("file:")) {
    throw new Error("Set an explicit SQLite test database before migrating");
  }
  // The Nest provider prioritizes PostgreSQL over DATABASE_URL. SQLite
  // integration suites must never inherit a developer's Portal connection.
  process.env.C2T_POSTGRES_URL = "";
  process.env.C2T_PUBLIC_ORIGIN = "";
  process.env.C2T_OFFICE_REVIEW = "";
  const cli = new URL(
    "build/index.js",
    import.meta.resolve("prisma/package.json"),
  );
  execFileSync(process.execPath, [fileURLToPath(cli), "migrate", "deploy"], {
    cwd: new URL("../../", import.meta.url),
    stdio: "pipe",
  });
}
