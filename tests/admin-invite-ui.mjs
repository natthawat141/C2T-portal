import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { chromium } from "playwright";
import { createServer } from "vite";

// The real Workspace and client talk only to this in-memory fixture.
const review = process.argv.includes("--review");
const cacheDir = await mkdtemp(join(tmpdir(), "c2t-admin-invites-"));
const server = await createServer({
  root: resolve("apps/admin"),
  configFile: resolve("apps/admin/vite.office.config.js"),
  mode: review ? "office" : "portal",
  envDir: false,
  cacheDir,
  server: { host: "127.0.0.1", port: 0, hmr: false },
});
const browser = await chromium.launch({
  channel: process.env.C2T_CHROME || "chrome",
});
const errors = [];
const person = {
  id: "e1",
  memberId: "m1",
  status: "approved",
  name: "มาลี ทดสอบ",
  code: "C0001",
  student: "001",
  contact: "office@example.test",
  assigned: "",
  language: "th",
  created: new Date().toISOString(),
  activated: false,
  accessState: "new",
};
const cohort = {
  id: "c1",
  number: 1,
  label: "รุ่นทดสอบ",
  course: "C2T",
  state: "open",
  features: [],
};
const endpoint = "cohorts/c1/invitations/e1";
const address = "student@example.test";
async function open(
  width,
  role,
  { approve = true, status = "approved", dark = false, access = false } = {},
) {
  const context = {
    id: "staff",
    name: "ทีมทดสอบ",
    grant: "grant1",
    role,
    cohort: "c1",
    title: "ทดสอบ",
    pages: ["members"],
    actions: ["member.access", ...(approve ? ["member.review"] : [])],
  };
  const d = {
    context,
    cohort,
    courses: [cohort],
    people: [{ ...person, status }],
    staff: [],
    now: new Date().toISOString(),
    tasks: [],
    meetings: [],
    invites: [],
    teams: [],
    cases: [],
    needs: [],
    deals: [],
    surveys: [],
    grants: [],
    history: [],
    reviews: [],
    assistantDrafts: [],
    workDrafts: [],
  };
  const page = await browser.newPage({
    viewport: { width, height: 820 },
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  await page.addInitScript(() => {
    let clipboard = "";
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (text) => {
          clipboard = text;
        },
        readText: async () => clipboard,
      },
    });
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => errors.push(e.message));
  if (dark)
    await page.addInitScript(() =>
      localStorage.setItem("office.appearance", "dark"),
    );
  const fixture = { state: { status: "none" }, requests: [], fail: 0 };
  const origin = new URL(server.resolvedUrls.local[0]).origin;
  await page.route("**/*", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    if (!url.pathname.startsWith("/api/")) return route.continue();
    const path = url.pathname.slice("/api/v1/office/".length);
    const reply = (json, status = 200) => route.fulfill({ json, status });
    if (path === "auth/config") return reply({ review, managed: !review });
    if (path === "cohorts/c1/guide/office") return reply({ rows: [] });
    if (path === "accounts") return reply([]);
    if (path === "session")
      return reply({
        review,
        user: "staff",
        name: context.name,
        contexts: [context],
      });
    if (path === "cohorts/c1") return reply(d);
    if (path === endpoint || path === endpoint + "/revoke") {
      fixture.requests.push({
        path,
        method: request.method(),
        body: request.postDataJSON(),
        grant: request.headers()["x-office-grant"],
      });
      if (fixture.fail) {
        const code = fixture.fail;
        fixture.fail = 0;
        return reply(
          {
            message:
              code === 422 ? "Unprocessable Entity" : "อีเมลนี้ผูกกับบัญชีอื่นแล้ว",
          },
          code,
        );
      }
      if (request.method() === "GET") return reply(fixture.state);
      if (path.endsWith("/revoke"))
        return reply((fixture.state = { status: "revoked" }));
      fixture.state = {
        status: "pending",
        emailHint: "s***@example.test",
        expiresAt: new Date(Date.now() + 72 * 3600e3).toISOString(),
      };
      return reply({
        ...fixture.state,
        path: "/#invite=synthetic-" + fixture.requests.length,
      });
    }
    errors.push(path);
    return reply({}, 404);
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: join(process.env.SHOT_DIR, name + ".png"),
        animations: "disabled",
      });
    assert(
      await page.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll("[role=dialog]"),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      ),
      name,
    );
  };
  await page.goto(
    origin +
      "/admin/?view=members&cohort=c1&" +
      (access ? "tab=access" : "id=e1"),
  );
  await page.getByText(person.name, { exact: true }).first().waitFor();
  return { page, button, shot, fixture, origin };
}

try {
  await server.listen();
  const triggerName = "ลิงก์เชิญ " + person.name;
  for (const width of [1366, 973, 320]) {
    const access = width !== 1366;
    const { page, button, shot, fixture, origin } = await open(
      width,
      width === 973 ? "P" : "X",
      { access, dark: width === 320 },
    );
    const trigger = button(triggerName);
    await trigger.waitFor();
    await shot("ready-" + width);
    if (access) {
      if (!review)
        await page.getByText("คัดลอกลิงก์เข้า Portal", { exact: true }).waitFor();
      await button("จัดการ " + person.name).click();
      await page
        .getByRole("menuitem", {
          name: review ? "บันทึกการแจ้งสาธิต" : "บันทึกว่าแจ้งแล้ว",
        })
        .waitFor();
      await shot("menu-" + width);
      await page.keyboard.press("Escape");
    }
    await trigger.press("Enter");
    const dlg = page.getByRole("dialog", { name: "ลิงก์เชิญเข้า Portal" });
    const email = dlg.locator("input[type=email]");
    const personal = dlg.getByRole("checkbox");
    const create = button("ออกลิงก์เชิญ");
    const url = dlg.getByLabel("ลิงก์เฉพาะผู้เรียน");
    await email.waitFor();
    assert.equal(await email.inputValue(), "");
    assert.equal(await dlg.getByText(/โหมดสาธิต/).count(), Number(review));
    await email.fill("other@example.test");
    assert(await create.isDisabled());
    await personal.check();
    await email.fill(address);
    assert(!(await personal.isChecked()));
    await personal.check();
    await shot("confirmed-" + width);
    await create.click();
    const first = await url.inputValue();
    assert.equal(first, origin + "/#invite=synthetic-2");
    assert.deepEqual(fixture.requests[1], {
      method: "POST",
      path: endpoint,
      grant: "grant1",
      body: { email: address, personal: true },
    });
    await shot("link-" + width);
    await button("คัดลอกลิงก์").click();
    await button("คัดลอกแล้ว").waitFor();
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      first,
    );
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden" });
    await page.waitForFunction(
      (label) => document.activeElement?.ariaLabel === label,
      triggerName,
    );
    assert(!page.url().includes("#invite"));
    assert(
      await page.evaluate(
        () =>
          !JSON.stringify([
            sessionStorage,
            localStorage,
            document.body.innerHTML,
          ]).includes("#invite="),
      ),
    );
    await trigger.click();
    await email.waitFor();
    assert.equal(await email.inputValue(), "");
    await dlg.getByText(/ลิงก์เดิมจะใช้ไม่ได้ทันที/).waitFor();
    assert.equal(await url.count(), 0);
    await email.fill(address);
    await personal.check();
    await button("ออกลิงก์ใหม่").click();
    assert.notEqual(await url.inputValue(), first);
    await page.evaluate(() => {
      navigator.clipboard.writeText = async () => {
        throw new Error("Denied");
      };
    });
    await button("คัดลอกลิงก์").click();
    await dlg.getByText(/คัดลอกอัตโนมัติไม่ได้/).waitFor();
    await url.focus();
    assert(
      await url.evaluate(
        (el) => el.selectionStart === 0 && el.selectionEnd === el.value.length,
      ),
    );
    await button("ยกเลิกลิงก์").click();
    await button("กลับ").click();
    await button("ยกเลิกลิงก์").click();
    await button("ยืนยันยกเลิกลิงก์").click();
    await dlg.getByText(/ยกเลิกลิงก์แล้ว/).waitFor();
    assert.deepEqual(fixture.requests.at(-1), {
      method: "POST",
      path: endpoint + "/revoke",
      grant: "grant1",
      body: {},
    });
    assert.equal(await url.count(), 0);
    fixture.fail = 422;
    await email.fill("student@localhost");
    await personal.check();
    await button("ออกลิงก์ใหม่").click();
    await dlg.getByText(/ตรวจรูปแบบอีเมล/).waitFor();
    assert.equal(await email.inputValue(), "student@localhost");
    assert(!(await personal.isChecked()));
    fixture.fail = 409;
    await email.fill(address);
    await personal.check();
    await button("ออกลิงก์ใหม่").click();
    await dlg.getByText("อีเมลนี้ผูกกับบัญชีอื่นแล้ว").waitFor();
    fixture.state = { status: "expired" };
    await button("ตรวจสถานะอีกครั้ง").click();
    await dlg.getByText("ลิงก์หมดอายุแล้ว").waitFor();
    fixture.state = {
      status: "accepted",
      acceptedAt: new Date().toISOString(),
    };
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "hidden" });
    await trigger.click();
    await dlg.getByText(/ผู้เรียนรับคำเชิญแล้ว/).waitFor();
    assert.equal(await email.count(), 0);
    assert.equal(await button("ยกเลิกลิงก์").count(), 0);
    await page.close();
    console.log("OK · invitation workflow", width);
  }
  for (const [role, options] of [
    ["L", {}],
    ["R", { access: true, approve: false }],
    ["X", { approve: false }],
    ["X", { status: "pending" }],
    ["X", { status: "suspended" }],
  ]) {
    const { page, button, fixture } = await open(390, role, options);
    assert.equal(await button(triggerName).count(), 0);
    assert.equal(fixture.requests.length, 0);
    await page.close();
  }
  assert.deepEqual(errors, []);
  console.log("OK · approved enrollment and X/P with member.review only");
} finally {
  await browser.close();
  await server.close();
  await rm(cacheDir, { recursive: true, force: true });
}
