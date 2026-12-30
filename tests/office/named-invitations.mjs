import assert from "node:assert/strict";
import { join } from "node:path";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const name = "Named Invite Learner";
const email = "invite.owner@example.test";
const phone = "0812345678";
const memberOrigin = new URL(memberAddress).origin;
const button = (scope, title) =>
  scope.getByRole("button", { name: title, exact: true });

async function shot(page, stage) {
  await page.evaluate(() => document.fonts.ready);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "Page overflow at " + stage,
  );
  await page.screenshot({
    path: join(
      process.env.SHOT_DIR || ".local/welcome-qa",
      "named-" + stage + ".png",
    ),
    animations: "disabled",
  });
}

// Use only the isolated review app's auto-filled code. Never log a code or URL.
async function submitCode(page, field, endpoint) {
  const submit = page.locator('form button[type="submit"]');
  await submit.click();
  const code = page.locator(field);
  await code.waitFor();
  assert.equal((await code.inputValue()).length, 6);
  const [response] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().endsWith(endpoint) && r.request().method() === "POST",
    ),
    submit.click(),
  ]);
  return response;
}

async function login(page) {
  await page.locator("#member-login").fill(email);
  return submitCode(page, "#member-otp", "/auth/member/verify");
}

await sandbox(async (role) => {
  const root = await role("root");
  const rm = await role("rm");
  const path = root.path + "/named-invitations";
  assert.equal(
    (
      await rm.client.post(path, { headers: rm.headers, data: { name } })
    ).status(),
    403,
  );
  const roster = async () =>
    (await root.get()).people.filter(
      (m) => m.name === name && m.status === "approved",
    );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    const admin = await browser.newPage({
      viewport: { width: 1366, height: 850 },
    });
    const learner = await browser.newPage({
      viewport: { width: 390, height: 844 },
      locale: "en-US",
    });
    const errors = [];
    for (const page of [admin, learner]) {
      page.setDefaultTimeout(15000);
      page.on("pageerror", (e) => errors.push(e.name));
    }
    await admin.goto(address + "?as=root&cohort=c1&view=members");
    await button(admin, "เชิญสมาชิก").click();
    const dialog = admin.getByRole("dialog", { name: "เชิญสมาชิก" });
    await dialog.getByRole("textbox", { name: "ชื่อผู้รับเชิญ" }).fill(name);
    assert.equal(
      await dialog.locator("input[type=email],input[type=tel]").count(),
      0,
    );
    await shot(admin, "create");
    await button(dialog, "สร้างลิงก์เชิญ").click();
    const field = dialog.getByLabel("ลิงก์เฉพาะผู้เรียน");
    const link = await field.inputValue();
    assert.equal(new URL(link).origin, memberOrigin);
    assert(/^#invite=[\w-]{43}$/.test(new URL(link).hash));
    await button(dialog, "เสร็จสิ้น").click();
    assert.equal((await roster()).length, 0);

    await learner.goto(link).catch(() => {
      throw Error("Could not open the disposable invitation");
    });
    await learner.locator("#invite-email").waitFor();
    assert.equal(new URL(learner.url()).hash.length, 0);
    assert(!(await learner.locator("body").innerText()).includes(name));
    await shot(learner, "welcome");
    await learner.locator("#invite-email").fill(email);
    await learner.locator("#invite-phone").fill(phone);
    const claim = await submitCode(learner, "#invite-code", "/welcome/verify");
    assert.equal(claim.status(), 201);
    assert.deepEqual(await claim.json(), { pendingReview: true });
    await learner
      .getByRole("heading", { name: "Waiting for approval" })
      .waitFor();
    await shot(learner, "waiting");
    assert.equal((await roster()).length, 0);

    await learner.getByRole("link", { name: "Go to sign in" }).click();
    const denied = await login(learner);
    assert(
      [401, 403].includes(denied.status()),
      "Login before approval must fail",
    );

    // The reviewer can pick up a verified submission after closing and reloading.
    await admin.reload();
    await button(admin, "เชิญสมาชิก").click();
    await button(dialog, "คำเชิญในรุ่นนี้").click();
    await button(dialog, "ตรวจสอบ " + name).click();
    await dialog.getByText(email, { exact: false }).first().waitFor();
    assert((await dialog.innerText()).replace(/[\s()-]/g, "").includes(phone));
    await shot(admin, "review");
    const programme = await role("programme");
    const other = await role("root", "c2");
    const row = (await root.get()).namedReviews.find(
      (item) => item.name === name,
    );
    assert.deepEqual(Object.keys(row).sort(), [
      "id",
      "name",
      "verifiedAt",
      "version",
    ]);
    assert(
      (await programme.get()).namedReviews.some((item) => item.id === row.id),
    );
    const selected = async (actor, version = row.version) =>
      actor.client.get(
        actor.path + "/named-invitations/" + row.id + "/review/" + version,
        { headers: actor.headers },
      );
    assert.equal((await selected(programme)).status(), 200);
    assert.equal((await selected(other)).status(), 409);
    for (const key of ["rm", "manager", "lead", "bd"]) {
      const actor = await role(key);
      assert.equal((await selected(actor)).status(), 403);
      assert.equal((await actor.get()).namedReviews, undefined);
    }
    await admin.goto(address + "?cohort=c1&view=work");
    const summary = admin.getByRole("button", {
      name: /ตรวจคำเชิญก่อนอนุมัติเข้ารุ่น/,
    });
    await summary.waitFor();
    assert((await summary.innerText()).includes(name));
    assert(!(await admin.locator("body").innerText()).includes(email));
    await shot(admin, "work");
    await summary.click();
    const review = admin.getByRole("dialog", { name: "ตรวจคำเชิญ" });
    await review.getByText(email, { exact: false }).first().waitFor();
    const old = admin.url();
    await button(review, "กลับไปดูงานวันนี้").click();
    await admin.locator(".work-bell").click();
    const notice = admin.locator(".work-alert").filter({ hasText: name });
    await notice.waitFor();
    assert(!(await notice.innerText()).includes(email));
    await notice.click();
    await review.getByText(email, { exact: false }).first().waitFor();
    assert.equal(admin.url(), old);
    await button(review, "อนุมัติเข้ารุ่น").click();
    await review.getByText("อนุมัติเข้ารุ่นแล้ว", { exact: false }).first().waitFor();
    await button(review, "เปิดทะเบียนและตรวจผู้ดูแล").click();
    const onboarding = admin.locator(".member-onboarding");
    await onboarding.getByText("ผู้เรียนยืนยันบัญชีแล้ว").waitFor();
    assert.equal(
      await onboarding.getByRole("button", { name: /ลิงก์เชิญ/ }).count(),
      0,
    );
    await shot(admin, "verified-handoff");
    assert.equal((await roster()).length, 1);
    assert.equal((await selected(root)).status(), 409);
    await admin.goto(old);
    await review.getByText(/ไม่อยู่ในคิว/).waitFor();
    assert(!(await review.innerText()).includes(email));
    assert.equal(await button(review, "อนุมัติเข้ารุ่น").count(), 0);
    await button(review, "กลับไปดูงานวันนี้").click();
    await button(admin, "อัปเดตรายการ").waitFor();
    assert.equal(await summary.count(), 0);
    await admin.locator(".work-bell").click();
    await admin.getByRole("dialog", { name: "แจ้งเตือนของฉัน" }).waitFor();
    assert.equal(await notice.count(), 0);

    await learner.goto(memberOrigin + "/login?method=email");
    assert.equal((await login(learner)).status(), 201);
    await learner.waitForURL(memberOrigin + "/account/edit?welcome=1");
    await learner.locator("#profile-displayName").waitFor();
    await learner.reload();
    assert.equal(
      await learner.locator("#profile-displayName").inputValue(),
      name,
    );
    assert.equal(await learner.locator("#contact-email").inputValue(), email);
    assert.equal(await learner.locator("#contact-phone").inputValue(), phone);
    await shot(learner, "profile");
    assert.deepEqual(errors, []);
    console.log(
      "OK · name-only invitation, learner email OTP, no access before review, scoped notifications, direct review, stale link and login",
    );
  } finally {
    await browser.close();
  }
}, true);
