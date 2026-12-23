// Local member and staff workspace. Never run the demo seed or reset a previous session.
import { execFileSync } from "node:child_process";
import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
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
Object.assign(process.env, {
  NODE_ENV: "development",
  DATABASE_URL: "file:" + database,
  C2T_OTP_DELIVERY: "local",
  VITE_ENABLE_DEMO_ACCOUNTS: "false",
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
  const db = app.get(Database);
  await db.$transaction(async (tx) => {
    // Programme and RM permissions require a cohort. Do not repair or re-grant
    // access to accounts on restart, including ones suspended by an operator.
    if (
      (await tx.administrator.count()) ||
      (await tx.cohort.count()) ||
      (await tx.member.count())
    )
      return;
    const cohort = await tx.cohort.create({
      data: { number: 1, label: "C2T" },
    });
    for (const [name, role] of [
      ["admin", "P"],
      ["director", "D"],
      ["lead", "H"],
      ["rm", "R"],
      ["center", "C"],
      ["super", "S"],
    ]) {
      await tx.administrator.create({
        data: {
          contact: name + "@c2t.test",
          grants: {
            create: {
              role,
              state: "active",
              cohortId: role === "S" ? null : cohort.id,
              team: ["H", "R", "C"].includes(role) ? "main" : null,
              queue: role === "C" ? "th" : null,
              reason: "สิทธิ์เริ่มต้นสำหรับการทดสอบในเครื่อง",
            },
          },
        },
      });
    }
  });
  await app.listen(3781, "127.0.0.1");
  workspace = await startWorkspace({ mode: "sqlite", api: await app.getUrl() });
  console.log(
    "Member",
    workspace.memberUrl,
    "\nAdmin",
    workspace.adminUrl,
    "\nLocal OTP · admin@c2t.test",
  );
  for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, close);
} catch (error) {
  await close();
  throw error;
}
