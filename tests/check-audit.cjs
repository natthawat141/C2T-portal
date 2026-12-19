const assert = require("node:assert/strict");

// Member journeys that crossed component or route boundaries in the 0.2.4 review.
// Run only with an isolated synthetic account and the local development plugin.
module.exports = async function checkAudit({ page }, screenshot) {
  const main = page.locator("main");
  const link = (path) => main.locator('a[href="' + path + '"]').first();
  const button = (name) => page.getByRole("button", { name, exact: true });
  const modal = page.getByRole("dialog", { name: "Unsaved changes" });
  const weekly = link("/programme/reflection?session=founding-briefing");
  const event = "Business Site Visit";
  await page.addInitScript(() => {
    const locale = location.pathname === "/chats" ? "zh" : "en";
    localStorage.setItem("cuw.lang", locale);
    localStorage.setItem("c2t.languageConfirmed", locale);
  });
  await page.goto("/home?preview=before");
  await link("/chats/rm-concierge").waitFor();
  await page.goto("/chats");
  for (const description of [
    "与会员服务团队私聊",
    "与同届学员交流",
    "课程团队发布的通知",
  ]) {
    await main.getByText(description, { exact: true }).first().waitFor();
  }
  await screenshot(page, "chats-before-zh");
  await page.goto("/updates");
  await link("/chats/rm-concierge").waitFor();
  await page.waitForLoadState("networkidle");
  assert.equal(
    await main.locator('a[href^="/programme/"], a[href^="/events/"]').count(),
    0,
  );
  for (const route of [
    "/programme/attendance",
    "/programme/documents",
    "/programme/sessions/programme-roundtable",
    "/events/site-visit",
    "/chats/rm-concierge",
  ]) {
    await page.goto(route, { waitUntil: "networkidle" });
    const text = await main.innerText();
    assert.doesNotMatch(
      text,
      /Sino–Thai Executive Roundtable|Roundtable agenda|Business Site Visit/i,
      route,
    );
  }
  await page.goto("/home?preview=active");
  await link("/programme/sessions/programme-roundtable").waitFor();
  for (const width of [360, 1280]) {
    await page.setViewportSize({ width, height: 760 });
    const bell = button("Notifications");
    await bell.focus();
    await bell.press("Enter");
    const alerts = page.getByRole("dialog", { name: "Notifications" });
    await alerts.locator('a[href^="/programme/reflection"]').waitFor();
    await alerts
      .getByRole("button", { name: "Close" })
      .and(page.locator(":focus"))
      .waitFor();
    if (width === 360) {
      await screenshot(page, "alerts-mobile");
      for (let i = 0; i < 12; i++) {
        await page.keyboard.press("Tab");
        assert.ok(
          await alerts.evaluate((el) => el.contains(document.activeElement)),
          "mobile notifications kept keyboard focus inside",
        );
      }
    }
    await page.keyboard.press("Escape");
    await bell.and(page.locator(":focus")).waitFor();
  }
  await page.setViewportSize({ width: 360, height: 760 });
  await page.goto("/updates");
  await weekly.click();
  await button("Send reflection").waitFor();
  await link("/updates").click();
  await weekly.waitFor();
  await page.goto("/programme/attendance");
  const attended = link("/programme/sessions/founding-briefing");
  await attended.waitFor();
  assert.equal(
    await link("/programme/sessions/programme-roundtable").count(),
    0,
  );
  assert.ok((await attended.boundingBox()).height >= 44);
  await attended.click();
  await link("/programme/attendance").click();
  await attended.waitFor();

  await page.goto("/friends");
  await link("/members/wang-li").click();
  await link("/friends").click();
  await link("/members/wang-li").waitFor();

  await page.goto("/events/site-visit");
  await main.getByRole("heading", { name: event, exact: true }).waitFor();
  const contact = main.getByRole("link", {
    name: "Contact RM about attendance",
  });
  await contact.waitFor();
  await button("RSVP · Going").click();
  await main
    .getByRole("button", { name: "RSVP · Going" })
    .waitFor({ state: "hidden" });
  await contact.waitFor();
  assert.equal(await button("Cancel RSVP").count(), 0);
  await screenshot(page, "required-confirmed");
  await contact.click();
  await page.waitForURL("**/chats/rm-concierge");
  await page.locator('main a[href="/events/site-visit"]').first().click();
  await contact.waitFor();

  await page.goto("/account/edit");
  const org = page.getByRole("textbox", { name: "Company or organization" });
  await org.fill("Demo organisation");
  await page.locator('.member-dock a[href="/home"]').click();
  await modal.waitFor();
  await screenshot(page, "unsaved-profile");
  await modal.getByRole("button", { name: "Keep editing" }).click();
  assert.equal(await org.inputValue(), "Demo organisation");
  await page.locator('.member-dock a[href="/home"]').click();
  await modal.getByRole("button", { name: "Discard changes" }).click();
  await page.waitForURL("**/home");
  await page.locator('.member-dock a[href="/feed"]').click();
  await button("Write a post").click();
  const composer = page.getByRole("dialog", { name: "Create post" });
  const text = composer.getByRole("textbox", { name: "Write a post" });
  await text.fill("For my friends");
  await composer.getByRole("button", { name: /Who can see/ }).click();
  await page.getByRole("button", { name: /Friends only/ }).click();
  await page.evaluate(() => history.back());
  await modal.getByRole("button", { name: "Keep editing" }).click();
  assert.equal(await text.inputValue(), "For my friends");
  await composer
    .getByRole("button", { name: /Who can see.*Friends only/ })
    .waitFor();
  await page.evaluate(() => history.back());
  await modal.getByRole("button", { name: "Discard changes" }).click();
  await page.waitForURL("**/home");
  console.log(
    "Audit checks passed for unpublished sessions, keyboard focus, detail return, required events, profile and post drafts.",
  );
};
