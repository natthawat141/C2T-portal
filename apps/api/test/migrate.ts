import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export function migrateTestDatabase() {
  if (!process.env.DATABASE_URL?.startsWith("file:")) {
    throw new Error("Set an explicit SQLite test database before migrating");
  }
  const cli = new URL(
    "build/index.js",
    import.meta.resolve("prisma/package.json"),
  );
  execFileSync(process.execPath, [fileURLToPath(cli), "migrate", "deploy"], {
    cwd: new URL("../../", import.meta.url),
    stdio: "pipe",
  });
}
