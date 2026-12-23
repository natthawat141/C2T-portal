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
    const uploads = [];
    const failed = "พรุ่งนี้เจอกันที่ชั้นไหนครับ";
    const field = room.locator("textarea");
    await page.route("**/chat/threads/rm-concierge/messages", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      uploads.push(route.request().postDataJSON().clientMessageId);
      if (uploads.length === 1)
        return route.fulfill({ status: 503, json: { title: "Offline" } });
      return route.continue();
    });
    const retry = room.getByRole("button", { name: "Retry send" });
    await field.fill(failed);
    await room.getByRole("button", { name: "Send message", exact: true }).tap();
    await retry.waitFor();
    await screenshot(page, "room-unsent");
    await field.fill("My next draft");
    await page.goto("/chats");
    await link.getByText(/Not sent/).waitFor();
    await screenshot(page, "inbox-unsent");
    await page.reload();
    await link.getByText(/Not sent/).waitFor();
    await link.tap();
    await retry.waitFor();
    assert.equal(await field.inputValue(), "My next draft");
    assert.equal(
      await room.getByRole("button", { name: "Edit draft" }).count(),
      0,
    );
    assert.equal(uploads.length, 1);
    await retry.tap();
    await retry.waitFor({ state: "hidden" });
    assert.equal(uploads.length, 2);
    assert.equal(uploads[1], uploads[0]);
    await page.reload();
    await log.getByText(failed, { exact: true }).waitFor();
    assert.equal(await log.getByText(failed, { exact: true }).count(), 1);
    assert.equal(await field.inputValue(), "My next draft");
    await page.goto("/chats/cohort-01");
    await field.waitFor();
    assert.equal(await field.inputValue(), "");
    await page.goto("/account/settings");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await page.waitForURL("**/login");
    assert.equal(
      await page.evaluate(() =>
        Object.keys(sessionStorage).some(
          (key) =>
            key.startsWith("c2t.chat.unsent.") ||
            key.startsWith("c2t.support.pending."),
        ),
      ),
      false,
    );
  } finally {
    await context.close();
  }
};
