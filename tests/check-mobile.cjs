const assert = require("node:assert/strict");
const path = require("node:path");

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
  await page.goto("/chats/rm-concierge");
  const input = main.locator("form textarea");
  const message = "请问上课地点在哪里？";
  const sent = main.getByRole("log").getByText(message, { exact: true });
  await input.fill(message);
  await checkComposerSheets(page, screenshot);
  assert.equal(await input.inputValue(), message);
  assert.equal(await sent.count(), 0);

  // Enter confirms a Chinese IME candidate before it can mean Send.
  await input.focus();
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

async function checkComposerSheets(page, screenshot) {
  const priorSize = page.viewportSize();
  const attach = page.getByRole("button", { name: "添加照片或文件" });
  const stickers = page.getByRole("button", { name: "选择贴纸" });
  const panel = page.getByRole("dialog");
  async function openSheet(trigger, width, height) {
    await page.setViewportSize({ width, height });
    await trigger.click();
    await panel.waitFor();
    await page.waitForFunction(() => {
      const sheet = document.querySelector('[role="dialog"]');
      return (
        sheet &&
        Math.abs(sheet.getBoundingClientRect().bottom - innerHeight) < 1
      );
    });
    const rect = await panel.boundingBox();
    assert.equal(rect.x, 0);
    assert.equal(rect.width, width);
  }
  await openSheet(attach, 508, 805);
  await panel.getByRole("button", { name: /照片/ }).waitFor();
  await screenshot(page, "chat-attachments-zh");
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("aria-label") === "添加照片或文件",
  );

  await openSheet(attach, 320, 568);
  const [picker] = await Promise.all([
    page.waitForEvent("filechooser"),
    panel.getByRole("button", { name: /文件/ }).click(),
  ]);
  assert.match(
    await picker.element().getAttribute("accept"),
    /application\/pdf/,
  );
  await picker.setFiles({
    name: "empty.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(0),
  });
  await panel.waitFor({ state: "hidden" });
  const composer = page.locator(".chat-composer");
  await composer.getByText("文件为空").waitFor();
  await composer.getByRole("button", { name: "重新选择" }).click();
  const [replacement] = await Promise.all([
    page.waitForEvent("filechooser"),
    panel.getByRole("button", { name: /文件/ }).click(),
  ]);
  await replacement.setFiles({
    name: "agenda.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Agenda"),
  });
  await panel.waitFor({ state: "hidden" });
  await composer.getByText("agenda.txt").waitFor();
  await composer.getByRole("button", { name: "移除附件" }).click();

  const file = composer.locator('input[type="file"]');
  const sample = path.join(
    __dirname,
    "../apps/member/src/assets/samples/member-avatar.png",
  );
  const uploads = [];
  page.on("request", (request) => {
    if (request.method() === "POST" && request.url().includes("/attachments"))
      uploads.push(request.url());
  });
  await file.setInputFiles(sample);
  await panel.getByRole("button", { name: "16:9" }).click();
  await page.keyboard.press("Escape");
  await panel.waitFor({ state: "hidden" });
  assert.equal(uploads.length, 0);
  await file.setInputFiles(sample);
  await panel.getByRole("button", { name: "16:9" }).click();
  await screenshot(page, "chat-crop-zh");
  await panel.getByRole("button", { name: "使用图片" }).click();
  const preview = composer.getByRole("img", { name: "member-avatar.png" });
  await preview.waitFor();
  assert.equal(uploads.length, 1);
  assert.ok(
    Math.abs(
      (await preview.evaluate((img) => img.naturalWidth / img.naturalHeight)) -
        16 / 9,
    ) < 0.01,
  );
  await composer.getByRole("button", { name: "裁剪图片" }).click();
  await panel.getByRole("button", { name: "重置" }).click();
  await panel.getByRole("button", { name: "使用图片" }).click();
  await page.waitForFunction(() => {
    const img = document.querySelector(".chat-composer img");
    return !!img?.naturalWidth && img.naturalWidth === img.naturalHeight;
  });
  assert.equal(uploads.length, 2);
  await composer.getByRole("button", { name: "移除附件" }).click();
  await openSheet(stickers, priorSize.width, priorSize.height);
  await panel.getByRole("button", { name: "Thanks", exact: true }).click();
  await panel.waitFor({ state: "hidden" });
  await composer.getByRole("button", { name: "移除贴纸" }).click();
}
