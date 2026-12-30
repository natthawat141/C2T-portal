import assert from "node:assert/strict";
import { rmOnboarding, workAlerts } from "@c2t/types/office-work";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const root = await role("root");
  const rm = await role("rm");
  const programme = await role("programme");
  const name = "Test Learner";
  const email = "new.student@example.test";
  const { id } = await root.cmd("member.add", {
    people: [{ name, contact: email, language: "th", company: "Test" }],
  });
  const url = root.path + "/invitations/" + id;
  const issue = (user, mail = email) =>
    user.client.post(url, {
      headers: user.headers,
      data: { email: mail, personal: true },
    });
  assert.equal((await issue(root)).status(), 404);
  const person = async (user) =>
    (await user.get()).people.find((p) => p.id === id);
  assert(!(await person(rm)));
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const shot = async (page, stage) => {
    await page.evaluate(() => document.fonts.ready);
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: process.env.SHOT_DIR + "/" + stage + ".png",
        animations: "disabled",
      });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  };
  try {
    const admin = await browser.newPage({
      viewport: { width: 1350, height: 850 },
    });
    admin.setDefaultTimeout(12000);
    await admin.goto(address + "?as=root&cohort=c1&view=members&id=" + id);
    await admin.getByRole("button", { name: "ตรวจและอนุมัติทะเบียน" }).click();
    const approval = admin.getByRole("dialog", { name: "ยืนยันทะเบียนสมาชิก" });
    await approval.getByRole("button", { name: "อนุมัติ", exact: true }).click();
    await approval.waitFor({ state: "hidden" });
    assert.equal((await issue(rm)).status(), 403);
    assert.equal((await issue(programme, "other@example.test")).status(), 409);
    const onboarding = admin.locator(".member-onboarding");
    await onboarding
      .getByText(/ยังไม่ได้ออกลิงก์/)
      .first()
      .waitFor();
    await shot(admin, "approved-before-assignment");
    await admin
      .getByRole("button", { name: /^(มอบหมาย RM|เลือก RM)$/ })
      .first()
      .click();
    const assignment = admin.getByRole("dialog");
    const owner = assignment.locator('[data-tour-field="owner"] input:visible');
    await owner.click();
    await admin.getByRole("option", { name: rm.ctx.name }).waitFor();
    await shot(admin, "assignment-options");
    await admin.getByRole("option", { name: rm.ctx.name }).click();
    await assignment
      .locator('[data-tour-field="reason"] textarea:visible')
      .fill("ดูแลสมาชิกใหม่ก่อนเริ่มคาบแรก");
    await assignment.getByRole("button", { name: "ตรวจรายการ" }).click();
    assert((await assignment.innerText()).includes(name));
    assert((await assignment.innerText()).includes(rm.ctx.name));
    await shot(admin, "assignment-review");
    await assignment.getByRole("button", { name: "ยืนยันและแจ้งสมาชิก" }).click();
    await assignment.waitFor({ state: "hidden" });
    const change = admin
      .getByRole("button", { name: "เปลี่ยน RM", exact: true })
      .first();
    await change.waitFor();
    const assigned = await person(root);
    assert.equal(assigned.owner, rm.ctx.grant);
    assert.equal(assigned.portalInvitation?.status, "none");
    assert.equal((await person(rm)).activated, false);
    await shot(admin, "assigned-before-invite");
    await change.click();
    const alternate = await role("rm2");
    assert((await owner.inputValue()).includes(alternate.ctx.name));
    await assignment
      .getByRole("button", { name: "ยกเลิก", exact: true })
      .click();
    await assignment.waitFor({ state: "hidden" });
    assert.equal((await person(root)).owner, rm.ctx.grant);

    const queued = async (user) => {
      const data = await user.get();
      const included = rmOnboarding(data).some((x) => x.id === id);
      assert.equal(
        workAlerts(data).some((a) => a.key === "access:" + id),
        included,
      );
      return included;
    };
    const alertVersion = async (user) =>
      workAlerts(await user.get()).find((a) => a.key === "access:" + id)
        ?.version;
    assert(await queued(rm));
    const firstVersion = await alertVersion(rm);
    assert(!(await queued(alternate)));
    const handoff = {
      ids: [id],
      owner: alternate.ctx.grant,
      reason: "ส่งต่อเพื่อตรวจการเข้าใช้",
    };
    await root.cmd("member.cover", {
      ...handoff,
      until: new Date(Date.now() + 3600000).toISOString(),
    });
    assert(!(await queued(rm)));
    assert(await queued(alternate));
    const coverVersion = await alertVersion(alternate);
    await root.cmd("member.assign", handoff);
    assert.notEqual(await alertVersion(alternate), coverVersion);
    assert(!(await person(rm)));
    assert(await queued(alternate));
    await root.cmd("member.assign", { ...handoff, owner: rm.ctx.grant });
    assert(await queued(rm));
    assert.notEqual(await alertVersion(rm), firstVersion);
    assert(!(await queued(alternate)));
    await rm.cmd("member.access", { ids: [id], mode: "notified", via: "แชต" });
    assert.equal((await person(root)).accessState, "notified");
    assert.equal((await issue(programme)).status(), 201);
    assert.equal((await person(rm)).accessState, "new");
    assert.equal((await person(root)).accessState, "new");
    const beforeRevoke = (await rm.get()).version;
    assert.equal(
      (
        await root.client.post(url + "/revoke", {
          headers: root.headers,
          data: {},
        })
      ).status(),
      201,
    );
    assert.equal((await person(root)).portalInvitation?.status, "revoked");
    const contact = { ids: [id], mode: "notified", via: "แชต" };
    await rm.cmd("member.access", contact, 409, beforeRevoke);
    const beforeIssue = (await rm.get()).version;
    await admin.reload();
    await admin
      .getByRole("button", { name: "ลิงก์เชิญ " + name, exact: true })
      .click();
    const dlg = admin.getByRole("dialog", { name: "ลิงก์เชิญเข้า Portal" });
    await dlg.locator("input[type=email]").fill(email);
    await dlg.getByRole("checkbox").check();
    await shot(admin, "invite-member");
    await dlg.getByRole("button", { name: "ออกลิงก์ใหม่", exact: true }).click();
    const link = await dlg.getByLabel("ลิงก์เฉพาะผู้เรียน").inputValue();
    assert(link.startsWith(new URL(memberAddress).origin + "/#invite="));
    await dlg.getByRole("button", { name: "ปิด", exact: true }).click();
    await dlg.waitFor({ state: "hidden" });
    await onboarding
      .getByText(/รอผู้เรียนยืนยัน/)
      .first()
      .waitFor();
    await rm.cmd("member.access", contact, 409, beforeIssue);
    const pending = await person(root);
    assert.equal(pending.accessState, "new");
    assert.equal(pending.portalInvitation?.status, "pending");
    assert.deepEqual(Object.keys(pending.portalInvitation).sort(), [
      "expiresAt",
      "issuedAt",
      "status",
    ]);
    assert.equal(pending.activated, false);
    assert(!Object.hasOwn(await person(rm), "portalInvitation"));
    await shot(admin, "waiting-for-activation");

    const staff = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    staff.setDefaultTimeout(15000);
    const openAlerts = async () => {
      await staff.goto(address + "?as=rm&cohort=c1&view=work");
      await staff.locator(".work-bell").click();
      await staff.getByRole("dialog", { name: "แจ้งเตือนของฉัน" }).waitFor();
    };
    const alert = staff
      .locator(".work-alert")
      .filter({ hasText: name, hasNotText: "แนะนำตัว" });
    await openAlerts();
    await alert.click();
    await staff.waitForURL(
      ({ searchParams }) =>
        searchParams.get("view") === "members" && searchParams.get("id") === id,
    );
    await staff.locator(".member-onboarding").waitFor();
    assert.equal(
      await staff.getByRole("button", { name: /ลิงก์เชิญ/ }).count(),
      0,
    );
    await shot(staff, "rm-assigned");
    await staff.getByRole("button", { name: "บันทึกปัญหาการเข้าใช้" }).click();
    await staff.getByRole("menuitem", { name: "ส่งไม่ถึง" }).waitFor();
    await shot(staff, "rm-menu");
    await staff.keyboard.press("Escape");
    await staff
      .getByRole("button", { name: "บันทึกว่าแจ้งแล้ว", exact: true })
      .click();
    const log = staff.getByRole("dialog");
    await log.locator('[data-tour-field="via"] input:visible').click();
    await staff.getByRole("option", { name: "โทรศัพท์", exact: true }).click();
    await log.getByRole("button", { name: "ยืนยันว่าแจ้งแล้ว 1 คน" }).click();
    await log.waitFor({ state: "hidden" });
    assert.equal((await person(root)).accessState, "notified");
    assert.equal((await person(root)).activated, false);
    await shot(staff, "rm-contacted");
    await staff.goto(address + "?as=rm&cohort=c1&view=work");
    await staff.locator(".work-bell").waitFor();
    await shot(staff, "home-mobile");
    await staff.setViewportSize({ width: 1440, height: 900 });
    await shot(staff, "home-wide");
    await staff.locator(".rm-welcome").click();
    await staff.waitForURL(
      ({ searchParams }) =>
        searchParams.get("filter") === "mine" &&
        searchParams.get("tab") === "access",
    );
    await staff.getByText(name, { exact: true }).first().click();
    await staff
      .locator(".member-onboarding")
      .getByText(/แจ้งแล้ว ·/)
      .waitFor();
    assert.equal(new URL(staff.url()).searchParams.get("id"), id);
    await openAlerts();
    await alert.waitFor();
    const learner = await browser.newPage({
      viewport: { width: 1366, height: 830 },
      locale: "th-TH",
    });
    learner.setDefaultTimeout(12000);
    const errors = [];
    learner.on("pageerror", (e) => errors.push(e.name));
    learner.on("response", (res) => {
      if (res.status() >= 400)
        errors.push(new URL(res.url()).pathname + " " + res.status());
    });
    try {
      await learner.goto(link).catch(() => {
        throw Error("Could not open the disposable invitation");
      });
      await learner.locator("#invite-email").waitFor();
      assert.equal(new URL(learner.url()).hash.length, 0);
      await shot(learner, "welcome-wide");
      await learner.setViewportSize({ width: 390, height: 844 });
      await shot(learner, "welcome-phone");
      await learner.locator("#invite-email").fill(email);
      await learner.locator("#invite-phone").fill("0812345678");
      await learner.locator('form button[type="submit"]').click();
      const otp = learner.locator("#invite-code");
      await otp.waitFor();
      assert.equal((await otp.inputValue()).length, 6);
      await learner.locator('form button[type="submit"]').click();
      const field = learner.locator("#profile-displayName");
      await field.waitFor();
      assert.equal(await field.inputValue(), name);
      await admin.reload();
      await onboarding
        .getByText(/เข้าใช้รุ่นนี้แล้ว/)
        .first()
        .waitFor();
      assert.equal((await person(root)).portalInvitation?.status, "accepted");
      const active = await person(rm);
      assert.equal(active.activated, true);
      assert(!Object.hasOwn(active, "portalInvitation"));
      await staff.bringToFront();
      await alert.waitFor({ state: "detached" });
      await staff
        .locator(".work-alert")
        .filter({ hasText: name })
        .filter({ hasText: "แนะนำตัว" })
        .waitFor();
      await staff.getByRole("dialog", { name: "แจ้งเตือนของฉัน" }).waitFor();
      await shot(admin, "activated-member");
      await shot(learner, "edit-profile");
      await field.fill("New profile");
      const saving = learner.waitForResponse(
        (r) =>
          r.url().endsWith("/member-profile") &&
          r.request().method() === "POST",
      );
      await learner
        .locator('.member-profile-edit button[type="submit"]')
        .click();
      assert.equal((await saving).status(), 201);
      await learner.reload();
      await field.waitFor();
      assert.equal(await field.inputValue(), "New profile");
      assert.equal(
        (await root.get()).people.find((p) => p.id === id).name,
        "New profile",
      );
      assert.equal(
        (await (await root.client.get(url, { headers: root.headers })).json())
          .status,
        "accepted",
      );
      await learner.context().clearCookies();
      await learner.goto(new URL("/login", link).href);
      await learner.locator('a[href="/login?method=email"]').click();
      await learner.locator("#member-login").fill(email);
      await learner.locator('form button[type="submit"]').click();
      await learner.locator("#member-otp").waitFor();
      assert.equal(
        (await learner.locator("#member-otp").inputValue()).length,
        6,
      );
      await learner.locator('form button[type="submit"]').click();
      await learner.waitForURL("**/home");
      await learner.goto(new URL("/account/edit", link).href);
      await field.waitFor();
      assert.equal(await field.inputValue(), "New profile");
      assert.deepEqual(
        errors.filter((msg) => msg !== "/api/v1/office/session 401"),
        [],
      );
      console.log(
        "OK · approval, RM assignment and alert, private invitation, OTP activation clears the alert, profile and updated roster",
      );
    } catch (e) {
      if (process.env.SHOT_DIR)
        await learner.screenshot({
          path: process.env.SHOT_DIR + "/last-step.png",
          mask: [learner.locator("input, textarea")],
        });
      console.error(errors);
      throw e;
    }
  } finally {
    await browser.close();
  }
}, true);
