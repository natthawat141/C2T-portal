const assert = require("node:assert/strict");

module.exports = async function checkStages({ page, context }, screenshot) {
  const main = page.locator("main");
  const link = (href) => main.locator('a[href="' + href + '"]');
  const dock = page.getByRole("navigation", { name: "Member navigation" });
  const team = await (
    await context.request.get("/api/v1/community/group")
  ).json();
  const rooms = await context.request.get("/api/v1/chat/threads");
  assert.ok(rooms.ok());
  const inbox = await rooms.json();
  const privateChat = {
    ...inbox.find((room) => room.kind === "subgroup"),
    id: "private-discussion",
    participants: [{ id: "member", displayName: "Guest" }],
    title: "Private discussion",
    unread: 1,
  };
  let assignment = null;
  let survey = false;
  await page.route("**/api/v1/community/group", (r) =>
    r.fulfill({ json: assignment }),
  );
  await page.route("**/api/v1/chat/threads", (r) =>
    r.fulfill({ json: [...inbox, privateChat] }),
  );
  await page.route("**/api/v1/programme/sessions", async (r) => {
    const rows = await (await r.fetch()).json();
    if (!survey) for (const row of rows) delete row.reflectionStatus;
    await r.fulfill({ json: rows });
  });
  await page.goto("/home");
  const ready = () =>
    link("/programme/sessions/programme-roundtable").waitFor();
  await ready();
  const destinations = () =>
    dock
      .locator("a")
      .evaluateAll((items) => items.map((item) => item.getAttribute("href")));
  const nav = ["/home", "/programme", "/feed", "/chats", "/account"];
  assert.deepEqual(await destinations(), nav);
  assert.equal(await link("/group").count(), 0);
  assert.equal(await main.locator("#home-feedback").count(), 0);
  assert.equal(await main.locator('a[href*="reflection"]').count(), 0);
  const shortcuts = () =>
    main
      .locator(".home-quick a")
      .evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  assert.deepEqual(await shortcuts(), ["/programme", "/events", "/members"]);
  const card = main.locator(".home-hero");
  const bounds = await card.boundingBox();
  assert.ok(bounds.x >= 16, "appointment card has side margins");
  assert.ok(
    Math.abs(bounds.width + 2 * bounds.x - page.viewportSize().width) < 1,
  );
  assert.equal(await card.locator(".home-art").count(), 0);
  assert.ok(await card.locator(".agenda-date").isVisible());
  assert.ok((await card.getByRole("link").first().boundingBox()).height >= 44);
  await link("/chats/rm-concierge").locator("img").waitFor();
  await screenshot(page, "home-unassigned");
  const initialSize = page.viewportSize();
  await page.setViewportSize({ width: 1440, height: 815 });
  await main.locator('.home-shortcuts a[href="/members"]').waitFor();
  const care = await main.locator(".home-care").boundingBox();
  const services = await main.locator(".home-shortcuts").boundingBox();
  const schedule = await main.locator(".home-schedule").boundingBox();
  assert.ok(
    care.height < schedule.height / 2,
    "RM stays compact before assignment",
  );
  assert.ok(services.y >= care.y + care.height);
  assert.ok(services.x + services.width <= schedule.x);
  await screenshot(page, "home-unassigned-desktop");
  await page.setViewportSize(initialSize);
  await main.locator(".home-quick").waitFor();
  for (const href of [
    "/account/card",
    "/programme/documents",
    "/chats/rm-concierge",
  ]) {
    await link(href).click();
    await link("/home").first().click();
    await ready();
  }
  await link("/members").click();
  const search = main.locator('input[type="search"]');
  await search.fill("Wang Li");
  assert.equal(await link("/group").count(), 0);
  await link("/members/wang-li").click();
  await link("/members").first().click();
  await search.waitFor();
  assert.equal(await search.inputValue(), "Wang Li");
  await page.goto("/chats");
  await link("/chats/private-discussion").waitFor();
  assert.equal(await link("/chats/" + team.chatThreadId).count(), 0);
  await page.goto("/account/settings");
  await main.getByRole("switch", { name: "Private discussion" }).waitFor();
  assert.equal(await main.getByRole("switch", { name: team.title }).count(), 0);
  await page.goto("/events?create=group");
  await link("/events").waitFor();
  assert.equal(await main.locator('form [name="title"]').count(), 0);
  await page.goto("/programme/reflection?session=founding-briefing");
  await main.getByText("This reflection is not available.").waitFor();
  survey = true;
  await page.goto("/home");
  await main.locator("#home-feedback").waitFor();
  assert.equal(await link("/group").count(), 0);
  await page.goto("/programme/reflection?session=old-link");
  await main.getByText("This reflection is not available.").waitFor();
  assert.equal(
    await main.getByRole("button", { name: "Send reflection" }).count(),
    0,
  );
  survey = false;
  assignment = { ...team, rankingStatus: "pending" };
  await page.goto("/home");
  await link("/group").getByText("Meet your teammates").waitFor();
  await link("/group").click();
  const chat = link("/chats/" + team.chatThreadId);
  await chat.waitFor();
  assert.equal(await main.locator("#group-rankings").count(), 0);
  await chat.click();
  await page.waitForURL("**/chats/" + team.chatThreadId);
  await main.locator("#chat-thread-title").waitFor();
  await main.locator('header a[href="/group"]').click();
  await page.waitForURL("**/group");
  await chat.waitFor();
  await dock.locator('a[href="/home"]').click();
  await ready();
  await main.locator('.home-quick a[href="/group"]').waitFor();
  assert.deepEqual(await shortcuts(), [
    "/programme",
    "/group",
    "/events",
    "/members",
  ]);
  assert.deepEqual(await destinations(), nav);
  assignment = team;
  survey = true;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await main.locator("#home-feedback").waitFor();
  await link("/group").click();
  await main.locator("#group-rankings").waitFor();
  assert.deepEqual(await destinations(), nav);
  console.log(
    "Member stages passed: first week, survey only, group assignment, published ranking and contextual back.",
  );
};
