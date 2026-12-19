const assert = require("node:assert/strict");

module.exports = async function checkSession(browser, member, screenshot) {
  const { page, context } = await member(browser, "Timeout", { width: 390 });
  const other = await member(browser, "Different", { width: 390 });
  try {
    const contact = async (client) =>
      (await (await client.request.get("/api/v1/session")).json()).contact;
    const original = await contact(context);
    const different = await contact(other.context);
    assert.notEqual(original, different);
    await page.addInitScript(() => {
      localStorage.setItem("cuw.lang", "en");
      localStorage.setItem("c2t.languageConfirmed", "en");
    });

    async function signInAfterExpiry(account) {
      // Simulate the first failed member request after a valid session check.
      await page.route(
        "**/api/v1/programme/sessions",
        async (route) => {
          await context.request.delete("/api/v1/session");
          await route.fulfill({ status: 401, json: {} });
        },
        { times: 1 },
      );
      await page.goto("/programme?period=past");
      const title = page.getByRole("heading", {
        name: "Your session has expired",
      });
      await title.waitFor();
      assert.ok(await title.evaluate((el) => el === document.activeElement));
      assert.equal(await page.locator("#portal-content").count(), 0);
      await screenshot(page, "session-expired");
      await page.getByRole("button", { name: "Sign in again" }).click();
      await page.locator("#login-contact").fill(account);
      await page.locator("form button[type=submit]").click();
      await page.locator("input[data-input-otp]").fill("123456");
      await page.locator("form button[type=submit]").click();
    }

    await signInAfterExpiry(original);
    await page.waitForURL("**/programme?period=past");
    await page.locator('main a[href*="founding-briefing"]').first().waitFor();
    await signInAfterExpiry(different);
    await page.waitForURL("**/onboarding/returning");
    assert.equal(await contact(context), different);
  } finally {
    await context.close();
    await other.context.close();
  }
};
