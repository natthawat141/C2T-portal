const assert = require("node:assert/strict");

module.exports = async function checkAppearance(browser, member, screenshot) {
  const { page, context, id } = await member(browser, "Theme", { width: 390 });
  const other = await member(browser, "DifferentTheme", { width: 320 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const active = (tab, theme) =>
    tab.locator(`html[data-appearance="${theme}"]`).waitFor();
  const choice = (name) => page.getByRole("radio", { name, exact: true });
  const themeKey = "c2t.appearance." + id;
  const cookiesA = await context.cookies();
  const cookiesB = await other.context.cookies();
  try {
    await page.goto("/account");
    await page.getByRole("link", { name: "Settings", exact: true }).click();
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await screenshot(page, "appearance-modern");
    const chat = await context.newPage();
    chat.setDefaultTimeout(10000);
    await chat.goto("/chats/rm-concierge");
    const draft = chat.locator("main textarea").first();
    await draft.fill("Unsent message");
    await page
      .locator("label")
      .filter({ has: choice("Classic") })
      .click();
    await active(page, "classic");
    await active(chat, "classic");
    assert.equal(await draft.inputValue(), "Unsent message");
    await chat.close();
    await screenshot(page, "appearance-classic");
    await page.reload();
    await choice("Classic").waitFor({ state: "attached" });
    assert.ok(await choice("Classic").isChecked());
    await page.goto("/home");
    const art = page.locator(".home-hero .home-art");
    await art.waitFor();
    await art.evaluate((img) => img.decode());
    const picture = await art.boundingBox();
    const heading = await page.locator(".home-hero h1").boundingBox();
    assert.ok(
      heading.y >= picture.y + picture.height,
      "Classic text is below the picture",
    );
    await screenshot(page, "home-classic");
    // Reuse the same browser storage across two authenticated mock accounts.
    await context.clearCookies();
    await context.addCookies(cookiesB);
    await page.goto("/account/settings");
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await context.clearCookies();
    await context.addCookies(cookiesA);
    await page.reload();
    await active(page, "classic");
    await choice("Classic").focus();
    await page.keyboard.press("ArrowLeft");
    await active(page, "modern");
    assert.ok(await choice("Modern").isChecked());
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), themeKey),
      "modern",
    );
    await page.evaluate((k) => localStorage.setItem(k, "__proto__"), themeKey);
    await page.addInitScript((k) => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key, value) {
        if (key === k)
          throw new DOMException("Storage blocked", "SecurityError");
        return original.call(this, key, value);
      };
    }, themeKey);
    await page.reload();
    await choice("Modern").waitFor({ state: "attached" });
    assert.ok(await choice("Modern").isChecked());
    await page
      .locator("label")
      .filter({ has: choice("Classic") })
      .click();
    await active(page, "classic");
    await page.getByText(/Your browser blocked saving it/).waitFor();
    await page.getByRole("link", { name: "Home", exact: true }).click();
    await page.waitForURL("**/home");
    await page.goBack();
    await page.getByText(/Your browser blocked saving it/).waitFor();
    assert.ok(await choice("Classic").isChecked());
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await page.waitForURL("**/login");
    await active(page, "modern");
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
    await other.context.close();
  }
};
