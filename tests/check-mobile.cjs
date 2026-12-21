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
      const priorSize = page.viewportSize();
      await page.setViewportSize({ width: 320, height: 568 });
      const create = main.getByRole("button", { name: /新请求/ });
      await create.waitFor();
      await main.getByText("暂无请求。").waitFor();
      const history = await main.locator("#support-history").boundingBox();
      assert.ok(
        history.y + history.height <= (await tabs.first().boundingBox()).y,
      );
      await create.click();
      const sheet = page.getByRole("dialog");
      const submit = sheet.getByRole("button", { name: "提交请求" });
      await submit.waitFor();
      await page.waitForFunction(() => {
        const button = document.querySelector(
          '[role="dialog"] button[type="submit"]',
        );
        return button && button.getBoundingClientRect().bottom <= innerHeight;
      });
      assert.ok(await submit.isDisabled());
      await screenshot(page, "help-form-zh-small");
      await sheet.getByRole("button", { name: "关闭" }).click();
      await sheet.waitFor({ state: "hidden" });
      await page.setViewportSize(priorSize);
      await main.locator("a[href='/home']").first().click();
      await page.waitForURL("**/home");
    }
  }
  // Enter confirms a Chinese IME candidate before it can mean Send.
  await page.goto("/chats/rm-concierge");
  const input = main.locator("form textarea");
  const message = "请问上课地点在哪里？";
  const sent = main.getByRole("log").getByText(message, { exact: true });
  await input.fill(message);
  await input.dispatchEvent("compositionstart");
  await input.dispatchEvent("keydown", {
    key: "Enter",
    isComposing: true,
    keyCode: 229,
  });
  await input.dispatchEvent("compositionend", { data: message });
  assert.equal(await input.inputValue(), message);
  assert.equal(await sent.count(), 0);
  const delivery = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.url().endsWith("/chat/threads/rm-concierge/messages"),
  );
  await input.press("Enter");
  assert.ok((await delivery).ok());
  await sent.first().waitFor();
  await page.reload();
  await sent.first().waitFor();
  assert.equal(await sent.count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Simplified Chinese mobile navigation, return paths and simulated IME input passed at 360px.",
  );
};
