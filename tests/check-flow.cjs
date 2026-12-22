const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const base = process.env.PREVIEW_URL || "http://127.0.0.1:8775/";
const shotDir = process.env.SHOT_DIR;
const sampleContact = `savefail-${randomUUID()}@demo.test`;
const age = "1985-07-14";

function open(page, route) {
  return page.goto(new URL(route, base).href);
}

async function verifyViewport(page, label) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => image.getClientRects().length)
        .map((image) => image.decode()),
    );
  });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    `${label} should not overflow horizontally`,
  );
  if (shotDir) {
    fs.mkdirSync(shotDir, { recursive: true });
    await page.screenshot({ path: path.join(shotDir, `${label}.png`) });
  }
}

async function language(page, trigger, option) {
  await page.getByRole("button", { name: trigger, exact: true }).click();
  await page.getByRole("button", { name: option }).click();
}

async function requestOtp(page, contact) {
  await page.getByLabel("เบอร์โทรศัพท์หรืออีเมล").fill(contact);
  await page.getByRole("button", { name: "ขอรหัสยืนยัน" }).click();
  await page.waitForURL("**/verify");
}

async function verifyOtp(page, code = "123456") {
  await page.locator("input[data-input-otp]").fill(code);
  await page.getByRole("button", { name: "ยืนยันและเข้าสู่ระบบ" }).click();
}

async function next(page, target) {
  await page.getByRole("button", { name: "ถัดไป", exact: true }).click();
  await page.waitForURL(`**/onboarding/${target}`);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  });
  try {
    const context = await browser.newContext({
      locale: "th-TH",
      viewport: { width: 390, height: 844 },
      reducedMotion: "reduce",
      acceptDownloads: true,
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    page.setDefaultNavigationTimeout(15000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    const navigation = () =>
      page.getByRole("navigation", { name: "เมนูสำหรับสมาชิก" });

    // Access is server-backed and freshly opened portals default to English.
    let rejectRestore = true;
    await page.route("**/api/v1/session", async (route) => {
      if (!rejectRestore) return route.continue();
      return route.fulfill({
        status: 503,
        contentType: "application/problem+json",
        body: JSON.stringify({
          title: "Test service interruption",
          status: 503,
        }),
      });
    });
    await open(page, "/programme");
    const retryRestore = page.getByRole("button", { name: "Try again" });
    await retryRestore.waitFor();
    rejectRestore = false;
    await retryRestore.click();
    await page.waitForURL("**/login");
    await page.unroute("**/api/v1/session");
    await page
      .getByRole("heading", { name: "Select language", exact: true })
      .waitFor();
    assert.equal(await page.locator("#login-contact").count(), 0);
    const firstVisit = page.locator(".first-visit");
    const languageOptions = firstVisit.locator(".first-languages");
    const themeOptions = firstVisit.getByRole("radiogroup");
    async function checkPreferenceScreen(label, choices) {
      await choices.waitFor();
      await verifyViewport(page, label);
      const art = await firstVisit.locator(".first-visit-art").boundingBox();
      const content = await choices.boundingBox();
      const { height, width } = page.viewportSize();
      assert.ok(
        art && art.height >= 100 && art.y + art.height <= height + 1,
        label,
      );
      assert.ok(
        content &&
          (art.y >= content.y + content.height - 1 ||
            art.x + art.width <= content.x + 1),
        label,
      );
      assert.ok(
        content.x + content.width <= width &&
          content.y + content.height <= height,
        label,
      );
    }
    assert.equal(await languageOptions.getByRole("button").count(), 3);
    assert.equal(await themeOptions.count(), 0);
    await checkPreferenceScreen("language-mobile", languageOptions);
    await page.setViewportSize({ width: 320, height: 600 });
    await checkPreferenceScreen("language-small", languageOptions);
    await firstVisit.getByRole("button", { name: "English" }).press("Enter");
    await firstVisit.getByRole("heading", { name: "Choose a theme" }).waitFor();
    assert.equal(await languageOptions.count(), 0);
    assert.ok(
      await themeOptions.getByRole("radio", { name: "Modern" }).isChecked(),
    );
    await checkPreferenceScreen(
      "theme-small",
      firstVisit.locator(".first-themes"),
    );
    const nextButton = await page
      .getByRole("button", { name: "Continue", exact: true })
      .boundingBox();
    assert.ok(nextButton && nextButton.y + nextButton.height <= 600);
    await page.goBack();
    await page.waitForURL("**/login");
    await page.setViewportSize({ width: 928, height: 805 });
    await checkPreferenceScreen("language-wide", languageOptions);
    await firstVisit.getByText("简体中文").click();
    await firstVisit.getByText("选择主题").waitFor();
    await checkPreferenceScreen(
      "theme-wide",
      firstVisit.locator(".first-themes"),
    );
    await firstVisit.getByRole("button", { name: "返回" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await firstVisit.getByText("ภาษาไทย").click();
    await firstVisit.getByText("Ruby").click();
    assert.ok(await firstVisit.locator("input[value=ruby]").isChecked());
    await checkPreferenceScreen(
      "setup-theme",
      firstVisit.locator(".first-themes"),
    );
    await page.setViewportSize({ width: 852, height: 393 });
    await checkPreferenceScreen(
      "theme-landscape",
      firstVisit.locator(".first-themes"),
    );
    await firstVisit.getByRole("button", { name: "ย้อนกลับ" }).click();
    await checkPreferenceScreen("language-landscape", languageOptions);
    await page.setViewportSize({ width: 390, height: 844 });
    await firstVisit.getByText("English").click();
    assert.ok(await firstVisit.locator("input[value=ruby]").isChecked());
    await firstVisit.getByRole("button", { name: "Continue" }).click();
    await page.locator('html[data-member-theme="ruby"]').waitFor();
    await page
      .getByRole("heading", { name: "Sign in to C2T", exact: true })
      .waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    const loginContact = page.locator("#login-contact");
    await loginContact.fill("test@example.test");
    await page.getByRole("button", { name: "Language", exact: true }).click();
    const picker = page.getByRole("dialog");
    await picker.waitFor();
    await picker.locator(".first-visit-art").waitFor();
    assert.equal(await picker.getByRole("radiogroup").count(), 0);
    assert.deepEqual(await picker.boundingBox(), {
      x: 0,
      y: 0,
      ...page.viewportSize(),
    });
    await page.keyboard.press("Escape");
    await picker.waitFor({ state: "hidden" });
    // The dialog returns focus to the language trigger after the exit animation.
    await page
      .getByRole("button", { name: "Language", exact: true })
      .and(page.locator(":focus"))
      .waitFor();
    assert.equal(await loginContact.inputValue(), "test@example.test");
    await page.getByRole("button", { name: "Clear field" }).click();
    assert.equal(await loginContact.inputValue(), "");
    await page.locator("#login-contact:focus").waitFor();
    await language(page, "Language", /中文/);
    await page
      .getByRole("heading", { name: "登录 C2T", exact: true })
      .waitFor();
    await language(page, "选择语言", /ภาษาไทย/);
    await page.reload();
    await page
      .getByRole("heading", { name: "เข้าสู่ระบบ C2T", exact: true })
      .waitFor();
    assert.equal(await page.locator("html").getAttribute("lang"), "th");
    await page.getByRole("button", { name: "ขอรหัสยืนยัน" }).click();
    await page.getByText("กรุณากรอกเบอร์โทรศัพท์หรืออีเมลที่ลงทะเบียนไว้").waitFor();
    const notice = page.getByRole("button", { name: "เราใช้ข้อมูลของคุณอย่างไร" });
    async function checkNotice() {
      await notice.click();
      const sheet = page.getByRole("dialog");
      await sheet.getByText("การตั้งค่าโปรไฟล์", { exact: true }).waitFor();
      await sheet.getByRole("button", { name: "ปิด", exact: true }).click();
      await sheet.waitFor({ state: "hidden" });
      await notice.and(page.locator(":focus")).waitFor();
    }
    await checkNotice();
    await verifyViewport(page, "login-mobile");

    await page.locator("#login-contact").fill("abc");
    await page.locator("form button[type=submit]").click();
    await page.getByText(/ตรวจสอบรูปแบบอีเมล/).waitFor();
    assert.equal(new URL(page.url()).pathname, "/login");
    await requestOtp(page, "pending@demo.test");
    const cooldown = page.getByRole("button", { name: /ส่งรหัสใหม่ได้ใน/ });
    await cooldown.waitFor();
    assert.equal(await cooldown.isDisabled(), true);
    await page.reload();
    await cooldown.waitFor();
    assert.equal(await cooldown.isDisabled(), true);
    await verifyOtp(page);
    await page.waitForURL("**/status/pending");
    await page.getByRole("button", { name: "ตรวจสอบสถานะอีกครั้ง" }).click();
    await page
      .getByRole("alert")
      .getByText("สถานะยังอยู่ระหว่างการตรวจสอบ หากเร่งด่วนกรุณาติดต่อทีมงาน")
      .waitFor();

    await open(page, "/login");
    await requestOtp(page, sampleContact);
    await verifyOtp(page, "999999");
    await page.getByText("รหัสไม่ถูกต้องหรือหมดอายุ กรุณาลองใหม่").waitFor();
    await page.getByRole("button", { name: "ลองอีกครั้ง" }).click();
    await verifyOtp(page);
    await page.waitForURL("**/welcome");
    const welcome = page.getByRole("button", { name: "ตั้งค่าโปรไฟล์" });
    assert.equal(
      await welcome.evaluate((el) => getComputedStyle(el).backgroundImage),
      "none",
    );
    await page.getByRole("heading", { level: 1, name: /Alex Chen/ }).waitFor();
    assert.equal(
      await page
        .getByRole("heading", { name: "ยินดีต้อนรับ", exact: true })
        .count(),
      0,
    );
    await verifyViewport(page, "welcome-mobile");
    await page.locator('html[data-member-theme="ruby"]').waitFor();
    await page.getByRole("button", { name: "เปลี่ยนภาษาและธีม" }).click();
    await firstVisit.getByText("ภาษาไทย").click();
    assert.ok(await firstVisit.locator("input[value=ruby]").isChecked());
    await firstVisit.getByText("Modern").click();
    await firstVisit.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    await page.locator('html[data-member-theme="modern"]').waitFor();
    await welcome.click();
    await page.waitForURL("**/onboarding/basic");
    await page.getByText("1 / 4", { exact: true }).waitFor();

    await checkNotice();
    await verifyViewport(page, "basic-mobile");
    await page.getByRole("button", { name: /ข้ามอาชีพและความสนใจ/ }).click();
    await page.waitForURL("**/onboarding/review");
    await page.locator("#profile-visibility").waitFor();
    await page.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
    await page.waitForURL("**/onboarding/basic");
    await page.setViewportSize({ width: 1440, height: 960 });
    await verifyViewport(page, "basic-desktop");
    await page.setViewportSize({ width: 390, height: 844 });
    const displayName = page.locator("#basic-display-name");
    await displayName.fill("Alex B");
    const contact = {
      phone: "+86 138 0000 0000",
      email: "alex@example.test",
      lineId: "alex.example",
      wechatId: "alex_c2t",
    };
    const phone = page.locator("#contact-phone");
    await phone.fill("12");
    await page.getByRole("button", { name: /ข้ามอาชีพและความสนใจ/ }).click();
    await page.locator("#contact-phone-error").waitFor();
    assert.ok(await phone.evaluate((el) => document.activeElement === el));
    for (const [key, value] of Object.entries(contact)) {
      await page.locator("#contact-" + key).fill(value);
    }
    assert.equal(
      await page
        .locator("header")
        .getByRole("button", { name: /เลือกภาษา|ธีม|ทำต่อภายหลัง/ })
        .count(),
      0,
    );
    await page.getByText("บันทึกร่างแล้ว", { exact: true }).waitFor();
    await page.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
    await page.getByRole("button", { name: "เปลี่ยนภาษาและธีม" }).click();
    await firstVisit.getByText("简体中文").click();
    await firstVisit.getByText("Ruby").click();
    await firstVisit.getByRole("button", { name: "继续" }).click();
    await page.locator('html[lang=zh][data-member-theme="ruby"]').waitFor();
    await page.getByRole("button", { name: "更改语言和主题" }).click();
    await firstVisit.getByText("ภาษาไทย").click();
    await firstVisit.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    await welcome.click();
    assert.equal(await displayName.inputValue(), "Alex B");
    assert.equal(await phone.inputValue(), contact.phone);
    await page.locator("html[lang=th]").waitFor();
    await page
      .locator("input[type=file]")
      .setInputFiles(
        path.join(
          __dirname,
          "../apps/member/src/assets/samples/member-avatar.png",
        ),
      );
    const crop = page.getByRole("dialog", { name: "ปรับรูปโปรไฟล์" });
    await crop.getByRole("button", { name: "ขยายรูป" }).click();
    await crop.getByRole("slider").press("ArrowRight");
    assert.ok(Number(await crop.getByRole("slider").inputValue()) > 1);
    await verifyViewport(page, "crop-avatar-mobile");
    await crop.getByRole("button", { name: "ใช้รูปนี้" }).click();
    const avatar = page.locator('img[src^="data:image/jpeg"]').first();
    await avatar.waitFor();
    const confirmedPhoto = await avatar.getAttribute("src");
    await page.getByRole("button", { name: "ครอปรูป" }).click();
    await crop.getByRole("button", { name: "เริ่มใหม่" }).click();
    await page.keyboard.press("Escape");
    await crop.waitFor({ state: "hidden" });
    assert.equal(await avatar.getAttribute("src"), confirmedPhoto);
    await page.locator("details:has(#basic-birth-date) summary").click();
    // Date-only validation and server pause/resume.
    const birthDate = page.getByLabel("วันเดือนปีเกิด (ไม่จำเป็น)");
    await birthDate.fill("2099-01-01");
    await page.getByRole("button", { name: "ถัดไป", exact: true }).click();
    await page.getByText("กรอกวันเดือนปีเกิดที่ถูกต้องและไม่เกินวันนี้").waitFor();
    assert.equal(await birthDate.getAttribute("aria-invalid"), "true");
    await birthDate.fill(age);
    await page.getByLabel(/ชื่อที่ต้องการให้แสดง/).fill("Alex Chen QA");
    await next(page, "work");
    const org = page.locator("#work-org");
    await page.setViewportSize({ width: 689, height: 805 });
    await verifyViewport(page, "work-689");
    const bar = page.locator("header .c2t-entry-bar");
    await bar.locator("img").waitFor({ state: "visible" });
    const mark = await bar.locator("img").boundingBox();
    const back = await bar
      .getByRole("button", { name: "ย้อนกลับ" })
      .boundingBox();
    assert.ok(mark && back && mark.x - back.x - back.width >= 20);
    assert.ok(Math.abs(mark.x + mark.width / 2 - 689 / 2) < 2);
    await page.getByText("2 / 4", { exact: true }).waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await bar.locator("img").waitFor({ state: "hidden" });
    await org.fill("C2T Studio");
    await page.getByText("บันทึกร่างแล้ว", { exact: true }).waitFor();
    // Closing a page after autosave does not call the explicit pause endpoint.
    await page.request.delete(new URL("/api/v1/session", base).href);
    await open(page, "/login");
    await requestOtp(page, sampleContact);
    await verifyOtp(page);
    await page.waitForURL("**/onboarding/resume");
    await page.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    assert.equal(await org.inputValue(), "C2T Studio");
    await page.getByText("บันทึกร่างแล้ว", { exact: true }).waitFor();
    await open(page, "/welcome");
    const pause = page.getByRole("button", {
      name: "ออกจากระบบ",
      exact: true,
    });
    await pause.click();
    const confirmation = page.getByRole("dialog");
    await confirmation.getByText(/เข้าสู่ระบบอีกครั้ง.*อาชีพ/).waitFor();
    await confirmation
      .getByRole("button", { name: "กรอกต่อ", exact: true })
      .click();
    await confirmation.waitFor({ state: "hidden" });
    await pause.and(page.locator(":focus")).waitFor();
    await page.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    assert.equal(await org.inputValue(), "C2T Studio");
    await page.getByText("บันทึกร่างแล้ว", { exact: true }).waitFor();
    await open(page, "/welcome");
    await pause.click();
    const saveAndSignOut = confirmation.getByRole("button", {
      name: "บันทึกและออกจากระบบ",
    });
    await page.route("**/api/v1/onboarding/draft", async (route) => {
      const request = route.request();
      if (request.method() === "PUT" && request.postDataJSON().pausedAtStep) {
        return route.fulfill({
          status: 503,
          json: { title: "Save interrupted" },
        });
      }
      return route.continue();
    });
    await saveAndSignOut.click();
    await confirmation
      .getByRole("alert")
      .filter({ hasText: /บันทึกข้อมูลไม่สำเร็จ/ })
      .waitFor();
    assert.equal(
      (await page.request.get(new URL("/api/v1/session", base).href)).status(),
      200,
    );
    await page.unroute("**/api/v1/onboarding/draft");
    await page.route("**/api/v1/session", async (route) => {
      if (route.request().method() === "DELETE") {
        return route.fulfill({
          status: 503,
          json: { title: "Sign-out interrupted" },
        });
      }
      return route.continue();
    });
    await saveAndSignOut.click();
    await confirmation
      .getByRole("alert")
      .filter({ hasText: /บันทึกข้อมูลแล้ว แต่ออกจากระบบไม่สำเร็จ/ })
      .waitFor();
    await page.unroute("**/api/v1/session");
    await saveAndSignOut.click();
    await page.waitForURL("**/login");
    await page.getByText("บันทึกข้อมูลและออกจากระบบแล้ว", { exact: true }).waitFor();
    const closed = await page.request.get(
      new URL("/api/v1/session", base).href,
    );
    assert.equal(closed.status(), 401);

    await requestOtp(page, sampleContact);
    await verifyOtp(page);
    await page.waitForURL("**/onboarding/resume");
    await page
      .getByText("บันทึกข้อมูลและออกจากระบบแล้ว", { exact: true })
      .waitFor({ state: "hidden", timeout: 1800 });
    const readDraft = await page.request.get(
      new URL("/api/v1/onboarding/draft", base).href,
    );
    const draft = await readDraft.json();
    assert.equal(draft.organization, "C2T Studio");
    assert.deepEqual(draft.contactDetails, contact);
    assert.equal(draft.pausedAtStep, "work");
    assert.equal(draft.birthDate, age);
    assert.match(draft.avatarUrl, /^data:image\/jpeg;base64,/);
    assert.equal(draft.preferredLanguage, "th");
    await page.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    await page.waitForURL("**/onboarding/work");
    assert.equal(await org.inputValue(), "C2T Studio");
    await page.locator('html[data-member-theme="ruby"]').waitFor();
    assert.equal(
      await page
        .locator("header")
        .getByRole("button", { name: /เลือกภาษา|ธีม|ทำต่อภายหลัง/ })
        .count(),
      0,
    );
    await page.locator("#work-career").click();
    await page.getByRole("option", { name: "ธุรกิจ / เจ้าของกิจการ" }).click();
    await next(page, "interests");
    await page.locator("#interests-topics").waitFor();
    await page.getByRole("button", { name: "ข้ามส่วนนี้" }).click();
    await page.waitForURL("**/onboarding/review");
    await page.getByText("4 / 4", { exact: true }).waitFor();
    await page.getByRole("button", { name: "ย้อนกลับ", exact: true }).click();
    await page.waitForURL("**/onboarding/interests");
    await page.getByRole("button", { name: "ข้ามส่วนนี้" }).click();
    await page.waitForURL("**/onboarding/review");
    await page.getByText(contact.email, { exact: true }).waitFor();
    await page.getByRole("button", { name: "แก้ไขช่องทางติดต่อ" }).click();
    await page.locator("#contact-email").fill("not-an-email");
    await page.locator('button[form="onboarding-basic-form"]').click();
    await page.locator("#contact-email-error").waitFor();
    contact.email = "edited@example.test";
    await page.locator("#contact-email").fill(contact.email);
    await page.locator('button[form="onboarding-basic-form"]').click();
    await page.waitForURL("**/onboarding/review");
    await page.getByText(contact.email, { exact: true }).waitFor();
    const audience = page.locator("#profile-visibility");
    assert.match(await audience.innerText(), /ทุกคน/);
    await audience.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /เฉพาะฉัน/ })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    assert.match(await audience.innerText(), /เฉพาะฉัน/);
    await audience.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /ทุกคน/ })
      .click();
    await page.getByRole("dialog").waitFor({ state: "hidden" });
    await verifyViewport(page, "review-mobile");
    await page.getByRole("button", { name: /บันทึกและเข้าสู่/ }).click();
    await page.waitForURL("**/onboarding/save-error");
    await page.getByRole("button", { name: "ลองใหม่", exact: true }).click();
    await page.waitForURL("**/onboarding/done");

    await page.locator('img[src^="data:image/jpeg"]').first().waitFor();
    const profile = await page.request.get(
      new URL("/api/v1/community/profile", base).href,
    );
    const initial = await profile.json();
    assert.deepEqual(initial.contactDetails, contact);
    for (const field of [
      "visibility",
      "bioAudience",
      "locationAudience",
      "socialAudience",
    ]) {
      assert.equal(initial[field], "members_only", field);
    }
    await verifyViewport(page, "done-mobile");
    const homeSessions = page.waitForResponse(
      (response) =>
        response.url().endsWith("/api/v1/programme/sessions") && response.ok(),
    );
    await page.getByRole("button", { name: "เข้าสู่หน้าหลัก" }).click();
    await page.waitForURL("**/home");
    await homeSessions;
    await page
      .getByRole("heading", {
        level: 1,
        name: "Sino–Thai Executive Roundtable",
      })
      .waitFor();
    assert.equal(await page.getByText(age, { exact: true }).count(), 0);
    assert.equal(await page.getByRole("button", { name: "ดูทุกหน้า" }).count(), 0);
    await verifyViewport(page, "home-mobile");

    // Programme uses URL navigation, real fixture bytes, and survives refresh.
    await page.getByRole("link", { name: "ดูตารางเรียน" }).click();
    await page.waitForURL("**/programme");
    await page
      .getByRole("link", { name: /Sino–Thai Executive Roundtable/ })
      .click();
    await page.waitForURL("**/programme/sessions/programme-roundtable");
    await page.reload();
    await page
      .getByRole("heading", {
        name: "Sino–Thai Executive Roundtable",
        exact: true,
      })
      .waitFor();
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: /ดาวน์โหลด.*กำหนดการเสวนา/ }).click();
    assert.equal((await download).suggestedFilename(), "roundtable-agenda.txt");
    await navigation()
      .getByRole("link", { name: "หน้าหลัก", exact: true })
      .click();
    await page.locator('main a[href="/programme/documents"]').click();
    await page.waitForURL("**/programme/documents");
    await page.getByText("กำหนดการเสวนา", { exact: true }).waitFor();
    await navigation()
      .getByRole("link", { name: "หน้าหลัก", exact: true })
      .click();

    // Chat deep link, draft isolation, CJK composition, retry with the same client ID.
    await page.getByRole("link", { name: /ทีมดูแลสมาชิก \(RM\)/ }).click();
    await page.waitForURL("**/chats/rm-concierge");
    const composer = page.getByRole("textbox", { name: "พิมพ์ข้อความ..." });
    await composer.fill("สอบถามเรื่องเอกสารครับ");
    await composer.dispatchEvent("compositionstart");
    await composer.press("Enter");
    assert.match(await composer.inputValue(), /สอบถามเรื่องเอกสารครับ/);
    await composer.dispatchEvent("compositionend");
    assert.equal(
      await navigation().count(),
      0,
      "mobile chat has an immersive layout",
    );
    await page.locator('main a[href="/home"]').click();
    await page.waitForURL("**/home");
    await navigation().locator('a[href="/chats"]').click();
    await page.getByRole("link", { name: /Group A/ }).click();
    assert.equal(await composer.inputValue(), "");
    await page.getByRole("link", { name: "กลับไปรายการแชต" }).click();
    await page.locator('a[href="/chats/rm-concierge"]').first().click();
    assert.match(await composer.inputValue(), /สอบถามเรื่องเอกสารครับ/);
    await composer.fill("สอบถามเรื่องเอกสารครับ");

    const sentIds = [];
    const sendPath = "**/api/v1/chat/threads/rm-concierge/messages";
    await page.route(sendPath, async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      sentIds.push(route.request().postDataJSON().clientMessageId);
      if (sentIds.length !== 1) return route.continue();
      await route.fetch();
      return route.fulfill({
        status: 503,
        contentType: "application/problem+json",
        body: JSON.stringify({
          title: "Test network interruption",
          status: 503,
        }),
      });
    });
    await page.getByRole("button", { name: "ส่งข้อความ", exact: true }).click();
    await page.getByRole("button", { name: "ลองส่งอีกครั้ง" }).click();
    await page
      .getByRole("button", { name: "ลองส่งอีกครั้ง" })
      .waitFor({ state: "hidden" });
    assert.equal(sentIds.length, 2);
    assert.equal(sentIds[0], sentIds[1]);
    await page.unroute(sendPath);
    await page.reload();
    await page
      .getByRole("log")
      .getByText("สอบถามเรื่องเอกสารครับ", { exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("log")
        .getByText("สอบถามเรื่องเอกสารครับ", { exact: true })
        .count(),
      1,
    );
    await verifyViewport(page, "chat-mobile");

    // Keep message history and route across language changes and check desktop/tablet.
    await page.setViewportSize({ width: 1440, height: 940 });
    await language(page, "เลือกภาษา", /English/);
    await page.getByRole("textbox", { name: "Write a message..." }).waitFor();
    assert.equal(new URL(page.url()).pathname, "/chats/rm-concierge");
    await page
      .getByRole("log")
      .getByText("สอบถามเรื่องเอกสารครับ", { exact: true })
      .waitFor();
    await verifyViewport(page, "chat-desktop");
    await page.locator('a[href="/chats/programme-announcements"]').click();
    await page.getByText("This conversation is read-only.").waitFor();
    assert.equal(
      await page.getByRole("textbox", { name: "Write a message..." }).count(),
      0,
    );

    await navigationForEnglish(page)
      .getByRole("link", { name: "Home", exact: true })
      .click();
    await page
      .getByRole("heading", {
        level: 1,
        name: "Sino–Thai Executive Roundtable",
      })
      .waitFor();
    await verifyViewport(page, "home-desktop");
    await page.setViewportSize({ width: 768, height: 1024 });
    await verifyViewport(page, "home-tablet");
    await page.setViewportSize({ width: 320, height: 640 });
    await verifyViewport(page, "home-narrow");

    const signOut = page.getByRole("button", { name: "Sign out", exact: true });
    assert.equal(await signOut.count(), 0);
    await navigationForEnglish(page)
      .getByRole("link", { name: "Me", exact: true })
      .click();
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await signOut.waitFor();
    const room = page.getByRole("switch", { name: "Group A" });
    await room.click();
    await page.locator("[role=switch][aria-checked=false]").first().waitFor();
    await page.reload();
    await room.waitFor();
    assert.equal(await room.getAttribute("aria-checked"), "false");
    await verifyViewport(page, "settings-narrow");
    await page
      .getByRole("link", { name: "Delete or restrict use of my data" })
      .click();
    await page.locator("#support-subject").waitFor();
    assert.equal(
      await page.locator("#support-subject").inputValue(),
      "Delete or restrict use of my data",
    );
    await page.goBack();
    await page.getByRole("link", { name: "Profile visibility" }).click();
    await page.locator("#profile-visibility-title:focus").waitFor();
    await page.goBack();
    await signOut.click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out" })
      .click();
    await page.waitForURL("**/login");
    await open(page, "/chats/rm-concierge");
    await page.waitForURL("**/login");
    assert.deepEqual(errors, []);
    console.log("Portal browser checks passed at 320, 390, 768 and 1440px.");
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

function navigationForEnglish(page) {
  return page.getByRole("navigation", { name: "Member navigation" });
}
