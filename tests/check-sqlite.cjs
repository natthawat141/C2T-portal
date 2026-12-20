// Run the real portal, Nest and migrations on loopback with a disposable database.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { mkdtempSync, rmSync, mkdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { chromium } = require("playwright");
const dir = mkdtempSync(join(tmpdir(), "c2t-connected-"));
const out = process.env.SHOT_DIR;
if (out) mkdirSync(out, { recursive: true });
Object.assign(process.env, {
  NODE_ENV: "development",
  DATABASE_URL: "file:" + join(dir, "test.db"),
  C2T_OTP_DELIVERY: "local",
});

async function capture(page, tag) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    tag + " overflow",
  );
  if (out) await page.screenshot({ path: join(out, tag + ".png") });
}
const button = (page, name) =>
  page.getByRole("button", { name, exact: typeof name === "string" }).click();
const tab = (page, name) => page.getByRole("tab", { name }).click();
const fill = (page, name, value) =>
  page.locator('[name="' + name + '"]').fill(value);
const expectText = (page, text) =>
  page.getByText(text, { exact: true }).first().waitFor();
async function check() {
  let browser, app, server, staff, member;
  const errors = [];
  try {
    execFileSync(
      process.execPath,
      ["node_modules/prisma/build/index.js", "migrate", "deploy"],
      { cwd: "backend", stdio: "pipe" },
    );
    const { createApp } = await import("../backend/dist/src/application.js");
    const { Database } =
      await import("../backend/dist/src/database/database.module.js");
    app = await createApp();
    await app.listen(0, "127.0.0.1");
    const db = app.get(Database);
    await db.administrator.create({ data: { contact: "admin@c2t.test" } });
    const { createServer } = await import("vite");
    server = await createServer({
      mode: "sqlite",
      logLevel: "error",
      server: {
        port: 0,
        host: "127.0.0.1",
        proxy: { "/api/v1": { target: await app.getUrl() } },
      },
    });
    await server.listen();
    const base = server.resolvedUrls.local[0];
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
    });
    staff = await browser.newPage({
      viewport: { width: 1280, height: 850 },
      reducedMotion: "reduce",
    });
    member = await browser.newPage({
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
    });
    for (const p of [staff, member]) {
      p.setDefaultTimeout(10000);
      p.on("pageerror", (e) => errors.push(e.message));
      p.on("response", (r) => {
        if (
          r.url().includes("/api/v1/") &&
          !r.ok() &&
          !(r.status() === 401 && r.url().endsWith("/session"))
        )
          errors.push(r.status() + " " + new URL(r.url()).pathname);
      });
    }
    await staff.goto(base + "admin");
    await button(staff, "ขอรหัสยืนยัน");
    await button(staff, "กรอกรหัสทดสอบ");
    await button(staff, "เข้าสู่ระบบ");
    await button(staff, "สร้างรุ่น");
    await fill(staff, "number", "2");
    await fill(staff, "label", "C2T รุ่นทดสอบ");
    await button(staff, "บันทึก");
    await button(staff, "เพิ่มสมาชิก");
    await fill(staff, "name", "Test Member");
    await fill(staff, "contact", "test.member@c2t.test");
    await button(staff, "บันทึก");
    await expectText(staff, "รออนุมัติ");
    await capture(staff, "staff");
    console.log("Cohort created and member enrolled");
    await member.goto(base + "login");
    await button(member, /ภาษาไทย/);
    await member.locator("#login-contact").fill("test.member@c2t.test");
    await button(member, "ขอรหัสยืนยัน");
    await member.getByRole("button", { name: "กรอกรหัสทดสอบ" }).waitFor();
    await capture(member, "member-code");
    await button(member, "กรอกรหัสทดสอบ");
    await button(member, "ยืนยันและเข้าสู่ระบบ");
    await member.waitForURL("**/status/pending");
    await button(staff, "อนุมัติ");
    await expectText(staff, "อนุมัติแล้ว");
    await button(member, "ตรวจสอบสถานะอีกครั้ง");
    await button(member, "ตั้งค่าโปรไฟล์");
    await button(member, /ข้ามอาชีพและความสนใจ/);
    await button(member, /บันทึกและเข้าสู่/);
    await button(member, "เข้าสู่หน้าหลัก");
    await member.waitForURL("**/home");
    console.log("OTP, approval and onboarding completed");
    await tab(staff, "ตารางเรียน");
    await button(staff, "เพิ่มนัดหมาย");
    await fill(staff, "title", "Executive Roundtable");
    await fill(staff, "venue", "Bangkok");
    const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await fill(staff, "startsAt", day + "T10:00");
    await fill(staff, "endsAt", day + "T12:00");
    await button(staff, "บันทึก");
    await expectText(staff, "ฉบับร่าง");
    const sessions = async () =>
      await (
        await member.request.get(base + "api/v1/programme/sessions")
      ).json();
    assert.equal((await sessions()).length, 0);
    await button(staff, "เผยแพร่");
    await expectText(staff, "เผยแพร่แล้ว");
    await staff.setViewportSize({ width: 390, height: 844 });
    await capture(staff, "staff-mobile");
    await staff.setViewportSize({ width: 320, height: 740 });
    await capture(staff, "staff-narrow");
    await staff.setViewportSize({ width: 1280, height: 850 });
    await member.reload();
    await expectText(member, "Executive Roundtable");
    await capture(member, "member-home");
    await member.setViewportSize({ width: 1280, height: 850 });
    await member.locator(".home-shortcuts").waitFor();
    await expectText(member, "C2T รุ่นทดสอบ");
    await capture(member, "member-wide");
    await member.setViewportSize({ width: 390, height: 844 });
    await member.goto(base + "programme");
    await member
      .getByRole("link", { name: /Executive Roundtable/ })
      .first()
      .click();
    await member.waitForURL("**/programme/sessions/*");
    await expectText(member, "Executive Roundtable");
    await capture(member, "member-session");
    console.log("Unpublished class hidden and published class visible");
    await member.goto(base + "account/card");
    await expectText(member, "02-0001");
    await capture(member, "member-card");
    await member.goto(base + "account/edit");
    await member.locator("#profile-displayName").fill("Test Updated");
    const saved = member.waitForResponse(
      (r) =>
        r.url().endsWith("/community/profile") &&
        r.request().method() === "PUT",
    );
    await member.locator('button[type="submit"]').first().click();
    assert.equal((await saved).status(), 200);
    await member.goto(base + "account");
    await member.reload();
    await expectText(member, "Test Updated");
    await capture(member, "member-profile");
    // Enrol the same member in a second cohort and exercise the account selector.
    await button(staff, "สร้างรุ่น");
    await fill(staff, "number", "3");
    await fill(staff, "label", "Next cohort");
    await button(staff, "บันทึก");
    await tab(staff, /สมาชิก/);
    await button(staff, "เพิ่มสมาชิก");
    await fill(staff, "name", "Test Member");
    await fill(staff, "contact", "test.member@c2t.test");
    await staff.locator('[name="status"]').selectOption("approved");
    await button(staff, "บันทึก");
    await expectText(staff, "อนุมัติแล้ว");
    await member.reload();
    const selector = member.getByRole("combobox", { name: "รุ่นเรียน" });
    await selector.selectOption({ label: "Next cohort" });
    await member.waitForURL("**/welcome");
    await button(member, "ตั้งค่าโปรไฟล์");
    await button(member, /ข้ามอาชีพและความสนใจ/);
    await button(member, /บันทึกและเข้าสู่/);
    await button(member, "เข้าสู่หน้าหลัก");
    await member.waitForURL("**/home");
    assert.equal((await sessions()).length, 0);
    await member.goto(base + "account");
    await selector.selectOption({ label: "C2T รุ่นทดสอบ" });
    await member.waitForURL("**/home");
    await expectText(member, "Executive Roundtable");
    await staff
      .getByRole("combobox", { name: "รุ่นเรียน" })
      .selectOption({ index: 1 });
    await expectText(staff, "อนุมัติแล้ว");
    console.log(
      "Switched between two enrolled cohorts with separate schedules",
    );
    await member.goto(base + "members");
    await member.locator('input[type="search"]').waitFor();
    await member.goto(base + "support");
    await member.locator("#support-subject").fill("Schedule question");
    await member.locator("#support-description").fill("Where is the meeting?");
    await member.locator('button[type="submit"]').first().click();
    await expectText(member, "Schedule question");
    await tab(staff, /คำขอ/);
    await button(staff, "โหลดข้อมูลใหม่");
    await expectText(staff, "Schedule question");
    await button(staff, "รับเรื่อง");
    await expectText(staff, "กำลังดูแล");
    await button(staff, "ปิดเรื่อง");
    await expectText(staff, "เรียบร้อย");
    await member.reload();
    await expectText(member, "Schedule question");
    assert.equal(
      (
        await (
          await member.request.get(base + "api/v1/support/requests")
        ).json()
      ).items[0].status,
      "resolved",
    );
    console.log("Card, profile persistence and support request verified");
    await tab(staff, /สมาชิก/);
    await expectText(staff, "อนุมัติแล้ว");
    await button(staff, "ระงับสิทธิ์");
    await button(staff, "ยืนยันระงับสิทธิ์");
    await expectText(staff, "ระงับแล้ว");
    assert.equal(
      (await member.request.get(base + "api/v1/session")).status(),
      401,
    );
    await button(staff, "ออกจากระบบ");
    await expectText(staff, "เข้าสู่ระบบเจ้าหน้าที่");
    assert.deepEqual(errors, []);
    console.log("Session revocation, logout and browser checks passed");
  } catch (error) {
    for (const page of [member, staff])
      if (page && !page.isClosed()) {
        console.log(
          new URL(page.url()).pathname,
          (await page.locator("body").innerText())
            .replace(/\d{6}/g, "[redacted]")
            .slice(0, 360),
        );
      }
    console.log(errors);
    throw error;
  } finally {
    await browser?.close();
    server?.httpServer?.closeAllConnections();
    await server?.close();
    await app?.close();
    rmSync(dir, { force: true, recursive: true });
  }
}
check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
