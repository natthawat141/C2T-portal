const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const baseURL = process.env.PREVIEW_URL || "http://127.0.0.1:8775/";
const run = randomUUID().slice(0, 7);
const careContact = "care@demo.test";

async function member(
  browser,
  label,
  { width = 1440, staff = false, hasTouch = false } = {},
) {
  const contact = staff
    ? careContact
    : `${label.toLowerCase()}-${run}@demo.test`;
  const context = await browser.newContext({
    baseURL,
    hasTouch,
    viewport: { width, height: width < 500 ? 844 : 920 },
    reducedMotion: "reduce",
    acceptDownloads: true,
  });
  const challenge = await context.request.post("/api/v1/auth/otp/request", {
    data: { contact },
  });
  assert.ok(challenge.ok(), "OTP challenge");
  const verification = await context.request.post("/api/v1/auth/otp/verify", {
    data: { contact, code: "123456" },
  });
  const result = await verification.json();
  assert.equal(result.ok, true, "OTP verified");
  const completion = await context.request.post("/api/v1/onboarding/complete", {
    data: {
      step: "review",
      displayName: `${label} ${run}`,
      birthDate: "1983-06-12",
      gender: "unspecified",
      genderSelfText: "",
      location: "",
      preferredLanguage: "en",
      career: "executive",
      organization: "",
      position: "",
      industry: "",
      interestsTopics: "",
      networkingGoals: "",
      profileBio: "",
      visibility: label === "Avery" ? "members_only" : "hidden",
      updatedAt: new Date().toISOString(),
    },
  });
  assert.equal((await completion.json()).ok, true, "Onboarding completed");
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.setDefaultNavigationTimeout(16000);
  return {
    page,
    context,
    id: result.profile.memberId,
    name: `${label} ${run}`,
  };
}

async function checkCardPalette(face) {
  const stops = await face
    .locator("stop")
    .evaluateAll((nodes) =>
      nodes.map((stop) => getComputedStyle(stop).stopColor),
    );
  assert.deepEqual(stops, [
    "rgb(75, 25, 41)",
    "rgb(62, 20, 34)",
    "rgb(50, 16, 25)",
  ]);
}

async function screenshot(page, label) {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all(
      [...document.images]
        .filter((image) => image.getClientRects().length)
        .map((image) => image.decode()),
    );
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    label,
  );
  if (process.env.SHOT_DIR) {
    fs.mkdirSync(process.env.SHOT_DIR, { recursive: true });
    await page.screenshot({
      path: path.join(process.env.SHOT_DIR, `${label}.png`),
    });
  }
}

async function assertFullScreenChat(page) {
  const composer = page
    .getByRole("button", { name: "Send message", exact: true })
    .locator("xpath=ancestor::form");
  await composer.waitFor();
  // Let the browser apply dynamic viewport units after a viewport resize.
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve)),
    );
  });
  const desktopHeader = page.getByRole("banner");
  const [workspace, form, navbar, viewport] = await Promise.all([
    page.getByRole("main").boundingBox(),
    composer.boundingBox(),
    desktopHeader
      .count()
      .then((count) => (count ? desktopHeader.boundingBox() : null)),
    page.evaluate(() => ({
      width: innerWidth,
      height: innerHeight,
      scrollHeight: document.documentElement.scrollHeight,
    })),
  ]);
  assert.ok(workspace && form);
  const expectedTop = navbar ? navbar.y + navbar.height : 0;
  assert.ok(
    Math.abs(workspace.y - expectedTop) <= 1,
    "chat begins directly below the visible navbar",
  );
  assert.ok(
    workspace.x <= 1,
    "chat starts at the left edge without a global sidebar",
  );
  assert.ok(
    Math.abs(workspace.x + workspace.width - viewport.width) <= 1,
    "chat fills the available width",
  );
  assert.ok(
    Math.abs(form.y + form.height - viewport.height) <= 1,
    "composer sits on the bottom edge",
  );
  assert.ok(
    viewport.scrollHeight <= viewport.height + 1,
    "only the chat panels scroll",
  );
}

async function checkMemberTabs(page) {
  const nav = page.getByRole("navigation", { name: "Member navigation" });
  const tab = (href) => nav.locator(`a[href="${href}"]`);
  const prepare = page.getByRole("link", { name: "Prepare for class" });
  await prepare.waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Add to calendar" }).count(),
    0,
  );
  await prepare.click();
  const calendar = page.getByRole("button", {
    name: "Add to calendar",
    exact: true,
  });
  await calendar.waitFor();
  await page.evaluate(() => document.fonts.ready);
  const height = (await calendar.boundingBox()).height;
  assert.ok(
    height >= 44 && height < 70,
    "Keep the universal action a single touch target",
  );
  const badge = tab("/chats").getByText(/^[1-9]\d*\+?$/);
  const badgeHeight = (await badge.boundingBox()).height;
  assert.ok(
    badgeHeight >= 14 && badgeHeight < 28,
    "Unread count fits its badge",
  );
  await calendar.click();
  const sheet = page.getByRole("dialog", { name: "Add to calendar" });
  const file = await sheet
    .locator('a[download="C2T.ics"]')
    .getAttribute("href");
  const details = decodeURIComponent(file.split(",")[1]);
  assert.match(details, /SUMMARY:Sino–Thai Executive Roundtable/);
  assert.match(details, /DTSTART:\d{8}T\d{6}Z/);
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await sheet.waitFor({ state: "hidden" });
  await page.waitForFunction(
    () =>
      document.activeElement?.getAttribute("aria-label") === "Add to calendar",
  );
  await page.locator('main a[href="/home"]').click();
  await prepare.waitFor();
  // The group shortcut and the two sets of tabs share one reading position per view.
  const myGroup = page.locator('main a[href="/group"]');
  await page.locator('main a[href="/chats/rm-concierge"]').waitFor();
  await page.locator("#home-feedback").waitFor();
  await myGroup.evaluate(async (link) => {
    await document.fonts.ready;
    await Promise.all(Array.from(document.images, (image) => image.decode()));
    link.scrollIntoView({ block: "center", behavior: "instant" });
  });
  // Dynamic content can reflow between image decoding and the actual tap.
  await myGroup.evaluate((link) => {
    link.addEventListener(
      "click",
      () => {
        window.homeAtTap = scrollY;
      },
      { capture: true, once: true },
    );
  });
  await myGroup.click();
  const initialY = await page.evaluate(() => window.homeAtTap);
  assert.ok(initialY > 0);
  const history = page.getByRole("button", { name: "Score history" });
  await history.waitFor();
  const switcher = page.locator('nav:has(a[href="/members"])');
  const barHeight = (await switcher.boundingBox()).height;
  const teamY = await page.evaluate(() => {
    scrollTo(0, 80);
    return scrollY;
  });
  await switcher.getByRole("link", { name: "Members", exact: true }).click();
  await page.waitForURL("**/members");
  assert.equal((await switcher.boundingBox()).height, barHeight);
  await switcher.getByRole("link", { name: "My group", exact: true }).click();
  await history.waitFor();
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 2, teamY);
  await tab("/home").click();
  await prepare.waitFor();
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 2, initialY);
  await tab("/home").click();
  await page.waitForFunction(() => scrollY === 0);
  await tab("/feed").click();
  await page.getByRole("button", { name: "View full photo" }).first().waitFor();
  await page.evaluate(() => window.scrollTo(0, 240));
  await page.waitForFunction(() => scrollY >= 240);
  await tab("/chats").click();
  const room = page.locator('a[href="/chats/rm-concierge"]').first();
  await room.waitFor();
  const { x, y, width, height: rowHeight } = await room.boundingBox();
  await page.mouse.move(x + width * 0.7, y + rowHeight / 2);
  await page.mouse.down();
  await page.mouse.move(x + width * 0.25, y + rowHeight / 2, { steps: 8 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Unpin", exact: true }).waitFor();
  await page.getByRole("button", { name: "Mute", exact: true }).waitFor();
  assert.equal(new URL(page.url()).pathname, "/chats");
  await tab("/feed").click();
  await page.waitForFunction(() => Math.abs(scrollY - 240) < 2);
  await tab("/feed").click();
  await page.waitForFunction(() => scrollY === 0);
  await tab("/home").click();
  await prepare.waitFor();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
  });
  try {
    const [avery, rin, care] = await Promise.all([
      member(browser, "Avery"),
      member(browser, "Rin", { width: 390 }),
      member(browser, "Care", { staff: true }),
    ]);
    const errors = [];
    for (const { page } of [avery, rin, care])
      page.on("pageerror", (error) => errors.push(error.message));
    const a = avery.page;
    const b = rin.page;
    const rm = care.page;
    await a.goto("/home");
    const nav = a.getByRole("navigation", { name: "Member navigation" });
    await a
      .getByRole("banner")
      .getByRole("navigation", { name: "Member navigation" })
      .waitFor();
    for (const route of [
      "/home",
      "/programme",
      "/feed",
      "/chats",
      "/account",
    ]) {
      await nav.locator(`a[href="${route}"]`).waitFor();
    }
    const services = a.getByRole("region", { name: "Your services" });
    const careLink = services.locator('a[href="/chats/rm-concierge"]');
    await careLink.getByText("Member care (RM)").waitFor();
    await careLink.locator("time[datetime]").waitFor();
    await careLink.getByText("Unread messages: 2").waitFor();
    const lastMessage = careLink.getByText(/The roundtable agenda is now/);
    assert.equal(
      await lastMessage.count(),
      0,
      "Previews are private by default",
    );
    const previewPreference = (hide) =>
      a.evaluate(
        ({ id, hide }) => {
          const key = "c2t.alerts." + id;
          if (hide) localStorage.removeItem(key);
          else localStorage.setItem(key, JSON.stringify({ hide: false }));
          window.dispatchEvent(new Event("c2t-alerts"));
        },
        { id: avery.id, hide },
      );
    await previewPreference(false);
    await lastMessage.waitFor();
    await previewPreference(true);
    await lastMessage.waitFor({ state: "detached" });
    await services.locator('a[href="/account/card"]').waitFor();
    await services.locator('a[href="/support"]').waitFor();
    await services.locator('a[href="/programme?learning=1"]').waitFor();
    const shortcuts = services.locator(".home-shortcuts a");
    assert.equal(await shortcuts.count(), 6);
    const rects = await shortcuts.evaluateAll((links) =>
      links.map((link) => link.getBoundingClientRect().toJSON()),
    );
    assert.ok(
      rects.every((box) => box.top === rects[0].top && box.height >= 44),
    );
    assert.ok(
      rects.every((box, index) => !index || rects[index - 1].right <= box.left),
    );
    await screenshot(a, "home-services-desktop");
    for (const route of [
      "/programme",
      "/programme/documents",
      "/programme/attendance",
      "/group",
      "/members",
      "/account/card",
    ]) {
      await services.locator(`a[href="${route}"]`).waitFor();
    }
    await screenshot(a, "full-menu-desktop");
    await b.goto("/home");
    await b
      .getByRole("navigation", { name: "Member navigation" })
      .locator("a")
      .last()
      .waitFor();
    assert.equal(
      await b
        .getByRole("navigation", { name: "Member navigation" })
        .locator("a")
        .count(),
      5,
    );
    await b.getByRole("button", { name: "Start tour", exact: true }).click();
    const coach = b.locator(".tutor-box");
    const step = async (copy) => {
      await coach.getByText(copy, { exact: true }).waitFor();
      await coach.locator(".tutor-main").click();
    };
    await step("Schedule and events");
    await step("Check in");
    await step("Contact your RM");
    await coach
      .getByText("Open Me to find your student card.", { exact: true })
      .waitFor();
    await b.locator('nav:visible a[href="/account"]').click();
    await coach
      .getByText(
        "Open your card here to verify your name, class and student ID.",
        { exact: true },
      )
      .waitFor();
    await screenshot(b, "tour-card");
    await coach.locator(".tutor-main").click();
    await b.locator('nav:visible a[href="/programme"]').click();
    await step("Learning and results");
    await coach.getByText("Got it", { exact: true }).click();
    await b.goto("/home");
    await b.locator(".tutor-trigger").click();
    await coach.getByText("Restart tour", { exact: true }).waitFor();
    await b.keyboard.press("Escape");
    await coach.waitFor({ state: "hidden" });
    await screenshot(b, "full-menu-mobile");
    await checkMemberTabs(b);
    const bell = b.getByRole("button", { name: "Notifications", exact: true });
    const notifications = b.getByRole("dialog", {
      name: "Notifications",
      exact: true,
    });
    await bell.click();
    await notifications.locator('a[href="/chats/rm-concierge"]').waitFor();
    await notifications
      .locator('a[href^="/programme/reflection?session="]')
      .first()
      .waitFor();
    assert.equal(
      await notifications.getByText(/The roundtable agenda is now/).count(),
      0,
      "Notifications respect hidden previews",
    );
    assert.equal(new URL(b.url()).pathname, "/home");
    await notifications
      .getByRole("link", { name: "All notifications" })
      .click();
    await b.waitForURL("**/updates");
    await b.locator("main a[href='/chats/rm-concierge']").waitFor();
    await b.locator('main header a[href="/home"]').click();
    await bell.click();
    await notifications
      .getByRole("link", { name: "Notification settings" })
      .click();
    await b.getByRole("switch", { name: "Classes & events" }).click();
    assert.equal(
      await b.getByRole("button", { name: "Save on this device" }).count(),
      0,
    );
    await b.getByText("Saved on this device", { exact: true }).waitFor();
    await b.goto("/updates");
    await b.locator("main a[href='/chats/rm-concierge']").waitFor();
    assert.equal(await b.locator("main a[href*='/programme/']").count(), 0);
    await b.goto("/account");
    await b.getByRole("link", { name: "Edit profile" }).waitFor();
    assert.equal(await b.getByRole("banner").count(), 0);
    assert.equal(await b.getByText("Wallet").count(), 0);
    await b.getByRole("link", { name: "Notification settings" }).waitFor();
    await b.getByRole("link", { name: /Profile visibility/ }).waitFor();
    await b.getByRole("link", { name: "User guide", exact: true }).click();
    await b.waitForURL("**/account/guide");
    await b.getByRole("textbox", { name: "Search the guide" }).fill("QR");
    await b.getByRole("button", { name: "Check in with your QR code" }).click();
    await b.getByRole("button", { name: "Add friend", exact: true }).click();
    await b.getByText(/Try again ·/).waitFor();
    await b.getByRole("button", { name: "Check-in", exact: true }).click();
    await b.getByText(/Completed 1\//).waitFor();
    await screenshot(b, "member-guide-practice");
    await b.getByRole("button", { name: "Open my QR code" }).click();
    await b.waitForURL("**/account/qr");
    await b.locator('main a[href="/account/guide"]').first().click();
    await b.getByText(/Completed 1\//).waitFor();
    await screenshot(b, "member-guide-topics");
    await b.goto("/account");
    await b.getByRole("link", { name: "Help Center" }).click();
    await b.waitForURL("**/support");
    await b.locator("main a[href='/account']").click();
    await b.waitForURL("**/account");
    await b.locator("main a[href='/account/edit']").waitFor();
    assert.equal(await b.locator("main a[href='/friends']").count(), 0);
    const profileCover = b.locator(
      'main[data-page="/account"] .member-cover > img',
    );
    await profileCover.evaluate((image) => image.decode());
    // Image decoding can finish before the account view has settled.
    await b.waitForFunction(
      (image) => image.getBoundingClientRect().x === 0,
      await profileCover.elementHandle(),
    );
    const cover = await profileCover.boundingBox();
    assert.equal(cover.x, 0);
    assert.equal(cover.width, 390);
    await b
      .getByRole("link", { name: "Open student card", exact: true })
      .click();
    await b.getByRole("button", { name: "Show full screen" }).waitFor();
    const idCard = b.locator("main article svg[role=img]");
    await idCard.waitFor();
    assert.match(
      await idCard.getAttribute("aria-label"),
      /Student ID 01-\d{4}$/,
    );
    await checkCardPalette(idCard);
    assert.equal(await idCard.locator("image").count(), 0);
    assert.equal(await idCard.getAttribute("viewBox"), "0 0 358 226");
    const number = (await idCard.getAttribute("aria-label")).split(" ").at(-1);
    const foundingFace = ["CHINA 2 THAI", "EXCLUSIVE", "I", "FOUNDING EDITION"];
    assert.deepEqual(await idCard.locator("text").allTextContents(), [
      ...foundingFace,
      number,
    ]);
    await b.locator("main").getByText(rin.name, { exact: true }).waitFor();
    await b.waitForFunction(
      () => document.querySelector("main article svg use")?.getBBox().width > 0,
    );
    await screenshot(b, "student-id");
    await b
      .getByRole("link", { name: "Only you can see your student card." })
      .click();
    await b.locator("#profile-visibility-title:focus").waitFor();
    assert.equal(await b.locator("#profile-displayName").count(), 0);
    await b.getByRole("link", { name: "Cancel", exact: true }).click();
    await b.waitForURL("**/account/card");
    await b.goto("/members");
    await b.getByRole("link", { name: /Friend requests/ }).click();
    await b.waitForURL("**/friends");
    await b.getByRole("heading", { name: /Friend requests/i }).waitFor();
    await b.locator("main header a[href='/members']").first().click();
    await b.waitForURL("**/members");
    await b.getByRole("button", { name: "My friends" }).click();
    await b.locator("main a[href='/members/wang-li']").click();
    await b.getByRole("button", { name: "Open student card" }).click();
    await b
      .getByRole("dialog")
      .getByRole("img", { name: /Wang Li, Student ID 01-0001/ })
      .waitFor();
    await screenshot(b, "friend-card");
    const portrait = b.viewportSize();
    await b.setViewportSize({ width: 568, height: 320 });
    const viewer = b.getByRole("dialog");
    const sharedCard = viewer.getByRole("img", { name: /Wang Li/ });
    await viewer.getByText("Wang Li", { exact: true }).waitFor();
    assert.deepEqual(await sharedCard.locator("text").allTextContents(), [
      ...foundingFace,
      "01-0001",
    ]);
    await checkCardPalette(sharedCard);
    const face = await sharedCard.boundingBox();
    const close = await viewer
      .getByRole("button", { name: "Close" })
      .boundingBox();
    assert.ok(Math.abs(face.width / face.height - 358 / 226) < 0.01);
    assert.ok(face.y >= 0 && face.y + face.height <= 320);
    assert.ok(close.x >= face.x + face.width && close.y + close.height <= 320);
    await screenshot(b, "friend-card-landscape");
    await b.keyboard.press("Escape");
    await b.setViewportSize(portrait);
    await b.getByRole("button", { name: "Profile options" }).click();
    await b.getByRole("button", { name: "Remove friend" }).click();
    await b
      .getByRole("dialog", { name: "Remove friend" })
      .getByRole("button", { name: "Remove friend" })
      .click();
    await b.getByRole("button", { name: "Add friend" }).waitFor();
    assert.equal(
      await b.getByRole("button", { name: "Open student card" }).count(),
      0,
    );
    await b.goto("/members/lin-mei");
    await b.getByRole("heading", { name: "Lin Mei", exact: true }).waitFor();
    assert.equal(
      await b.getByRole("button", { name: "Open student card" }).count(),
      0,
    );
    await b.goto("/group");
    const leaderboard = b.getByRole("list", { name: "Cohort rank" });
    await leaderboard.locator('li[aria-current="true"]').waitFor();
    assert.ok((await leaderboard.locator("li").count()) > 1);
    assert.equal(await b.getByText("Opening balance").isVisible(), false);
    await screenshot(b, "team-ranking");
    await b.getByText("Score history").click();
    await b.getByText("Opening balance").waitFor();
    const historySheet = b.getByRole("dialog", { name: "Score history" });
    await historySheet.getByRole("button", { name: "Close" }).click();
    await historySheet.waitFor({ state: "hidden" });
    await b.waitForFunction(
      () => document.activeElement?.textContent?.trim() === "Score history",
    );
    await b.getByRole("link", { name: "Create group activity" }).click();
    for (const [name, value] of Object.entries({
      title: "Group meeting " + run,
      description: "Confirm logistics",
      venue: "Bangkok",
      startsAt: "2035-10-22T09:00",
      endsAt: "2035-10-22T10:30",
    })) {
      await b.locator('main [name="' + name + '"]').fill(value);
    }
    await b.locator('main form button[type="submit"]').click();
    await b.getByRole("heading", { name: "Group meeting " + run }).waitFor();
    await a.goto("/events?category=group");
    await a
      .getByRole("link", { name: new RegExp("Group meeting " + run) })
      .waitFor();
    await a.goto("/home");

    await b
      .getByRole("navigation", { name: "Member navigation" })
      .getByRole("link", { name: "Schedule", exact: true })
      .click();
    const programmeNav = b.getByRole("navigation", { name: "My programme" });
    await programmeNav.waitFor();
    assert.deepEqual(await programmeNav.getByRole("link").allTextContents(), [
      "Agenda",
      "Events",
      "Learning",
    ]);
    await programmeNav.getByRole("link", { name: "Learning" }).click();
    await programmeNav
      .locator('a[aria-current="page"][href*="learning"]')
      .waitFor();
    for (const destination of [
      "Learning materials",
      "Attendance",
      "Open form",
    ]) {
      await b
        .getByRole("main")
        .getByRole("link", { name: destination, exact: true })
        .waitFor();
    }
    await screenshot(b, "learning-hub");
    await programmeNav.getByRole("link", { name: "Agenda" }).click();
    const period = b.getByRole("combobox", { name: "Filter sessions" });
    await period.click();
    const menu = b.getByRole("listbox");
    await menu.waitFor();
    const options = menu.getByRole("option");
    assert.deepEqual(await options.allTextContents(), [
      "Upcoming",
      "Past",
      "All",
    ]);
    assert.equal(await options.first().getAttribute("data-state"), "checked");
    await b.keyboard.press("ArrowDown");
    await b.keyboard.press("Escape");
    await menu.waitFor({ state: "hidden" });
    await b.locator('[role="combobox"]:focus').waitFor();
    assert.equal(await period.innerText(), "Upcoming");
    await period.press("Enter");
    await menu.getByRole("option", { name: "Past" }).click();
    await b.waitForURL("**/programme?period=past");
    await period.getByText("Past", { exact: true }).waitFor();
    await b.getByRole("link", { name: /Founding Cohort Briefing/ }).click();
    await b.getByRole("link", { name: "Weekly reflection" }).click();
    await b.getByText("Add comments", { exact: true }).click();
    const answer = b.getByRole("textbox", {
      name: "What did you take away from this session?",
    });
    await answer.fill("A plan for my next member introduction.");
    await b.getByRole("button", { name: "Save draft & return" }).click();
    await b.getByText("Draft saved.", { exact: true }).waitFor();
    await b.goto("/home");
    await b.getByRole("link", { name: "Continue draft" }).click();
    await b.waitForURL("**/programme/reflection?session=founding-briefing");
    await b.reload();
    await answer.waitFor();
    assert.equal(
      await answer.inputValue(),
      "A plan for my next member introduction.",
    );
    assert.equal(await b.getByRole("checkbox").count(), 0);
    await b.getByRole("button", { name: "Send reflection" }).click();
    await b.getByText("Reflection submitted.", { exact: true }).waitFor();
    await b.getByText("View answers", { exact: true }).click();
    await b
      .getByText("A plan for my next member introduction.", { exact: true })
      .waitFor();
    assert.equal(await answer.count(), 0);
    await b.goto("/home");
    await b
      .getByRole("heading", { name: "Sino–Thai Executive Roundtable" })
      .waitFor();
    assert.equal(await b.locator("#home-feedback").count(), 0);
    const outstanding = a.locator(
      'main a[href="/programme/reflection?session=founding-briefing"]',
    );
    assert.equal((await outstanding.innerText()).trim(), "Start");

    await nav.locator('a[href="/programme"]').click();
    await a
      .getByRole("navigation", { name: "My programme" })
      .getByRole("link", { name: "Events" })
      .click();
    await a.getByRole("heading", { name: "Events", exact: true }).waitFor();
    const eventFilter = a.getByRole("combobox", { name: "Events" });
    await eventFilter.click();
    await a.getByRole("option", { name: "Invitations" }).click();
    await a.waitForURL("**/events?pending=1");
    await eventFilter.getByText("Invitations", { exact: true }).waitFor();
    await eventFilter.click();
    await a.getByRole("option", { name: "All events" }).click();
    await a.waitForURL("**/events");
    await a
      .getByRole("link", { name: /Founding Member Roundtable.*View event/ })
      .click();
    await a.waitForURL("**/events/member-roundtable");
    await a
      .getByRole("heading", { name: "Founding Member Roundtable" })
      .waitFor();
    await screenshot(a, "event-detail-desktop");
    await b.goto("/events/member-roundtable");
    await b
      .getByRole("heading", { name: "Founding Member Roundtable" })
      .waitFor();
    await screenshot(b, "event-detail-mobile");
    await a
      .getByRole("button", { name: "RSVP · Going", exact: true })
      .first()
      .click();
    await a
      .getByRole("button", { name: "Cancel RSVP", exact: true })
      .first()
      .waitFor();
    await a.reload();
    await a
      .getByRole("button", { name: "Cancel RSVP", exact: true })
      .first()
      .waitFor();
    await a.getByRole("link", { name: "Back to events" }).click();
    await a
      .locator('main a[href="/events/member-roundtable"]')
      .getByText("Going", { exact: true })
      .waitFor();
    assert.equal(
      await b.getByRole("button", { name: "Cancel RSVP", exact: true }).count(),
      0,
    );

    const accepted = a.locator('main a[href="/events/member-roundtable"]');
    await nav.getByRole("link", { name: "Schedule", exact: true }).click();
    await accepted.getByText("Events · Going").waitFor();
    await nav.getByRole("link", { name: "Home", exact: true }).click();
    await accepted.getByText("Going", { exact: true }).waitFor();
    await accepted.click();
    await a.getByRole("button", { name: "Cancel RSVP" }).click();
    await a.getByRole("button", { name: "Confirm cancellation" }).click();
    await a.getByRole("button", { name: "RSVP · Going" }).waitFor();
    await nav.getByRole("link", { name: "Schedule", exact: true }).click();
    await a
      .getByRole("link", { name: /Sino–Thai Executive Roundtable/ })
      .waitFor();
    assert.equal(await accepted.count(), 0);

    await nav.getByRole("link", { name: "Community" }).click();
    await a.getByText("Programme Office", { exact: true }).waitFor();
    await screenshot(a, "social-feed-desktop");
    assert.equal(
      await a.getByRole("button", { name: "Publish post" }).count(),
      0,
    );
    await a.getByRole("button", { name: "Write a post", exact: true }).click();
    await a
      .getByRole("textbox", { name: "Write a post", exact: true })
      .fill(`Welcome to our cohort ${run}`);
    await a.getByRole("button", { name: "Publish post" }).click();
    await a
      .getByText(`Welcome to our cohort ${run}`, { exact: true })
      .waitFor();
    await b.goto("/feed");
    await b
      .getByText(`Welcome to our cohort ${run}`, { exact: true })
      .waitFor();
    await b.getByRole("button", { name: "Write a post", exact: true }).click();
    const composer = b.getByRole("dialog", { name: "Create post" });
    const postText = composer.getByRole("textbox", { name: "Write a post" });
    await postText.fill("My draft");
    await composer.getByRole("button", { name: /Who can see/ }).click();
    await b.getByRole("button", { name: /Friends only/ }).click();
    await composer
      .getByRole("button", { name: "Discard post", exact: true })
      .click();
    await b.getByRole("button", { name: "Keep writing" }).click();
    assert.equal(await postText.inputValue(), "My draft");
    await composer
      .getByRole("button", { name: /Who can see.*Friends only/ })
      .waitFor();
    await screenshot(b, "composer-mobile");
    await b.keyboard.press("Escape");
    await b
      .getByRole("dialog", { name: "Discard post" })
      .getByRole("button", { name: "Discard post" })
      .click();
    await composer.waitFor({ state: "hidden" });
    const memberPost = b.getByRole("article", {
      name: avery.name,
      exact: true,
    });
    await memberPost
      .getByRole("button", { name: "Like · 0", exact: true })
      .click();
    await memberPost
      .getByRole("button", { name: "Unlike · 1", exact: true })
      .waitFor();
    await memberPost
      .getByRole("button", { name: "Comments · 0", exact: true })
      .click();
    await memberPost
      .getByRole("textbox", { name: "Write a comment" })
      .fill("Looking forward to the roundtable.");
    await memberPost.getByRole("button", { name: "Post comment" }).click();
    await memberPost
      .getByRole("listitem")
      .getByText("Looking forward to the roundtable.", { exact: true })
      .waitFor();
    await screenshot(b, "social-feed-mobile");

    await a
      .locator("input[type=file]")
      .setInputFiles(
        path.join(
          __dirname,
          "../apps/member/src/assets/samples/member-avatar.png",
        ),
      );
    const picker = a.getByRole("dialog", { name: "Crop photo" });
    await picker.getByRole("button", { name: "4:5" }).click();
    await picker.getByRole("button", { name: "Use photo" }).click();
    const draftPhoto = a.locator('.feed-editor img[src^="data:image/jpeg"]');
    await draftPhoto.waitFor();
    const ratio = await draftPhoto.evaluate(
      (img) => img.naturalWidth / img.naturalHeight,
    );
    assert.ok(Math.abs(ratio - 0.8) < 0.01);
    await a.getByRole("button", { name: "Crop photo" }).click();
    await picker.getByRole("button", { name: "16:9" }).click();
    await a.keyboard.press("Escape");
    await picker.waitFor({ state: "hidden" });
    assert.equal(
      await draftPhoto.evaluate((img) => img.naturalWidth / img.naturalHeight),
      ratio,
    );
    await a.getByRole("button", { name: "Remove photo" }).waitFor();
    await a.getByRole("button", { name: "Publish post" }).click();
    await a
      .getByRole("button", { name: "Remove photo" })
      .waitFor({ state: "hidden" });
    await b.reload();
    const photo = b
      .getByRole("article", { name: avery.name })
      .first()
      .getByRole("button", { name: "View full photo" });
    await photo.click();
    await b.getByRole("button", { name: "Zoom in", exact: true }).click();
    await b.getByRole("button", { name: "Fit to screen", exact: true }).click();
    await b.getByRole("button", { name: "Close photo" }).click();
    await a.goto("/account");
    await a.getByRole("link", { name: "Edit profile" }).click();
    await a.getByText("Change cover", { exact: true }).click();
    await a.getByRole("button", { name: "Garden", exact: true }).click();
    await a.getByRole("slider").press("ArrowRight");
    await a
      .locator("input[type=file]")
      .setInputFiles(
        path.join(
          __dirname,
          "../apps/member/src/assets/samples/member-avatar.png",
        ),
      );
    await a
      .getByRole("dialog", { name: "Profile photo" })
      .getByRole("button", { name: "Use photo" })
      .click();
    await a.locator('img[src^="data:image/jpeg"]').first().waitFor();
    await screenshot(a, "me-before-save");
    await a
      .getByRole("textbox", { name: "Company or organization" })
      .fill("Sino–Thai Studio");
    await a.getByText("Social links", { exact: true }).click();
    await a.getByLabel("Instagram", { exact: true }).fill("@c2t_demo");
    await a.getByRole("button", { name: "Save profile" }).click();
    await a.getByText("Profile saved.").waitFor();
    await a.getByRole("link", { name: "Close", exact: true }).click();
    await a.getByText("Sino–Thai Studio", { exact: true }).waitFor();
    const viewedByRin = async () =>
      (
        await rin.context.request.get("/api/v1/community/members/" + avery.id)
      ).json();
    const sharedProfile = await viewedByRin();
    assert.equal(sharedProfile.organization, "Sino–Thai Studio");
    assert.equal(sharedProfile.socialLinks[0].platform, "instagram");
    await a.getByRole("link", { name: /Profile visibility/ }).click();
    const choose = async (selector, option) => {
      await a.locator(selector).click();
      const dialog = a.getByRole("dialog");
      await dialog.getByRole("button", { name: option }).click();
      await dialog.waitFor({ state: "hidden" });
      await a.locator(selector + ":focus").waitFor();
    };
    await choose("#bioAudience", /^Only me/);
    await choose("#profile-social-audience", /^Friends/);
    await choose("#profile-visibility", /^Only me/);
    assert.equal(await a.locator("#bioAudience").count(), 0);
    await choose("#profile-visibility", /^Everyone/);
    assert.match(await a.locator("#bioAudience").innerText(), /Only me/);
    await a.getByRole("button", { name: "Save", exact: true }).click();
    await a.getByText("Saved", { exact: true }).waitFor();
    await a.reload();
    await a.locator("#profile-visibility-title:focus").waitFor();
    assert.match(
      await a.locator("#profile-social-audience").innerText(),
      /Friends/,
    );
    const limitedProfile = await viewedByRin();
    assert.equal(limitedProfile.organization, undefined);
    assert.equal(limitedProfile.socialLinks, undefined);
    await a.getByRole("link", { name: "Cancel", exact: true }).click();
    const social = a.getByRole("link", { name: /Instagram.*c2t_demo/ });
    assert.equal(
      await social.getAttribute("href"),
      "https://www.instagram.com/c2t_demo",
    );
    await a.getByRole("link", { name: "Edit links", exact: true }).click();
    await a.reload();
    assert.equal(
      await a.getByLabel("Instagram", { exact: true }).inputValue(),
      "@c2t_demo",
    );
    await a.getByRole("button", { name: "Remove Instagram" }).click();
    await a.getByRole("button", { name: "Save", exact: true }).click();
    await a.getByText("Profile saved.").waitFor();
    await a.getByRole("link", { name: "Close", exact: true }).click();
    await a.getByRole("link", { name: "Add social links" }).waitFor();
    assert.equal(await social.count(), 0);
    await a.getByRole("link", { name: "Edit profile" }).click();
    await a.reload();
    await a.getByRole("textbox", { name: "Company or organization" }).waitFor();
    await a.getByText("Change cover", { exact: true }).click();
    assert.equal(
      await a
        .getByRole("button", { name: "Garden", exact: true })
        .getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(await a.getByRole("slider").inputValue(), "51");
    assert.equal(
      await a
        .getByRole("textbox", { name: "Company or organization" })
        .inputValue(),
      "Sino–Thai Studio",
    );
    await a.goto("/account");
    await a.getByRole("link", { name: "Open student card" }).click();
    await a.waitForURL("**/account/card");
    await a.getByRole("button", { name: "Show full screen" }).click();
    const expandedCard = a
      .getByRole("dialog")
      .getByRole("img", { name: /Student ID 01-/ });
    await expandedCard.waitFor();
    await checkCardPalette(expandedCard);
    assert.equal(await expandedCard.locator("image").count(), 0);
    assert.equal(await a.getByRole("dialog").locator("img").count(), 0);
    await screenshot(a, "card-fullscreen");
    await a.keyboard.press("Escape");
    assert.equal(await a.getByText("1983-06-12", { exact: true }).count(), 0);

    for (const [route, heading] of [
      ["/programme/attendance", "Attendance"],
      ["/group", "My group"],
      ["/members", "Members"],
    ]) {
      await a.goto(route);
      await a.getByRole("heading", { name: heading, exact: true }).waitFor();
    }
    const directory = await rin.context.request.get(
      "/api/v1/community/members",
    );
    const directoryBody = await directory.text();
    assert.ok(directory.ok() && directoryBody.includes(avery.name));
    assert.ok(
      !directoryBody.includes("birthDate"),
      "directory exposes no private birthdays",
    );

    // Two authenticated browsers share the same conversation and Figma asset.
    await b.goto("/chats");
    await a.goto("/chats");
    await a
      .getByRole("button", { name: "New conversation", exact: true })
      .click();
    await a
      .getByRole("dialog")
      .getByRole("button", { name: new RegExp(rin.name) })
      .click();
    // Desktop already has a concierge composer while the direct room opens.
    const directRoom = a.getByRole("region", { name: rin.name, exact: true });
    const draft = directRoom.getByRole("textbox", {
      name: "Write a message...",
    });
    await draft.fill(`Private test ${run}`);
    await assertFullScreenChat(a);
    await a.setViewportSize({ width: 1024, height: 760 });
    await assertFullScreenChat(a);
    await a.setViewportSize({ width: 1440, height: 920 });
    const room = new URL(a.url()).pathname;
    assert.match(room, /^\/chats\/direct-/);
    assert.equal(await draft.inputValue(), `Private test ${run}`);
    await directRoom
      .getByRole("button", { name: "Send message", exact: true })
      .click();
    await b.locator(`a[href="${room}"]`).click();
    await assertFullScreenChat(b);
    await b
      .getByRole("log")
      .getByText(`Private test ${run}`, { exact: true })
      .waitFor();

    await a.getByRole("button", { name: "Choose a sticker" }).click();
    await a.getByRole("button", { name: "Thanks", exact: true }).click();
    await a.getByRole("button", { name: "Send message", exact: true }).click();
    await b
      .getByRole("log")
      .getByRole("img", { name: "Thanks", exact: true })
      .waitFor();
    await b
      .getByRole("textbox", { name: "Write a message..." })
      .fill("收到，谢谢！");
    await b.getByRole("button", { name: "Send message", exact: true }).click();
    await a
      .getByRole("log")
      .getByText("收到，谢谢！", { exact: true })
      .waitFor();
    await screenshot(a, "full-chat-desktop");
    await screenshot(b, "live-chat-sticker-mobile");

    const outsider = await care.context.request.get(
      room.replace("/chats/", "/api/v1/chat/threads/") + "/messages",
    );
    assert.ok(
      [403, 404].includes(outsider.status()),
      "staff cannot read members' private chats",
    );

    // Inbox actions are private, survive a reload and don't rename the member.
    await b.goto("/chats");
    const inboxButton = (name) => b.getByRole("button", { name, exact: true });
    const preferences = b.getByRole("dialog");
    const alias = "Alex " + run;
    await inboxButton("Chat options · " + avery.name).press("Enter");
    for (const name of ["Pin chat", "Mute notifications"]) {
      await preferences
        .getByRole("switch", { name, exact: true, checked: false })
        .click();
      await preferences
        .getByRole("switch", { name, exact: true, checked: true })
        .waitFor();
    }
    await inboxButton("Set nickname").click();
    await preferences.getByRole("textbox", { name: "Nickname" }).fill(alias);
    await inboxButton("Save").click();
    await inboxButton("Edit nickname").waitFor();
    await screenshot(b, "chat-preferences");
    await inboxButton("Done").click();
    await b.reload();
    await inboxButton("Chat options · " + alias).press("Enter");
    assert.equal(
      await preferences.getByRole("switch", { checked: true }).count(),
      2,
    );
    await inboxButton("Done").click();
    await b.locator('a[href="' + room + '"]').click();
    await inboxButton("Conversation settings").click();
    await inboxButton("Edit nickname").click();
    await inboxButton("Remove nickname").click();
    await inboxButton("Set nickname").waitFor();

    // Keep one-to-one messaging available while self-created groups are paused.
    await b.goto("/chats");
    const compose = inboxButton("New conversation");
    const target = await compose.boundingBox();
    assert.ok(target && target.width === 44 && target.height >= 44);
    await compose.click();
    await preferences.locator('input[type="search"]').fill("Wang");
    await preferences.getByText("Wang Li", { exact: true }).first().waitFor();
    assert.equal(await inboxButton("New group").count(), 0);
    assert.equal(
      await preferences.getAttribute("data-vaul-drawer-direction"),
      "bottom",
    );
    await screenshot(b, "new-direct-chat");
    await b.keyboard.press("Escape");
    await preferences.waitFor({ state: "hidden" });
    await b.locator(".inbox-compose:focus").waitFor();
    await compose.click();
    assert.equal(
      await preferences.locator('input[type="search"]').inputValue(),
      "",
    );
    await preferences.getByText("Wang Li", { exact: true }).first().click();
    await b.waitForURL("**/chats/direct-wang");
    await b.locator("main textarea").waitFor();
    assert.ok(await b.locator(".member-dock").isHidden());

    // Original Help Center has a real member request and a separate care queue.
    await rm.goto("/support");
    await rm.getByRole("heading", { name: "Member requests" }).waitFor();
    await a.goto("/support");
    const newRequest = a.getByRole("button", { name: /New request/ });
    await newRequest.waitFor();
    assert.equal(await a.locator("#support-subject").count(), 0);
    await a.locator('main a[href="/chats/rm-concierge"]').waitFor();
    await a.getByRole("heading", { name: "Your requests" }).waitFor();
    await screenshot(a, "help-center");
    await newRequest.click();
    const subject = a.getByLabel("Subject", { exact: true });
    await subject.fill(`Programme question ${run}`);
    await a.getByRole("dialog").getByRole("button", { name: "Close" }).click();
    const resume = a.getByRole("button", { name: /Continue your request/ });
    await resume.waitFor();
    await resume.click();
    assert.equal(await subject.inputValue(), `Programme question ${run}`);
    await a
      .getByLabel("How can we help?", { exact: true })
      .fill("Where do I find the learning materials?");
    await a.getByRole("button", { name: "Send request", exact: true }).click();
    await a
      .getByText("Your request has been recorded.", { exact: true })
      .waitFor();
    const tickets = await avery.context.request.get("/api/v1/support/requests");
    const { items } = await tickets.json();
    assert.equal(items.length, 1);
    const memberWrite = await avery.context.request.patch(
      `/api/v1/support/requests/${items[0].id}`,
      { data: { status: "resolved" } },
    );
    assert.equal(memberWrite.status(), 403);
    const requestControl = rm.getByRole("combobox", {
      name: new RegExp(items[0].reference),
    });
    await requestControl.click();
    await rm.getByRole("option", { name: "In progress" }).click();
    await requestControl.getByText("In progress").waitFor();
    await rm.reload();
    await requestControl.waitFor();
    assert.equal(await requestControl.innerText(), "In progress");
    await a.getByText("In progress", { exact: true }).waitFor();
    await a
      .getByRole("button", { name: new RegExp(items[0].reference) })
      .click();
    await a
      .getByText("Where do I find the learning materials?", { exact: true })
      .waitFor();
    await a.getByRole("button", { name: "Follow up in chat" }).click();
    await a.waitForURL("**/chats/rm-concierge");
    assert.ok(
      (await a.locator("main form textarea").inputValue()).includes(
        items[0].reference,
      ),
    );
    assert.deepEqual(errors, []);
    const journeys = await member(browser, "Journeys", { width: 360 });
    await require("./check-audit.cjs")(journeys, screenshot);
    await journeys.context.close();
    const audit = await member(browser, "Agenda", { width: 390 });
    await require("./check-agenda.cjs")(audit, screenshot);
    await audit.context.close();
    const stages = await member(browser, "Stages", { width: 390 });
    await require("./check-member-stages.cjs")(stages, screenshot);
    await stages.context.close();
    await require("./check-chat-ux.cjs")(browser, member, screenshot);
    await require("./check-chat-delivery.cjs")(
      browser,
      member,
      care,
      screenshot,
    );
    await require("./check-appearance.cjs")(browser, member, screenshot);
    await require("./check-session.cjs")(browser, member, screenshot);
    const chinese = await member(browser, "Mobile", { width: 360 });
    await require("./check-mobile.cjs")(chinese.page, screenshot);
    await chinese.context.close();
    console.log(
      "Expanded Portal passed menus, RSVP, Feed, Profile, two-browser Chat and the staff help queue.",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
