import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { preview } from "vite";

const servers = [];
async function serve(name) {
  const root = resolve("apps", name);
  const server = await preview({
    root,
    logLevel: "error",
    preview: { host: "127.0.0.1", port: 0 },
  });
  servers.push(server);
  return server.resolvedUrls.local[0];
}

async function checkAssets(app, forbidden) {
  const assets = resolve("apps", app, "dist/assets");
  for (const name of await readdir(assets)) {
    assert.doesNotMatch(name, /DemoWorkspace|DevRolePicker|rm-demo/);
    if (!name.endsWith(".js") && !name.endsWith(".css")) continue;
    const file = await readFile(resolve(assets, name), "utf8");
    assert.ok(
      !forbidden.test(file),
      app + " unexpected bundle content in " + name,
    );
  }
}

await checkAssets(
  "member",
  /staff-shell|ConnectedAdmin|เลือกบทบาททดสอบ|เข้าสู่ระบบเจ้าหน้าที่/,
);
await checkAssets(
  "admin",
  /MemberPortalLayout|c2t\.preview|@c2t\.test|กรอกรหัสทดสอบ|เลือกบทบาททดสอบ|เริ่มเดโมใหม่/,
);

const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});
try {
  const member = await serve("member");
  const admin = await serve("admin");
  assert.notEqual(new URL(member).origin, new URL(admin).origin);
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(10000);
  const errors = [],
    sessions = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.startsWith("/api/")) {
      sessions.push(url.pathname);
      return route.fulfill({ status: 401, json: { code: "UNAUTHORIZED" } });
    }
    if (![new URL(member).origin, new URL(admin).origin].includes(url.origin))
      return route.abort();
    return route.continue();
  });

  await page.goto(new URL("admin?dev=roles", member).href);
  await page.waitForURL(/\/login/);
  assert.match(await page.title(), /Member Portal/);
  assert.equal(await page.getByLabel("อีเมลเจ้าหน้าที่").count(), 0);
  assert.ok(!sessions.some((path) => path.includes("/admin/")));
  sessions.length = 0;
  await page.goto(admin + "?dev=roles&view=members");
  await page.getByLabel("อีเมลเจ้าหน้าที่").waitFor();
  assert.equal(await page.getByLabel("อีเมลเจ้าหน้าที่").inputValue(), "");
  assert.equal(await page.getByText(/สลับบทบาท|เลือกบทบาททดสอบ/).count(), 0);
  assert.deepEqual(sessions, ["/api/v1/admin/session"]);
  assert.deepEqual(errors, []);
  console.log(
    "Separate production previews passed. Member excludes staff routes. Admin requires staff login and omits dev roles.",
  );
} finally {
  await browser.close();
  await Promise.all(servers.map((server) => server.close()));
}
