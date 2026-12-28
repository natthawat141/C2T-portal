// Dedicated loopback review environment. No production credentials or shared database.
import {
  officeEnvironment,
  ensureOfficeClients,
} from "./office-environment.mjs";
import { devStorage } from "./dev-storage.mjs";
import { spawn, spawnSync } from "node:child_process";
import { lstatSync, mkdirSync, realpathSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
const root = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const api = join(root, "apps/api");
const admin = join(root, "apps/admin");
const local = join(api, ".local");
const bin = (name) => join(root, "node_modules/.bin", name);
const { tools: env, api: apiEnv } = officeEnvironment(
  process.env,
  "file:./.local/office-review.db",
);
const url = "http://127.0.0.1:8917/admin/office.html";
async function available(port) {
  const s = createServer();
  return new Promise((resolve, reject) => {
    s.once("error", () =>
      reject(
        new Error(
          "Port " +
            port +
            " is already in use. Leave the existing session running and use " +
            url +
            " if it is C2T Office.",
        ),
      ),
    );
    s.listen(port, "127.0.0.1", () => s.close(resolve));
  });
}
function prepare(cmd, args) {
  const result = spawnSync(bin(cmd), args, { cwd: api, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(cmd + " exited without completing setup");
}
await available(3917);
await available(8917);
await available(8919);
mkdirSync(local, { recursive: true, mode: 0o700 });
if (realpathSync(local) !== local)
  throw new Error("Office review requires a local directory");
for (const filename of [
  "office-review.db",
  "office-review.db-wal",
  "office-review.db-shm",
  "office-review.db-journal",
  "office-build",
]) {
  const stat = lstatSync(join(local, filename), { throwIfNoEntry: false });
  if (
    stat &&
    (stat.isSymbolicLink() ||
      (filename === "office-build"
        ? !stat.isDirectory()
        : !stat.isFile() || stat.nlink !== 1))
  )
    throw new Error("Unexpected file at " + filename);
}
ensureOfficeClients(api, env);
prepare("prisma", ["migrate", "deploy"]);
prepare("tsc", ["-p", "tsconfig.office.json", "--pretty", "false"]);
const children = new Set();
let stopping = false;
function stop(exit) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exit;
  for (const p of children)
    if (p.exitCode === null && !p.killed) p.kill("SIGTERM");
}
function start(exe, args, cwd, stdio = "inherit", childEnv = env) {
  const p = spawn(exe, args, { env: childEnv, cwd, stdio });
  children.add(p);
  p.on("error", (err) => {
    console.error(err.message);
    stop(1);
  });
  p.on("exit", (code) => {
    children.delete(p);
    stop(code ?? 1);
  });
  return p;
}
process.once("SIGTERM", () => stop(0));
process.once("SIGINT", () => stop(0));
const server = start(
  process.execPath,
  [".local/office-build/src/office-main.js"],
  api,
  ["ignore", "pipe", "inherit"],
  { ...apiEnv, ...devStorage() },
);
let ready = false;
server.stdout.on("data", (buf) => {
  process.stdout.write(buf);
  if (!ready && buf.toString().includes("C2T Office API") && !stopping) {
    ready = true;
    start(
      bin("vite"),
      ["--config", "vite.office.config.js", "--mode", "office"],
      admin,
    );
    start(
      bin("vite"),
      ["--config", "vite.office.config.js", "--mode", "office"],
      join(root, "apps/member"),
    );
    console.log("Open " + url);
    console.log("Member app http://127.0.0.1:8919/home?as=c1-e1");
  }
});
