const { chromium } = require("playwright");
const assert = require("node:assert/strict");

(async () => {
  const base = process.env.C2T_TEST_URL || "http://127.0.0.1:8891";
  const browser = await chromium.launch({
    executablePath:
      process.env.CHROME_PATH ||
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    headless: true,
    args: [
      "--disable-gpu",
      "--disk-cache-size=1048576",
      "--disable-gpu-shader-disk-cache",
    ],
  });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.route("**/api/v1/admin/auth/otp/request", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          contact: "someone@c2t.test",
          contactMasked: "s•••@c2t.test",
          resendCooldownSeconds: 30,
        }),
      }),
    );
    await page.goto(base + "/admin");
    await page.getByLabel("อีเมลเจ้าหน้าที่").fill("someone@c2t.test");
    await page.getByRole("button", { name: "ขอรหัสยืนยัน" }).click();
    await page.getByLabel("รหัสยืนยัน 6 หลัก").waitFor();
    assert.equal(
      await page.getByRole("button", { name: "กรอกรหัสทดสอบ" }).count(),
      0,
    );
    assert.match(await page.locator("body").innerText(), /หากอีเมลนี้ใช้งานได้/);
    await page.getByRole("button", { name: "เปลี่ยนอีเมลหรือขอรหัสใหม่" }).click();
    assert.equal(await page.getByLabel("อีเมลเจ้าหน้าที่").isEditable(), true);
    await context.close();
    const member = await browser.newContext();
    const mp = await member.newPage();
    await mp.route("**/api/v1/auth/otp/request", (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          contact: "member@c2t.test",
          contactMasked: "m•••@c2t.test",
          resendCooldownSeconds: 30,
        }),
      }),
    );
    await mp.goto(base + "/login");
    await mp.getByText("ภาษาไทย").click();
    await mp.getByRole("button", { name: "ดำเนินการต่อ" }).click();
    const input = mp.locator("input").first();
    await input.fill("member@c2t.test");
    await mp.locator("form button[type=submit]").first().click();
    await mp.waitForURL("**/verify");
    await mp.locator("#otp-retry-input").waitFor();
    await member.close();
    console.log(
      "Provider response without localCode reaches OTP entry for staff and member; staff change contact works.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
