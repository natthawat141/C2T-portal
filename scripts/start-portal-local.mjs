import { devStorage } from "./dev-storage.mjs";
import { accessSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { existsSync } from "node:fs";
import { resolve } from "node:path";

// Only this entry point registers the synthetic staff directory. The normal
// API still owns OTP verification, session rotation and all grant checks.
export async function createLocalPortal() {
  const env = process.env;
  const loopback = ["127.0.0.1", "localhost"];
  if (
    env.NODE_ENV !== "development" ||
    env.C2T_OTP_DELIVERY !== "local" ||
    env.C2T_PUBLIC_ORIGIN ||
    !env.C2T_POSTGRES_URL ||
    !loopback.includes(new URL(env.C2T_POSTGRES_URL).hostname)
  )
    throw Error(
      "Local roles require development, local OTP and loopback PostgreSQL",
    );

  env.C2T_WEB_ROOT = resolve(".local/portal-dev");
  accessSync(resolve(env.C2T_WEB_ROOT, "member/index.html"));
  if (
    !readFileSync(
      resolve(env.C2T_WEB_ROOT, "admin/office.html"),
      "utf8",
    ).includes("c2t-local-workspace")
  )
    throw Error(
      "Run npm run build:portal:local before starting the local Workspace",
    );

  const { createApp } = await import("../apps/api/dist/src/application.js");
  const { Database } =
    await import("../apps/api/dist/src/database/database.module.js");
  const { workSession } =
    await import("../apps/api/dist/src/admin/office/access.js");
  const { Facts } = await import("../apps/api/dist/src/admin/office/facts.js");
  const app = await createApp();
  const db = app.get(Database);
  async function profiles(tx) {
    const staff = await tx.administrator.findMany({
      where: { enabled: true, contact: { endsWith: "@c2t.test" } },
      select: { id: true, contact: true },
      orderBy: { contact: "asc" },
    });
    // An empty sandbox still uses the standard first-run Root validation.
    const first = env.C2T_FIRST_ROOT?.trim().toLowerCase();
    if (
      !staff.length &&
      first?.endsWith("@c2t.test") &&
      !(await tx.administrator.count()) &&
      !(await tx.cohort.count())
    )
      return [
        { contact: first, title: "Root Admin", role: "X", name: "เริ่มรุ่นแรก" },
      ];
    const system = await Facts.load(tx, "system");
    const cohorts = await tx.cohort.findMany({
      select: { id: true, number: true },
    });
    const numbers = new Map(cohorts.map((c) => [c.id, c.number]));
    const rows = [];
    for (const { id, contact } of staff) {
      try {
        const me = await workSession(tx, system, { staff: id });
        for (const { role, title, name, cohort, grant } of me.contexts) {
          if (numbers.has(cohort))
            rows.push({
              id,
              contact,
              name,
              role,
              title,
              cohort,
              grant,
              number: numbers.get(cohort),
            });
        }
      } catch (e) {
        if (e.getStatus?.() !== 403) throw e;
      }
    }
    const rank = (role) => ({ X: 0, R: 1, B: 2 })[role] ?? 3;
    return rows.sort(
      (a, b) => a.number - b.number || rank(a.role) - rank(b.role),
    );
  }

  app
    .getHttpAdapter()
    .get("/api/v1/office/local-profiles", async (req, res) => {
      if (
        !loopback.includes(req.hostname) ||
        req.socket.remoteAddress !== "127.0.0.1" ||
        req.get("forwarded") ||
        req.get("x-forwarded-for") ||
        req.get("x-forwarded-host") ||
        (req.get("sec-fetch-site") &&
          req.get("sec-fetch-site") !== "same-origin") ||
        (req.get("origin") && req.get("origin") !== "http://" + req.get("host"))
      )
        return res.sendStatus(403);
      try {
        res.json(await db.$transaction(profiles));
      } catch {
        res.sendStatus(503);
      }
    });
  return app;
}

if (import.meta.main) {
  if (!process.env.C2T_STORAGE) Object.assign(process.env, devStorage());
  const port = Number(process.env.PORT ?? 3781);
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw Error("Invalid PORT");
  // Only the loopback launcher may read the shared developer file. Do not import
  // the full environment or forward anything to Vite, a test or the browser.
  const file = resolve("../.env.local");
  if (
    process.env.OPENROUTER_API_KEY === undefined &&
    process.env.open_router_api_key === undefined &&
    existsSync(file)
  ) {
    const local = parseEnv(readFileSync(file, "utf8"));
    const key = local.OPENROUTER_API_KEY || local.open_router_api_key;
    if (key?.trim()) process.env.OPENROUTER_API_KEY = key.trim();
  }
  const app = await createLocalPortal();
  app.enableShutdownHooks();
  await app.listen(port, "127.0.0.1");
  console.log("Local C2T Workspace · http://127.0.0.1:" + port + "/admin/");
}
