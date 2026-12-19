const assert = require("node:assert/strict");

// Keep the language choice isolated from the English account and staff tests.
module.exports = async function checkMobile(page, screenshot) {
  await page.addInitScript(() => {
    localStorage.setItem("cuw.lang", "zh");
    localStorage.setItem("c2t.languageConfirmed", "zh");
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const main = page.locator("main");
  const views = [
    ["/home", ".home-quick a[href='/group']", "home"],
    ["/programme", "a[href^='/programme/sessions/']", "agenda"],
    ["/feed", "article", "feed"],
    ["/members", "input[type='search']", "members"],
    ["/group", "#group-rankings", "team"],
    ["/chats", "a[href='/chats/rm-concierge']", "inbox"],
    ["/account", "a[href='/account/card']", "account"],
  ];
  for (const [route, selector, name] of views) {
    await page.goto(route);
    await page.locator("html:lang(zh)").waitFor();
    await main.locator(selector).first().waitFor();
    await screenshot(page, name + "-zh");
    const tabs = page.locator(".member-dock a");
    assert.equal(await tabs.count(), 5, name);
    for (const tab of await tabs.all()) {
      const box = await tab.boundingBox();
      assert.ok(box && box.width >= 44 && box.height >= 44, name + " tab");
    }
    if (route === "/home") {
      const rm = main.locator("a[href='/chats/rm-concierge']");
      const box = await rm.boundingBox();
      const dock = await tabs.first().boundingBox();
      assert.ok(
        box && box.y + box.height < dock.y,
        "RM is visible before scrolling",
      );
      await main.locator("a[href='/support']").click();
      await page.waitForURL("**/support");
      await main.locator("a[href='/home']").first().click();
      await page.waitForURL("**/home");
    }
  }
  assert.deepEqual(errors, []);
  console.log(
    "Simplified Chinese mobile navigation and return paths passed at 360px.",
  );
};
