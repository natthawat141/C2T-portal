import assert from "node:assert/strict";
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
  await root.cmd("member.review", { status: "approved", ids: [id] });
  assert.equal((await issue(rm)).status(), 403);
  assert.equal((await issue(programme, "other@example.test")).status(), 409);
  assert.equal((await issue(programme)).status(), 201);
  assert.equal(
    (
      await root.client.post(url + "/revoke", {
        headers: root.headers,
        data: {},
      })
    ).status(),
    201,
  );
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
    await admin
      .getByRole("button", { name: "ลิงก์เชิญ " + name, exact: true })
      .click();
    const dlg = admin.getByRole("dialog", { name: "ลิงก์เชิญเข้า Portal" });
    await dlg.locator("input[type=email]").fill(email);
    await dlg.getByRole("checkbox").check();
    await shot(admin, "invite-member");
    await dlg.getByRole("button", { name: "ออกลิงก์ใหม่", exact: true }).click();
    const link = await dlg.getByLabel("ลิงก์เฉพาะผู้เรียน").inputValue();
    assert.equal(new URL(link).origin, new URL(memberAddress).origin);
    const learner = await browser.newPage({
      viewport: { width: 1366, height: 830 },
      locale: "th-TH",
    });
    learner.setDefaultTimeout(12000);
    const errors = [];
    learner.on("pageerror", (e) => errors.push(e.message));
    learner.on("response", (res) => {
      if (res.status() >= 400)
        errors.push(new URL(res.url()).pathname + " " + res.status());
    });
    try {
      await learner.goto(link);
      await learner.locator("#invite-email").waitFor();
      assert.equal(new URL(learner.url()).hash, "");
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
        "OK · approved registration, scoped invitation, welcome at 1366/390, OTP, profile and updated roster",
      );
    } catch (e) {
      if (process.env.SHOT_DIR)
        await learner.screenshot({
          path: process.env.SHOT_DIR + "/last-step.png",
        });
      console.error(errors);
      throw e;
    }
  } finally {
    await browser.close();
  }
}, true);
