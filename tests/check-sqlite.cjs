// Run the real portal, Nest and migrations on loopback with a disposable database.
const assert = require("node:assert/strict");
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
  if (out)
    await page.screenshot({
      path: join(out, tag + ".png"),
      animations: "disabled",
      caret: "hide",
    });
}
const button = (page, name) =>
  page.getByRole("button", { name, exact: typeof name === "string" }).click();
async function openMenu(page) {
  const toggle = page.getByRole("button", { name: "เปิดเมนู", exact: true });
  if (page.viewportSize().width < 900) await toggle.click();
}
async function navigate(page, name) {
  await openMenu(page);
  await page.getByRole("navigation").getByRole("link", { name }).click();
  if (page.viewportSize().width < 900)
    await page.getByRole("dialog").waitFor({ state: "hidden" });
}
async function accountLabel(page, name) {
  await page.getByRole("button", { name: "สลับบทบาท" }).waitFor();
  await openMenu(page);
  await expectText(page, name + "@c2t.test");
  if (page.viewportSize().width < 900) await button(page, "ปิดเมนู");
}
async function chooseRole(picker, role) {
  await picker.waitFor();
  if (!(await picker.getByRole("button", { name: role, exact: true }).count()))
    await button(picker, "บทบาทเฉพาะทางและบัญชีทดสอบ");
  await button(picker, role);
}
const fill = async (page, name, value) => {
  const field = page.locator('[name="' + name + '"]');
  if (name === "startsAt" || name === "endsAt") {
    const [day, clock] = value.split("T");
    const wrapper = field.locator("..");
    const date = wrapper.locator(".mantine-DateInput-input");
    await date.fill(day);
    await date.blur();
    await wrapper.locator("input[type=time]").fill(clock);
    assert.equal(await field.inputValue(), value);
  } else await field.fill(value);
};
async function choose(page, field, value) {
  await field.click();
  await page.locator('[role=option]:visible[value="' + value + '"]').click();
}
async function nextCohort(page) {
  await page.getByRole("combobox", { name: "รุ่นเรียน" }).click();
  await page.getByRole("option").nth(1).click();
}
const expectText = (page, text) =>
  page.getByText(text, { exact: true }).first().waitFor();
async function check() {
  let browser, app, server, staff, member;
  const errors = [];
  try {
    const { migrateTestDatabase } =
      await import("../apps/api/dist/test/migrate.js");
    migrateTestDatabase();
    const { createApp } = await import("../apps/api/dist/src/application.js");
    const { Database } =
      await import("../apps/api/dist/src/database/database.module.js");
    app = await createApp();
    await app.listen(0, "127.0.0.1");
    const db = app.get(Database);
    const account = (name) =>
      db.administrator.create({ data: { contact: name + "@c2t.test" } });
    const admin = await account("admin"),
      director = await account("director"),
      center = await account("center"),
      supervisor = await account("super");
    const grant = (user, role, cohortId, options = {}) =>
      db.staffGrant.create({
        data: {
          administratorId: user.id,
          role,
          cohortId,
          state: "active",
          reason: "QA",
          ...options,
        },
      });
    const first = await db.cohort.create({
      data: { number: 1, label: "Base" },
    });
    await grant(admin, "D", first.id);
    await grant(supervisor, "S", null);
    const staffCohort = async (number) => {
      const selector = staff.getByRole("combobox", { name: "รุ่นเรียน" });
      await selector.click();
      await staff
        .getByRole("option")
        .filter({ hasText: "รุ่น " + number + " ·" })
        .waitFor();
      await selector.press("Escape");
      const row = await db.cohort.findUniqueOrThrow({ where: { number } });
      await grant(admin, "P", row.id);
      await grant(director, "D", row.id);
      await grant(center, "C", row.id, { team: "main", queue: "th" });
      await staff.reload();
    };
    const { startWorkspace } = await import("../scripts/workspace.mjs");
    server = await startWorkspace({
      mode: "sqlite",
      api: await app.getUrl(),
      testDir: dir,
    });
    const base = server.memberUrl;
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
      p.setDefaultTimeout(20000);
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
    const signIn = async (name, width = 390) => {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(20000);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.goto(base + "admin", { waitUntil: "domcontentloaded" });
      await page.getByLabel("อีเมลเจ้าหน้าที่").fill(name + "@c2t.test");
      await button(page, "ขอรหัสยืนยัน");
      await button(page, "กรอกรหัสทดสอบ");
      await button(page, "เข้าสู่ระบบ");
      await accountLabel(page, name);
      return page;
    };
    await staff.goto(base + "admin");
    await button(staff, "ขอรหัสยืนยัน");
    await button(staff, "กรอกรหัสทดสอบ");
    await button(staff, "เข้าสู่ระบบ");
    await button(staff, "สร้างรุ่น");
    await fill(staff, "number", "2");
    await fill(staff, "label", "C2T รุ่นทดสอบ");
    await button(staff, "บันทึก");
    await staffCohort(2);
    await button(staff, "เพิ่มสมาชิก");
    await fill(staff, "name", "Test Member");
    await fill(staff, "contact", "test.member@c2t.test");
    await button(staff, "บันทึก");
    await expectText(staff, "รออนุมัติ");
    await capture(staff, "staff");
    console.log("Cohort created and member enrolled");
    await member.goto(base + "login");
    await member.getByText("ภาษาไทย", { exact: true }).click();
    await member.getByText("Ruby", { exact: true }).click();
    await button(member, "ดำเนินการต่อ");
    await member.locator('html[data-member-theme="ruby"]').waitFor();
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
    const contacts = {
      phone: "+66 81 000 0000",
      email: "contact@member.example",
      lineId: "c2t.test",
      wechatId: "c2t_example",
    };
    for (const [key, value] of Object.entries(contacts))
      await member.locator("#contact-" + key).fill(value);
    await member.locator('html[data-member-theme="ruby"]').waitFor();
    await member.getByText("บันทึกร่างแล้ว", { exact: true }).waitFor();
    await member.reload();
    await member.locator("#contact-email").waitFor();
    assert.equal(
      await member.locator("#contact-email").inputValue(),
      contacts.email,
    );
    await member.locator('html[data-member-theme="ruby"]').waitFor();
    await button(member, /ข้ามอาชีพและความสนใจ/);
    await button(member, /บันทึกและเข้าสู่/);
    await button(member, "เข้าสู่หน้าหลัก");
    await member.waitForURL("**/home");
    const emptyHome = member.locator(
      '.home-hero[aria-busy="false"]:not([data-featured])',
    );
    await emptyHome.waitFor();
    await capture(member, "member-empty");
    // Changing viewports also swaps the shortcut tree. Wait for the desktop
    // actions and compare both edges in the same rendered frame.
    for (const width of [1440, 768, 973, 1440]) {
      await member.setViewportSize({ width, height: 815 });
      await member.locator('.home-shortcuts a[href="/members"]').waitFor();
      await emptyHome.getByRole("link", { name: "ดูตารางเรียน" }).waitFor();
      await member.waitForFunction((width) => {
        const hero = document
          .querySelector(".home-hero")
          ?.getBoundingClientRect();
        const row = document
          .querySelector(".home-priorities")
          ?.getBoundingClientRect();
        return (
          innerWidth === width &&
          hero &&
          row &&
          hero.width > 0 &&
          Math.abs(row.left - hero.left) < 2 &&
          Math.abs(row.right - hero.right) < 2
        );
      }, width);
      assert.equal(
        await member
          .locator(
            ".home-schedule, .home-group, .home-feedback, .home-hero [role=alert]",
          )
          .count(),
        0,
      );
    }
    await capture(member, "member-empty-wide");
    await member.setViewportSize({ width: 390, height: 844 });
    await member.locator('.home-quick a[href="/programme"]').waitFor();
    const readProfile = async () =>
      (await member.request.get(base + "api/v1/community/profile")).json();
    const initialProfile = await readProfile();
    assert.deepEqual(initialProfile.contactDetails, contacts);
    assert.equal(
      (
        await db.member.findFirstOrThrow({
          where: { contact: "test.member@c2t.test" },
        })
      ).contact,
      "test.member@c2t.test",
    );
    for (const key of [
      "visibility",
      "socialAudience",
      "locationAudience",
      "bioAudience",
    ]) {
      assert.equal(initialProfile[key], "members_only", key);
    }
    console.log("OTP, approval and onboarding completed");
    await button(staff, "ย่อเมนู");
    await navigate(staff, "ตารางเรียน");
    await button(staff, "ขยายเมนู");
    await button(staff, "เพิ่มนัดหมาย");
    await fill(staff, "title", "Executive Roundtable");
    await fill(staff, "venue", "Bangkok");
    const day = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    await fill(staff, "startsAt", day + "T10:00");
    await fill(staff, "endsAt", day + "T12:00");
    await button(staff, "บันทึก");
    await expectText(staff, "ฉบับร่าง");
    await button(staff, "แก้ไขร่าง");
    await fill(staff, "venue", "Bangkok Room 2");
    await button(staff, "บันทึก");
    await expectText(staff, "Bangkok Room 2");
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
    await navigate(staff, "ให้คะแนน");
    await button(staff, "ให้คะแนน");
    await fill(staff, "points", "87");
    assert.ok(await staff.getByRole("checkbox").isDisabled());
    await capture(staff, "grade-future");
    await button(staff, "บันทึกคะแนน");
    await expectText(staff, "87 / 100");
    await member.reload();
    assert.equal(await member.getByText("87 / 100").count(), 0);
    const branch = await db.cohort.findUniqueOrThrow({ where: { number: 2 } });
    const senior = await account("support"),
      junior = await account("rm"),
      bd = await account("bd");
    await grant(senior, "L", branch.id);
    await grant(junior, "R", branch.id, { team: "main" });
    await grant(bd, "B", branch.id);
    const manager = await signIn("support", 1290);
    await expectText(manager, "งานของคุณ");
    await capture(manager, "support-desk");
    await navigate(manager, "ทะเบียนสมาชิก");
    await manager.getByRole("combobox", { name: /ผู้ดูแลหลัก/ }).click();
    await manager.getByRole("option", { name: "rm@c2t.test" }).click();
    await expectText(manager, "บันทึกเรียบร้อยแล้ว");
    await navigate(manager, "กลุ่มผู้เรียน");
    await button(manager, "สร้างกลุ่ม");
    const groupForm = manager.getByRole("dialog", { name: "สร้างกลุ่ม" });
    await choose(
      manager,
      groupForm.getByRole("combobox", { name: "จำนวนกลุ่ม" }),
      "10",
    );
    await groupForm.getByLabel("ชื่อที่ใช้ก่อนหมายเลขกลุ่ม").fill("Group");
    await button(groupForm, "สร้างกลุ่ม");
    await expectText(manager, "สร้างแล้ว 10 กลุ่ม");
    await button(manager, "จัดกลุ่มอัตโนมัติ");
    await button(manager, "ยืนยันจัดกลุ่ม");
    await expectText(manager, "จัดกลุ่มแล้ว 1 คน");
    const myGroup = async () =>
      (await member.request.get(base + "api/v1/community/group")).json();
    assert.equal(await myGroup(), null);
    await button(manager, "ตรวจและประกาศกลุ่ม");
    await button(manager, "ยืนยันประกาศกลุ่ม");
    await manager
      .getByRole("button", { name: "หยุดแสดงกลุ่ม", exact: true })
      .waitFor();
    const publishedGroup = await myGroup();
    assert.ok(publishedGroup.title.startsWith("Group"));
    await member.setViewportSize({ width: 1280, height: 850 });
    await member.goto(base + "home");
    const firstGroup = member.locator('.home-priorities a[href="/group"]');
    await firstGroup
      .getByText(publishedGroup.title, { exact: false })
      .waitFor();
    assert.equal(await firstGroup.count(), 1);
    await member.setViewportSize({ width: 390, height: 844 });
    await member.locator('.home-priorities a[href="/group"]').click();
    await expectText(member, publishedGroup.title);
    await capture(member, "member-team");
    assert.equal(await member.locator('a[href^="/chats/"]').count(), 0);
    await navigate(manager, "เช็กชื่อ");
    await expectText(manager, "เปิดเช็กชื่อก่อนเริ่มเรียน 60 นาที");
    const original = (await sessions())[0];
    await db.programmeSession.update({
      where: { id: original.id },
      data: {
        startsAt: new Date(Date.now() + 15 * 60000),
        endsAt: new Date(Date.now() + 75 * 60000),
      },
    });
    await manager.reload();
    await button(
      manager.getByRole("group", { name: "เช็กชื่อ Test Member" }),
      "มาสาย",
    );
    await expectText(manager, "Test Member · มาสาย");
    await member.goto(base + "programme/attendance");
    await expectText(
      member.getByRole("link", { name: /Executive Roundtable/ }),
      "มาสาย",
    );
    await capture(member, "attendance-history");
    await navigate(manager, "กลุ่มผู้เรียน");
    await button(manager, "หยุดแสดงกลุ่ม");
    await button(manager, "ยืนยันหยุดแสดงกลุ่ม");
    await manager
      .getByRole("button", { name: "ตรวจและประกาศกลุ่ม", exact: true })
      .waitFor();
    assert.equal(await myGroup(), null);
    console.log("Published the roster to Home and hid it after attendance");
    await navigate(manager, "รายงานรุ่น");
    await expectText(manager, "สาย 1");
    await button(manager, "ค้นหางาน");
    await manager.getByLabel("คำค้น").fill("Test Member");
    await manager.getByText("Test Member", { exact: true }).last().click();
    await manager.waitForURL(/view=members.*record=/);
    await manager.getByText("ประวัติรายคาบ", { exact: true }).waitFor();
    await expectText(manager.getByRole("dialog"), "มาสาย");
    await manager.keyboard.press("Escape");
    const past = await db.programmeSession.create({
      data: {
        cohortId: branch.id,
        title: "Workshop review",
        description: "Past session",
        venue: "Bangkok",
        startsAt: new Date(Date.now() - 7200000),
        endsAt: new Date(Date.now() - 3600000),
        publishedAt: new Date(Date.now() - 10800000),
      },
    });
    await button(manager, "โหลดข้อมูลใหม่");
    await navigate(manager, "เช็กชื่อ");
    await choose(
      manager,
      manager.getByRole("combobox", { name: "คาบเรียน" }),
      past.id,
    );
    await manager.reload();
    await expectText(manager, "เช็กแล้ว 0 / 1 คน");
    assert.match(
      await manager.getByRole("combobox", { name: "คาบเรียน" }).inputValue(),
      /Workshop review/,
    );
    await navigate(manager, "แบบประเมิน");
    await button(manager, "เปิดรอบ");
    await button(manager, "ยืนยันเปิดรอบ");
    await expectText(manager, "เปิดรอบแล้ว · Workshop review");
    const reflection = async () =>
      (await sessions()).find((s) => s.id === past.id).reflectionStatus;
    assert.equal(await reflection(), "pending");
    await member.goto(base + "home");
    await expectText(member.locator(".home-feedback"), "Workshop review");
    await member.locator(".home-feedback a").click();
    await member.getByText("เขียนความคิดเห็นเพิ่มเติม").click();
    await member.locator("#reflection-learning").fill("Useful discussion");
    const callback = member.getByRole("switch", { name: "ขอให้ RM ติดต่อกลับ" });
    assert.equal(await callback.isChecked(), false);
    await callback.click();
    await member.getByText(/โดยไม่ส่งความคิดเห็นหรือคะแนน/).waitFor();
    await callback.click();
    await button(member, "ส่งแบบประเมิน");
    await expectText(member, "ส่งแบบประเมินแล้ว");
    assert.equal(await reflection(), "submitted");
    await manager.reload();
    await expectText(manager, "ส่งแล้ว 1 / 1");
    console.log("Opened a round, submitted from Home and verified the tally");
    await manager.close();
    await staff.goto(base + "admin?view=marks&cohort=" + branch.id);
    await button(staff, "ให้คะแนน");
    await fill(staff, "points", "91");
    await staff.getByRole("dialog").getByRole("checkbox").check();
    await button(staff, "บันทึกคะแนน");
    await expectText(staff, "91 / 100");
    await member.goto(base + "programme/sessions/" + past.id);
    await expectText(member, "91 / 100");
    await capture(member, "score-after-class");
    const assignee = await signIn("rm", 320);
    await expectText(assignee, "Test Member");
    await openMenu(assignee);
    await capture(assignee, "menu-narrow");
    await assignee.keyboard.press("Escape");
    await button(assignee, "บันทึกผล");
    await choose(
      assignee,
      assignee.getByRole("combobox", { name: "ผลการติดต่อ" }),
      "confirmed",
    );
    await button(assignee, "ยืนยันผลการติดต่อ");
    await expectText(assignee.getByRole("table"), "ยืนยันมาเรียน");
    await capture(assignee, "call-narrow");
    await button(assignee, "ส่งต่อ BD");
    await fill(assignee, "topic", "Meeting in Shanghai");
    await assignee.getByRole("combobox", { name: /ช่องทางที่สมาชิกอนุญาต/ }).click();
    await assignee.getByRole("option", { name: "โทรศัพท์" }).click();
    await assignee.getByRole("checkbox").check();
    await button(assignee, "ยืนยันส่งต่อ");
    await expectText(assignee, "ส่งเรื่องใหม่ให้ BD");
    await assignee.goto(base + "admin?view=marks");
    await expectText(assignee, "Test Member");
    assert.equal(
      await assignee.getByRole("button", { name: "ให้คะแนน" }).count(),
      0,
    );
    await member.goto(base + "chats/rm-concierge");
    const composer = member.locator(".chat-composer");
    await composer.locator("textarea").fill("Which entrance is open?");
    assert.equal(await composer.locator('input[type="file"]').count(), 0);
    await composer.locator('button[type="submit"]').click();
    await member
      .getByText("Which entrance is open?", { exact: true })
      .filter({ visible: true })
      .last()
      .waitFor();
    await assignee.goto(base + "admin?view=conversations&cohort=" + branch.id);
    await assignee.getByRole("button", { name: /Test Member/ }).click();
    await assignee
      .getByText("Which entrance is open?", { exact: true })
      .filter({ visible: true })
      .last()
      .waitFor();
    await capture(assignee, "rm-chat-narrow");
    await assignee.setViewportSize({ width: 1280, height: 850 });
    await assignee.getByLabel("ตอบ Test Member").fill("Please use gate A");
    await button(assignee, "ส่งข้อความ");
    await assignee
      .getByText("Please use gate A", { exact: true })
      .filter({ visible: true })
      .last()
      .waitFor();
    await capture(assignee, "rm-chat");
    await member.reload();
    await member
      .getByText("Please use gate A", { exact: true })
      .filter({ visible: true })
      .last()
      .waitFor();
    await capture(member, "member-rm-chat");
    console.log("Member to RM and back verified in separate browser sessions");
    await assignee.close();
    const pipeline = await signIn("bd", 1080);
    await expectText(pipeline, "Meeting in Shanghai");
    await button(pipeline, "รับดีล");
    await fill(pipeline, "nextStep", "Follow up next week");
    await button(pipeline, "บันทึกดีล");
    // The text is already visible in the editor before the mutation finishes.
    await pipeline.getByRole("dialog").waitFor({ state: "hidden" });
    await expectText(pipeline.getByRole("table"), "Follow up next week");
    await pipeline.reload();
    await expectText(pipeline.getByRole("table"), "Follow up next week");
    await capture(pipeline, "bd-work");
    await button(pipeline, "อัปเดตดีล");
    await fill(pipeline, "nextStep", "Reconfirm next appointment");
    await button(pipeline, "บันทึกดีล");
    await pipeline.getByRole("dialog").waitFor({ state: "hidden" });
    await pipeline.reload();
    await expectText(pipeline.getByRole("table"), "Reconfirm next appointment");
    await expectText(pipeline.getByRole("table"), "รอติดต่อ");
    await pipeline.close();
    console.log("Assignment, calls, BD handoff and director scoring verified");
    console.log("Unpublished class hidden and published class visible");
    await member.goto(base + "account/card");
    await expectText(member, "02-0001");
    const cardPrivacy = "เฉพาะคุณเท่านั้นที่เห็นบัตรผู้เรียน";
    await expectText(member, cardPrivacy);
    await capture(member, "member-card");
    await member.goto(base + "account/edit");
    await member.locator("#profile-displayName").fill("Test Updated");
    assert.equal(
      await member.locator("#contact-lineId").inputValue(),
      contacts.lineId,
    );
    await member.locator("#contact-phone").fill("0810000001");
    await member.locator("#contact-wechatId").clear();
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
    await member.goto(base + "account/settings");
    const theme = (id) =>
      member.locator(`label:has(input[name="appearance"][value="${id}"])`);
    await theme("ruby").click();
    await member.reload();
    await member
      .locator('html[data-member-theme="ruby"][data-appearance="modern"]')
      .waitFor();
    await theme("ruby").waitFor();
    assert.ok(await theme("ruby").locator("input").isChecked());
    await capture(member, "member-ruby");
    await theme("classic").click();
    await member.reload();
    await member.locator('html[data-appearance="classic"]').waitFor();
    await theme("classic").waitFor();
    assert.ok(await theme("classic").locator("input").isChecked());
    await member.evaluate(() => document.fonts.ready);
    await capture(member, "member-classic");
    await member.goto(base + "account");
    await member.goto(base + "account#profile-visibility");
    await member.getByText(cardPrivacy).waitFor();
    await member.locator("#locationAudience").click();
    await member
      .getByRole("dialog")
      .getByRole("button", { name: /เฉพาะฉัน/ })
      .click();
    await member.getByRole("button", { name: "บันทึก", exact: true }).click();
    await expectText(member, "บันทึกแล้ว");
    assert.equal((await readProfile()).locationAudience, "hidden");
    await member.goto(base + "account");
    // Enrol the same member in a second cohort and exercise the account selector.
    await button(staff, "สร้างรุ่น");
    await fill(staff, "number", "3");
    await fill(staff, "label", "Next cohort");
    await button(staff, "บันทึก");
    await staffCohort(3);
    await navigate(staff, /สมาชิก/);
    await button(staff, "เพิ่มสมาชิก");
    await fill(staff, "name", "Test Member");
    await fill(staff, "contact", "test.member@c2t.test");
    await choose(
      staff,
      staff.getByRole("combobox", { name: "สิทธิ์เข้าใช้" }),
      "approved",
    );
    await button(staff, "บันทึก");
    await expectText(staff, "อนุมัติแล้ว");
    await member.reload();
    const selector = member.getByRole("combobox", { name: "รุ่นเรียน" });
    await selector.selectOption({ label: "Next cohort" });
    await member.waitForURL("**/welcome");
    await member.locator('html[data-appearance="classic"]').waitFor();
    await button(member, "ตั้งค่าโปรไฟล์");
    await button(member, /ข้ามอาชีพและความสนใจ/);
    await button(member, /บันทึกและเข้าสู่/);
    await button(member, "เข้าสู่หน้าหลัก");
    await member.waitForURL("**/home");
    assert.equal((await sessions()).length, 0);
    assert.equal((await readProfile()).locationAudience, "hidden");
    assert.deepEqual((await readProfile()).contactDetails, {
      phone: "0810000001",
      email: contacts.email,
      lineId: contacts.lineId,
    });
    await member.goto(base + "account");
    await selector.selectOption({ label: "C2T รุ่นทดสอบ" });
    await member.waitForURL("**/home");
    await expectText(member, "Executive Roundtable");
    await member.locator(".home-hero .home-art").waitFor();
    await member.goto(base + "account/settings");
    await theme("ruby").click();
    await member.goto(base + "account");
    for (const label of ["Next cohort", "C2T รุ่นทดสอบ"]) {
      await selector.selectOption({ label });
      await member.waitForURL("**/home");
      await member.goto(base + "account");
      await selector.waitFor();
      assert.equal(await selector.locator("option:checked").innerText(), label);
      await member.locator('html[data-member-theme="ruby"]').waitFor();
    }
    await member.goto(base + "account/settings");
    assert.ok(await theme("ruby").locator("input").isChecked());
    await theme("modern").click();
    await member.locator('html[data-member-theme="modern"]').waitFor();
    console.log("Member appearance persisted across reload and cohort changes");
    await nextCohort(staff);
    await expectText(staff, "อนุมัติแล้ว");
    await navigate(staff, "ตารางเรียน");
    await expectText(staff, "Executive Roundtable");
    await staff.reload();
    await expectText(staff, "Executive Roundtable");
    await staff.goBack();
    await expectText(staff, "อนุมัติแล้ว");
    console.log(
      "Switched between two enrolled cohorts with separate schedules",
    );
    await member.goto(base + "members");
    await member.locator('input[type="search"]').waitFor();
    await member.goto(base + "support");
    await member.getByRole("button", { name: /ส่งคำขอใหม่/ }).waitFor();
    assert.equal(
      await member.locator('main a[href="/chats/rm-concierge"]').count(),
      1,
    );
    await capture(member, "member-help");
    await member.getByRole("button", { name: /ส่งคำขอใหม่/ }).click();
    await member.locator("#support-language").click();
    await member.getByRole("option", { name: "ไทย", exact: true }).click();
    await member.locator("#support-subject").fill("Schedule question");
    await member.locator("#support-description").fill("Where is the meeting?");
    await member.locator('button[type="submit"]').first().click();
    await expectText(member, "Schedule question");
    await member.getByRole("button", { name: /Schedule question/ }).click();
    await member.getByLabel("ข้อความติดตามเรื่อง").fill("Please confirm the city.");
    await button(member, "ส่งข้อความเพิ่มเติม");
    await expectText(member, "Please confirm the city.");
    assert.equal(
      await staff.getByRole("link", { name: /คำขอช่วยเหลือ/ }).count(),
      0,
    );
    const care = await signIn("center");
    await nextCohort(care);
    await expectText(care, "เรื่องใหม่");
    assert.ok(
      !(await care.locator("body").innerText()).includes("Schedule question"),
    );
    await capture(care, "care-before");
    await button(care, "รับเรื่อง");
    await expectText(care, "กำลังดูแล");
    await expectText(care, "Where is the meeting?");
    await expectText(care, "Please confirm the city.");
    await capture(care, "care-after");
    await button(care, "ตอบและปิดเรื่อง");
    await fill(care, "answer", "Meet in Bangkok");
    await fill(care, "reason", "answered");
    // Member follows up while the owner has a closure draft open.
    const extra = "Please include the room.";
    await member.getByLabel("ข้อความติดตามเรื่อง").fill(extra);
    await button(member, "ส่งข้อความเพิ่มเติม");
    await expectText(member, extra);
    const review = care.getByRole("button", { name: "ตรวจข้อความใหม่แล้ว" });
    if (!(await review.isVisible())) await button(care, "ยืนยันตอบและปิดเรื่อง");
    await review.waitFor();
    assert.equal(
      await care.locator('[name="answer"]').inputValue(),
      "Meet in Bangkok",
    );
    assert.ok(
      await care.getByRole("button", { name: "ยืนยันตอบและปิดเรื่อง" }).isDisabled(),
    );
    await review.click();
    await fill(care, "answer", "Meet in Bangkok, Room A");
    await button(care, "ยืนยันตอบและปิดเรื่อง");
    await expectText(care, "ไม่มีคำขอที่ต้องดูแล");
    await button(care, /ปิดแล้ว/);
    await care.getByLabel("ค้นหาคำขอ").fill(extra);
    await expectText(care, "Meet in Bangkok, Room A");
    await care.close();
    await member.reload();
    await expectText(member, "Schedule question");
    await member.getByRole("button", { name: /Meet in Bangkok/ }).click();
    await member
      .getByText("Meet in Bangkok, Room A", { exact: true })
      .waitFor();
    assert.equal(await member.getByLabel("ข้อความติดตามเรื่อง").count(), 0);
    await capture(member, "member-help-resolved");
    assert.equal(
      (
        await (
          await member.request.get(base + "api/v1/support/requests")
        ).json()
      ).items[0].status,
      "resolved",
    );
    console.log("Card, profile persistence and support request verified");
    // The navigation still refreshes unread messages on Settings. Verify that
    // this active tab loses access on the first poll after suspension.
    await member.goto(base + "account/settings");
    await theme("modern").waitFor();
    assert.ok(await theme("modern").locator("input").isChecked());
    await navigate(staff, /สมาชิก/);
    await expectText(staff, "อนุมัติแล้ว");
    await staff
      .getByRole("table", { name: "ทะเบียนสมาชิก" })
      .getByRole("button", { name: /^จัดการ / })
      .click();
    await staff.getByRole("menuitem", { name: "ขอระงับสิทธิ์" }).click();
    await fill(staff, "reason", "review suspension");
    await button(staff, "ส่งให้พิจารณา");
    await navigate(staff, /รอพิจารณา/);
    await expectText(staff, "review suspension");
    assert.equal(
      await staff.getByRole("button", { name: "อนุมัติคำขอ" }).count(),
      0,
    );
    const lead = await signIn("director");
    await nextCohort(lead);
    await navigate(lead, /รอพิจารณา/);
    await button(lead, "อนุมัติคำขอ");
    await expectText(lead, "อนุมัติแล้ว รอเจ้าหน้าที่หลักสูตรดำเนินการ");
    await button(staff, "โหลดข้อมูลใหม่");
    assert.deepEqual(errors, []);
    await button(staff, "ยืนยันระงับสิทธิ์");
    await expectText(staff, "ไม่มีคำขอรอพิจารณา");
    await navigate(staff, /สมาชิก/);
    await expectText(staff, "ระงับแล้ว");
    await member.getByRole("heading", { name: "ยืนยันตัวตนอีกครั้ง" }).waitFor();
    assert.deepEqual(errors.splice(0), ["401 /api/v1/chat/threads"]);
    assert.equal(await member.locator(".home-care, .member-dock").count(), 0);
    await capture(member, "member-access-revoked");
    assert.equal(
      (await member.request.get(base + "api/v1/session")).status(),
      401,
    );
    assert.equal(
      (await member.request.get(base + "api/v1/support/requests")).status(),
      401,
    );
    await member.close();
    const system = await signIn("super", 320);
    await button(system, "สร้างบัญชี");
    await fill(system, "contact", "viewer@c2t.test");
    await button(system, "ยืนยันสร้างบัญชี");
    await expectText(system, "สร้างบัญชีเรียบร้อยแล้ว");
    await navigate(staff, "รายการสิทธิ์");
    await button(staff, "ขอสิทธิ์");
    await fill(staff, "contact", "viewer@c2t.test");
    await choose(
      staff,
      staff.getByRole("combobox", { name: "บทบาทที่ต้องการ" }),
      "V",
    );
    await fill(staff, "endsAt", day + "T12:00");
    await fill(staff, "reason", "test report");
    await button(staff, "ยืนยันขอสิทธิ์");
    await staff
      .getByText("รอพิจารณา", { exact: true })
      .filter({ visible: true })
      .last()
      .waitFor();
    await navigate(lead, "รายการสิทธิ์");
    await button(lead, "อนุมัติ");
    await button(lead, "ยืนยันอนุมัติ");
    await expectText(lead, "อนุมัติเรียบร้อยแล้ว");
    await lead.close();
    await system.reload();
    await system.getByRole("button", { name: "เปิดสิทธิ์", exact: true }).waitFor();
    await capture(system, "permissions-320");
    await navigate(system, /สิทธิ์ตามบทบาท/);
    await choose(
      system,
      system.getByRole("combobox", { name: "เปรียบเทียบกับ" }),
      "R",
    );
    await system.getByRole("checkbox", { name: "เฉพาะที่ต่างกัน" }).check();
    await capture(system, "catalogue-320");
    await navigate(system, /รายการสิทธิ์/);
    await button(system, "เปิดสิทธิ์");
    await button(system, "ยืนยันเปิดสิทธิ์");
    await expectText(system, "เปิดสิทธิ์เรียบร้อยแล้ว");
    await system.close();
    const viewer = await signIn("viewer");
    await expectText(viewer, "สมาชิกที่ลงทะเบียน");
    assert.ok(
      !(await viewer.locator("body").innerText()).includes("Test Member"),
    );
    await capture(viewer, "viewer");
    await openMenu(staff);
    await button(staff, "ออกจากระบบ");
    await expectText(staff, "เข้าสู่ระบบเจ้าหน้าที่");
    await staff.setViewportSize({ width: 320, height: 740 });
    await staff.goto(base + "admin?dev=roles");
    const picker = staff.getByRole("dialog", { name: "เลือกบทบาททดสอบ" });
    await picker.waitFor();
    await capture(staff, "dev-picker");
    await chooseRole(picker, "Program Admin");
    await picker.waitFor({ state: "hidden" });
    await button(staff, "เพิ่มสมาชิก");
    await button(staff, "ปิด");
    await button(staff, "สลับบทบาท");
    assert.equal(
      await picker.getByRole("button", { name: "Program Admin" }).isDisabled(),
      true,
    );
    await chooseRole(picker, "Executive Viewer");
    await expectText(staff, "สมาชิกที่ลงทะเบียน");
    assert.equal(
      await staff.getByRole("button", { name: "เพิ่มสมาชิก" }).count(),
      0,
    );
    assert.ok(
      !(await staff.locator("body").innerText()).includes("Test Member"),
    );
    const session = async () =>
      await (await staff.request.get(base + "api/v1/admin/session")).json();
    assert.deepEqual(
      (await session()).grants.map((g) => g.role),
      ["V"],
    );
    await staff.reload();
    await expectText(staff, "สมาชิกที่ลงทะเบียน");
    await button(staff, "สลับบทบาท");
    await chooseRole(picker, "Tech Admin");
    await accountLabel(staff, "super");
    assert.deepEqual(
      (await session()).grants.map((g) => g.role),
      ["S"],
    );
    assert.deepEqual(
      await (await staff.request.get(base + "api/v1/admin/cohorts")).json(),
      [],
    );
    await openMenu(staff);
    await button(staff, "ออกจากระบบ");
    await button(staff, "เลือกบทบาททดสอบ");
    await chooseRole(picker, "Service Center");
    await navigate(staff, /คำขอ/);
    assert.ok((await session()).grants.every((g) => g.role === "C"));
    await openMenu(staff);
    await button(staff, "ออกจากระบบ");
    await expectText(staff, "เข้าสู่ระบบเจ้าหน้าที่");
    assert.deepEqual(errors, []);
    console.log(
      "Session revocation, logout and local role switch checks passed",
    );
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
    await server?.close();
    await app?.close();
    rmSync(dir, { force: true, recursive: true });
  }
}
check().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
