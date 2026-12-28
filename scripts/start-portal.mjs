import { resolve } from "node:path";
import { verifyPortalAssets } from "./portal-assets.mjs";
if (!process.env.C2T_POSTGRES_URL) throw Error("Missing C2T_POSTGRES_URL");
process.env.C2T_WEB_ROOT = resolve(process.env.C2T_WEB_ROOT || ".local/portal");
verifyPortalAssets(process.env.C2T_WEB_ROOT);
await import("../apps/api/dist/src/main.js");
