// Local member and staff workspace. Never run the demo seed or reset a previous session.
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { devStorage } from "./dev-storage.mjs";
import { startWorkspace } from "./workspace.mjs";

if (process.env.NODE_ENV && process.env.NODE_ENV !== "development")
  throw new Error("This workspace is only for local development.");

const api = realpathSync(
  fileURLToPath(new URL("../apps/api/", import.meta.url)),
);
const local = join(api, ".local");
const database = join(local, "portal-clean.db");
mkdirSync(local, { recursive: true, mode: 0o700 });
if (realpathSync(local) !== local) throw new Error("Local directory required.");
for (const suffix of ["", "-wal", "-shm", "-journal"]) {
  const entry = lstatSync(database + suffix, { throwIfNoEntry: false });
  if (entry && (!entry.isFile() || entry.nlink !== 1))
    throw new Error("Unexpected SQLite file in local workspace.");
}
for (const key of Object.keys(process.env))
  if (key.startsWith("C2T_R2_")) delete process.env[key];
Object.assign(process.env, {
  ...devStorage(),
  NODE_ENV: "development",
  DATABASE_URL: "file:" + database,
  C2T_POSTGRES_URL: "",
  C2T_PUBLIC_ORIGIN: "",
  C2T_OFFICE_REVIEW: "",
  C2T_OTP_DELIVERY: "local",
  VITE_ENABLE_DEMO_ACCOUNTS: "false",
  VITE_C2T_LOCAL_SETUP: "true",
});
const prisma = new URL(
  "build/index.js",
  import.meta.resolve("prisma/package.json"),
);
execFileSync(process.execPath, [fileURLToPath(prisma), "migrate", "deploy"], {
  cwd: api,
  stdio: "inherit",
});

const { createApp } = await import("../apps/api/dist/src/application.js");
const { Database } =
  await import("../apps/api/dist/src/database/database.module.js");
const app = await createApp();
let workspace;
async function close() {
  await workspace?.close();
  await app.close();
}

try {
  const { installLocalSetup } = await import("./local-setup.mjs");
  installLocalSetup(app, app.get(Database));
  await app.listen(3781, "127.0.0.1");
  workspace = await startWorkspace({ mode: "sqlite", api: await app.getUrl() });
  console.log(
    "Member",
    workspace.memberUrl,
    "\nAdmin",
    workspace.adminUrl,
    "\nLocal OTP · @c2t.test",
  );
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, close);
} catch (error) {
  await close();
  throw error;
}
