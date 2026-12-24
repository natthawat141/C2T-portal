import { resolve } from "node:path";
import { accessSync } from "node:fs";
if (!process.env.C2T_POSTGRES_URL) throw Error("Missing C2T_POSTGRES_URL");
process.env.C2T_WEB_ROOT = resolve(process.env.C2T_WEB_ROOT || ".local/portal");
for (const page of ["admin/office.html", "member/index.html"])
  accessSync(resolve(process.env.C2T_WEB_ROOT, page));
await import("../apps/api/dist/src/main.js");
