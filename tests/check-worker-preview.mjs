import assert from "node:assert/strict";
import { mkdir, readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

const origin = new URL(process.env.PREVIEW_URL || "http://127.0.0.1:8787")
  .origin;
assert.ok(
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(origin) ||
    origin === "https://c2t-portal.bill-natthawat.workers.dev",
);
const dist = "apps/member/dist-worker-preview";
for (const file of await readdir(dist, {
  recursive: true,
  withFileTypes: true,
})) {
  if (file.isDirectory()) continue;
  assert.ok(file.isFile());
  assert.doesNotMatch(file.name, /^(?:office|admin)/i);
  assert.match(
    file.name,
    /^(?:_headers|index\.html|manifest\.webmanifest|[\w.-]+\.(?:css|js|ttf|woff2?|png|jpg|webp|svg|ico))$/,
  );
  if (file.name.endsWith(".js")) {
    const source = await readFile(join(file.parentPath, file.name), "utf8");
    assert.ok(
      !/\/api\/v1\/office|c2t\.member\.enrollment|DevRolePicker|staff-shell|\bDATABASE_URL\b|localhost:3781/.test(
        source,
      ),
      file.name,
    );
  }
}
const html = await readFile(join(dist, "index.html"), "utf8");
const script = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
assert.ok(script);
const out = process.env.SHOT_DIR;
if (out) await mkdir(out, { recursive: true });
const errors = [];
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH,
});

async function visit(width, height, saved = {}) {
  const page = await browser.newPage({
    viewport: { width, height },
    hasTouch: width < 600,
    isMobile: width < 600,
    reducedMotion: "reduce",
    storageState: {
      cookies: [],
      origins: [
        {
          origin,
          localStorage: Object.entries(saved).map(([name, value]) => ({
            name,
            value,
          })),
        },
      ],
    },
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text().slice(0, 180));
  });
  await page.route("**/*", (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (
      url.origin !== origin ||
      url.pathname.startsWith("/api/") ||
      request.method() !== "GET"
    ) {
      errors.push("Unexpected network request " + url.pathname);
      return route.abort();
    }
    return route.continue();
  });
  const response = await page.goto(origin);
  assert.equal(response.status(), 200);
  assert.match(
    response.headers()["content-security-policy"],
    /connect-src 'none'/,
  );
  assert.ok(
    (await response.text()).includes(script),
    "Page must match the tested build",
  );
  return page;
}

async function screen(page, name) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [
        ...document.querySelectorAll(
          ".first-visit-art, main img:not([loading=lazy])",
        ),
      ].map((img) => img.decode()),
    );
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    name,
  );
  if (out)
    await page.screenshot({
      path: join(out, name + ".png"),
      animations: "disabled",
    });
}

const button = (page, name) => page.getByRole("button", { name, exact: true });
async function chooser(page, theme = "Ruby") {
  await page.getByRole("radiogroup").waitFor();
  assert.equal(await page.getByRole("radio").count(), 3);
  assert.ok(await page.getByRole("radio", { name: theme }).isChecked());
}
async function current(page, theme) {
  await page.locator('html[data-member-theme="' + theme + '"]').waitFor();
}

try {
  const phone = await visit(390, 844);
  await button(phone, "English").waitFor();
  await screen(phone, "language");
  await button(phone, "English").click();
  await chooser(phone);
  await screen(phone, "theme");
  await button(phone, "Continue").click();
  await button(phone, "Open member home").waitFor();
  await screen(phone, "entry");
  await button(phone, "Open member home").click();
  await phone.waitForURL("**/home");
  await current(phone, "ruby");
  const rm = phone.locator('a[href="/chats/rm-concierge"]');
  await rm.waitFor();
  await screen(phone, "home");
  await rm.click();
  await phone
    .getByRole("log")
    .getByText(/The roundtable agenda is now/)
    .waitFor();
  await screen(phone, "rm");
  await phone.reload();
  await button(phone, "Try first-time setup").click();
  await phone.getByText("Demo code 123456").waitFor();
  await phone.locator("#otp-retry-input").fill("123456");
  await button(phone, "Verify & sign in").click();
  await phone.waitForURL("**/welcome");
  await current(phone, "ruby");
  await phone.close();
  console.log(
    "Ruby entry, sample Home, RM conversation and first-time setup passed.",
  );

  const legacy = await visit(320, 600, {
    "cuw.lang": "th",
    "c2t.languageConfirmed": "th",
  });
  await chooser(legacy);
  await screen(legacy, "returning-th");
  const next = button(legacy, "ดำเนินการต่อ");
  const rect = await next.boundingBox();
  assert.ok(rect && rect.y + rect.height <= 600);
  await legacy.getByText("Modern", { exact: true }).click();
  await next.click();
  await button(legacy, "เปิดหน้าหลักตัวอย่าง").click();
  await legacy.waitForURL("**/home");
  await current(legacy, "modern");
  await legacy.reload();
  await button(legacy, "เปลี่ยนภาษาและธีม").click();
  await button(legacy, "ภาษาไทย").click();
  await chooser(legacy, "Modern");
  await legacy.close();
  console.log(
    "Returning Thai visitor, 320px and saved Modern selection passed.",
  );

  const desktop = await visit(1280, 800);
  await button(desktop, "简体中文").click();
  await chooser(desktop);
  await screen(desktop, "theme-zh");
  await desktop.getByText("Classic", { exact: true }).click();
  await button(desktop, "继续").click();
  await button(desktop, "查看会员首页").click();
  await desktop.waitForURL("**/home");
  await current(desktop, "classic");
  await desktop.reload();
  await button(desktop, "查看会员首页").waitFor();
  await current(desktop, "classic");
  await desktop.close();
  assert.deepEqual(errors, []);
  console.log(
    "Chinese desktop, saved Classic selection and isolated requests passed.",
    origin,
    script,
  );
} finally {
  await browser.close();
}
