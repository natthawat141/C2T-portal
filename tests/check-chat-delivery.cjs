const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

const rm = "/chats/rm-concierge";
const threads = "/api/v1/chat/threads";
async function until(test) {
  for (let i = 0; i < 60; i++) {
    if (await test()) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.fail("The expected delivery state did not arrive.");
}

module.exports = async function checkDelivery(
  browser,
  member,
  care,
  screenshot,
) {
  const { page, context, id } = await member(browser, "Delivery", {
    width: 390,
    hasTouch: true,
  });
  const room = page.locator(".chat-room");
  const log = room.getByRole("log");
  const unread = async () =>
    (await (await context.request.get(threads)).json()).find(
      (t) => t.id === "rm-concierge",
    ).unread;
  const emit = async (text) => {
    const sent = await care.context.request.post(
      threads + "/care-" + id + "/messages",
      {
        data: { clientMessageId: randomUUID(), text },
      },
    );
    assert.ok(sent.ok(), "Care reply");
  };
  try {
    await page.goto("/chats");
    const link = page.locator('a[href="/chats/rm-concierge"]').first();
    await link.waitFor();
    assert.equal(await unread(), 2);
    await page.setViewportSize({ width: 1280, height: 810 });
    await page.getByText("Choose a conversation").waitFor();
    await screenshot(page, "inbox-wide");
    assert.equal(await room.count(), 0);
    assert.equal(
      await unread(),
      2,
      "Opening or resizing the inbox never reads a message",
    );
    await page.setViewportSize({ width: 390, height: 844 });
    await link.tap();
    await page.waitForURL("**" + rm);
    await until(async () => (await unread()) === 0);
    const gap = "**/api/v1/chat/threads**";
    await page.route(gap, (route) => route.abort("internetdisconnected"));
    for (let i = 1; i <= 21; i++)
      await emit("Notice " + String(i).padStart(2, "0"));
    assert.equal(await unread(), 21);
    await page.unroute(gap);
    await page.evaluate(() => window.dispatchEvent(new Event("online")));
    await log.getByText("Notice 21", { exact: true }).waitFor();
    assert.equal(await log.getByText(/^Notice \d\d$/).count(), 21);
    await room.locator("[data-unread-start]").waitFor();
    const jump = room.getByRole("button", { name: /Jump to latest message/ });
    await jump.waitFor();
    await screenshot(page, "room-reconnected");
    assert.equal(await unread(), 21);
    await room.getByRole("button", { name: "Search in chat" }).tap();
    await room.getByRole("searchbox").fill("Notice 01");
    await log.locator("mark").filter({ hasText: "Notice 01" }).waitFor();
    await page.keyboard.press("Escape");
    await room.locator("textarea").waitFor();
    await log.evaluate((el) => (el.scrollTop = 60));
    const visible = log.getByText("Notice 02", { exact: true });
    const top = (await visible.boundingBox()).y;
    await emit("The venue has changed");
    await log.getByText("The venue has changed").waitFor();
    await jump.getByText("22").waitFor();
    assert.ok(
      Math.abs((await visible.boundingBox()).y - top) < 2,
      "New messages keep the reader's place",
    );
    assert.equal(await unread(), 22);
    await screenshot(page, "room-reading");
    await jump.tap();
    await until(async () => (await unread()) === 0);
    await screenshot(page, "room-caught-up");
  } finally {
    await context.close();
  }
};
