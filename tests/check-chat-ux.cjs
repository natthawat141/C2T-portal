const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

module.exports = async function checkChatUX(browser, member, screenshot) {
  const { page, context } = await member(browser, "ChatUX", {
    width: 390,
    hasTouch: true,
  });
  try {
    const room = page.locator(".chat-room");
    const log = room.getByRole("log");
    const button = (name) => room.getByRole("button", { name, exact: true });
    const input = room.getByRole("searchbox", { name: "Search messages" });
    const menu = page.getByRole("menu");
    await page.goto("/chats/cohort-01");
    const bubble = log.locator(".message-bubble").first();
    await bubble.waitFor();
    const actions = button("Message actions").first();
    const opacity = () =>
      actions.evaluate((el) => getComputedStyle(el).opacity);
    assert.equal(await opacity(), "0");
    await screenshot(page, "room-touch");

    // A real touchend also generates mouse events. Releasing a hold must keep the menu open.
    const client = await context.newCDPSession(page);
    const rect = await bubble.boundingBox();
    const point = { x: rect.x + 30, y: rect.y + 15 };
    const touch = (type, pt) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: pt ? [pt] : [],
      });
    await touch("touchStart", point);
    await menu.waitFor();
    await touch("touchEnd");
    await menu.getByRole("menuitem", { name: "React ❤️" }).tap();
    await menu.waitFor({ state: "hidden" });
    await log.getByRole("button", { name: /❤️/ }).first().waitFor();
    assert.equal(await opacity(), "0");
    await touch("touchStart", point);
    await touch("touchMove", { ...point, y: point.y + 40 });
    await touch("touchEnd");
    assert.equal(await menu.count(), 0);
    await bubble.tap();
    await menu.waitFor();
    await page.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });

    // Search loads at least one earlier page. Keep the reader anchored to the same message.
    // Start this search exercise with no unread boundary so the first page stays paginated.
    const read = await context.request.put(
      "/api/v1/chat/threads/rm-concierge/read",
    );
    assert.ok(read.ok());
    for (let i = 0; i < 32; i++) {
      const response = await context.request.post(
        "/api/v1/chat/threads/rm-concierge/messages",
        {
          data: {
            clientMessageId: randomUUID(),
            text: "Update " + i + (i % 10 === 0 ? " [Agenda]" : ""),
          },
        },
      );
      assert.ok(response.ok());
    }
    await page.goto("/chats/rm-concierge");
    const draft = room.locator("textarea");
    await draft.fill("ร่างข้อความ 草稿");
    const anchor = log.getByText("Update 16", { exact: true });
    await anchor.waitFor();
    await log.evaluate((el) => (el.scrollTop = 135));
    await screenshot(page, "room-before-search");
    const before = await anchor.boundingBox();
    await button("Search in chat").tap();
    assert.ok(await input.evaluate((el) => document.activeElement === el));
    assert.ok(await room.locator("header").isHidden());
    assert.ok(await draft.isHidden());
    await page.route(
      "**/chat/threads/rm-concierge/messages?cursor=*",
      (route) =>
        route.fulfill({
          status: 503,
          json: { title: "Temporary error" },
        }),
      { times: 1 },
    );
    await input.fill("[agenda]");
    const results = room.locator(".chat-search-results");
    await results.getByText("Earlier messages could not load.").waitFor();
    assert.equal(
      await room.getByText("Earlier messages could not load.").count(),
      1,
    );
    await results.getByRole("button", { name: "Try again" }).tap();
    await results.getByText("4 / 4").waitFor();
    assert.equal(await log.locator("mark").count(), 4);
    assert.ok(await anchor.isVisible());
    await input.press("Enter");
    await results.getByText("3 / 4").waitFor();
    await button("Previous match").tap();
    await results.getByText("2 / 4").waitFor();
    await screenshot(page, "room-search");
    await button("Next match").focus();
    await page.keyboard.press("Escape");
    await draft.waitFor();
    assert.equal(await draft.inputValue(), "ร่างข้อความ 草稿");
    assert.ok(
      Math.abs(before.y - (await anchor.boundingBox()).y) < 2,
      "reading position restored",
    );
    assert.ok(
      await button("Search in chat").evaluate(
        (el) => document.activeElement === el,
      ),
    );

    await button("Search in chat").tap();
    await input.fill("Not in the thread");
    await results.getByText("No messages found.").waitFor();
    await input.dispatchEvent("keydown", { key: "Escape", isComposing: true });
    assert.ok(await input.isVisible());
    await button("Clear search").tap();
    assert.equal(await input.inputValue(), "");
    await button("Cancel").tap();
    assert.equal(await draft.inputValue(), "ร่างข้อความ 草稿");
  } finally {
    await context.close();
  }
};
