import { mkdtempSync, realpathSync, rmSync, existsSync } from "node:fs";
import { spawn, execFileSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import { createServer } from "node:net";
import { strict as assert } from "node:assert";
import { request } from "playwright";

const root = realpathSync(fileURLToPath(new URL("../../", import.meta.url)));
const api = join(root, "apps/api");
const bin = (name) => join(root, "node_modules/.bin", name);
const host = "http://127.0.0.1:3918";
export const memberAddress = "http://127.0.0.1:8920/office-member.html";
export const address = "http://127.0.0.1:8918/admin/office.html";
async function checkPort(port) {
  const server = createServer();
  await new Promise((res, rej) =>
    server.once("error", rej).listen(port, "127.0.0.1", res),
  );
  await new Promise((res) => server.close(res));
}
export async function sandbox(fn, ui = false, { mockRouter = false } = {}) {
  await checkPort(3918);
  if (ui) {
    await checkPort(8918);
    await checkPort(8920);
  }
  const dir = mkdtempSync(join(realpathSync(tmpdir()), "c2t-workspace-"));
  const env = {
    ...process.env,
    NODE_ENV: "development",
    C2T_OFFICE_TEST: "disposable",
    OPENROUTER_API_KEY: "",
    open_router_api_key: "",
    C2T_OFFICE_REVIEW: "local-only",
    DATABASE_URL: "file:" + join(dir, ".local/office-review.db"),
  };
  const run = (exe, args) =>
    execFileSync(bin(exe), args, { cwd: api, env, stdio: "inherit" });
  const active = [],
    clients = [];
  async function start(exe, args, cwd, url) {
    const p = spawn(exe, args, { cwd, env, stdio: "inherit" });
    active.push(p);
    for (let i = 0; i < 200; i++) {
      if (p.exitCode !== null) throw Error(exe + " exited " + p.exitCode);
      if (
        await fetch(url)
          .then((r) => r.ok)
          .catch(() => false)
      )
        return;
      await delay(80);
    }
    throw Error("Review server did not become ready at " + url);
  }
  try {
    if (!existsSync(join(api, "src/generated/prisma/client.ts")))
      run("prisma", ["generate"]);
    run("prisma", ["migrate", "deploy"]);
    run("tsc", ["-p", "tsconfig.office.json", "--pretty", "false"]);
    await start(
      process.execPath,
      [
        ...(mockRouter
          ? ["--import", new URL("./openrouter-mock.mjs", import.meta.url).href]
          : []),
        join(api, ".local/office-build/src/office-main.js"),
      ],
      dir,
      host + "/api/v1/office/accounts",
    );
    if (ui)
      await start(
        bin("vite"),
        ["--config", "vite.office.config.js", "--mode", "office"],
        join(root, "apps/admin"),
        address,
      );
    if (ui)
      await start(
        bin("vite"),
        ["--config", "vite.office.config.js", "--mode", "office"],
        join(root, "apps/member"),
        memberAddress,
      );
    async function role(id, cohort = "c1", r) {
      const client = await request.newContext({
        baseURL: host + "/api/v1/office/",
        extraHTTPHeaders: {
          origin: host,
          "x-office-window": randomUUID(),
          "x-office-review-tab": randomUUID().replaceAll("-", "").slice(0, 20),
        },
      });
      clients.push(client);
      const login = await client.post("session", { data: { id } });
      assert(login.ok(), id + " login " + login.status());
      const { contexts } = await login.json();
      const ctx = contexts.find(
        (c) => c.cohort === cohort && (!r || c.role === r),
      );
      assert(ctx, id + " has no access to " + cohort);
      const headers = { "x-office-grant": ctx.grant };
      const path = "cohorts/" + cohort;
      const fetchData = async () => {
        const res = await client.get(path, { headers });
        assert.equal(res.status(), 200, id + " load");
        return res.json();
      };
      const cmd = async (
        action,
        data,
        expected = 201,
        version,
        request = randomUUID(),
      ) => {
        const result = await client.post(path + "/actions/" + action, {
          headers,
          data: {
            request,
            version: version ?? (await fetchData()).version,
            data,
          },
        });
        const text = await result.text();
        assert.equal(
          result.status(),
          expected,
          id +
            " · " +
            action +
            " · " +
            (result.ok() ? "unexpected success" : text.slice(0, 160)),
        );
        return JSON.parse(text);
      };
      return { id, ctx, headers, client, path, get: fetchData, cmd };
    }
    await fn(role, dir);
  } finally {
    await Promise.all(clients.map((c) => c.dispose()));
    await Promise.all(
      active.map(async (p) => {
        if (p.exitCode !== null || p.signalCode !== null) return;
        const done = once(p, "exit");
        p.kill("SIGTERM");
        await done;
      }),
    );
    rmSync(dir, { recursive: true, force: true });
  }
}
