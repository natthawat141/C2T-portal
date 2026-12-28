import { resolve } from "node:path";
import { accessSync, readFileSync } from "node:fs";
if (!process.env.C2T_POSTGRES_URL) throw Error("Missing C2T_POSTGRES_URL");
process.env.C2T_WEB_ROOT = resolve(process.env.C2T_WEB_ROOT || ".local/portal");
for (const page of ["admin/office.html", "member/index.html"])
  accessSync(resolve(process.env.C2T_WEB_ROOT, page));
if (
  readFileSync(
    resolve(process.env.C2T_WEB_ROOT, "admin/office.html"),
    "utf8",
  ).includes("c2t-local-workspace")
)
  throw Error("Local Workspace assets require start:portal:local");
await import("../apps/api/dist/src/main.js");
