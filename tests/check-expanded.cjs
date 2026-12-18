const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { chromium } = require("playwright");
const fs = require("node:fs");
const path = require("node:path");

const baseURL = process.env.PREVIEW_URL || "http://127.0.0.1:8775/";
const run = randomUUID().slice(0, 7);
const careContact = "care@demo.test";

async function member(browser, label, { width = 1440, staff = false } = {}) {
  const contact = staff
    ? careContact
    : `${label.toLowerCase()}-${run}@demo.test`;
  const context = await browser.newContext({
    baseURL,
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
    await screenshot(b, "full-menu-mobile");
    await b.getByRole("link", { name: "Notifications", exact: true }).click();
    await b.getByRole("link", { name: "Notification settings" }).click();
    await b.getByRole("switch", { name: "Classes & events" }).click();
    await b.getByRole("button", { name: "Save on this device" }).click();
    await b.getByText("Saved on this device", { exact: true }).waitFor();
    await b.goto("/updates");
    await b.locator("main a[href='/chats/rm-concierge']").waitFor();
    assert.equal(await b.locator("main a[href*='/programme/']").count(), 0);
    await b.goto("/account");
    await b.getByRole("link", { name: "Edit profile" }).waitFor();
    assert.equal(await b.getByRole("banner").count(), 0);
    assert.equal(await b.getByText("Wallet").count(), 0);
    const cover = await b.locator("main img").first().boundingBox();
    assert.equal(cover.x, 0);
    assert.equal(cover.width, 390);
    await b
      .getByRole("link", { name: "Open student card", exact: true })
      .click();
    await b.getByRole("button", { name: "Show full screen" }).waitFor();
    await b.getByText("Student ID", { exact: true }).first().waitFor();
    await b
      .locator("article")
      .getByText(/^C2T-01-/)
      .waitFor();
    await screenshot(b, "student-id");
    await b.goto("/group");
    await b.getByText("Rankings & score history").click();
    await b.getByText("Opening balance").waitFor();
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
    await a.getByRole("heading", { name: "Group meeting " + run }).waitFor();
    await a.goto("/home");

    await b
      .getByRole("navigation", { name: "Member navigation" })
      .getByRole("link", { name: "Schedule", exact: true })
      .click();
    const programmeNav = b.getByRole("navigation", { name: "My programme" });
    for (const destination of [
      "Schedule",
      "Events",
      "Learning materials",
      "Attendance",
      "Weekly reflection",
    ]) {
      await programmeNav
        .getByRole("link", { name: destination, exact: true })
        .waitFor();
    }
    await b.getByRole("button", { name: "Past", exact: true }).click();
    await b.getByRole("link", { name: /Founding Cohort Briefing/ }).click();
    await b.getByRole("link", { name: "Weekly reflection" }).click();
    await b.getByRole("button", { name: "Start reflection" }).click();
    const answer = b.getByRole("textbox", {
      name: "What did you take away from this session?",
    });
    await answer.fill("A plan for my next member introduction.");
    await b.getByRole("button", { name: "Save draft" }).click();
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
    for (const name of ["Next", "Next", "Review answers"])
      await b.getByRole("button", { name, exact: true }).click();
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
    await a.getByRole("link", { name: "Give feedback" }).waitFor();

    await nav.locator('a[href="/programme"]').click();
    await a
      .getByRole("navigation", { name: "My programme" })
      .getByRole("link", { name: "Events" })
      .click();
    await a.getByRole("heading", { name: "Events", exact: true }).waitFor();
    await a
      .getByRole("link", { name: "View event", exact: true })
      .first()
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
      .getByRole("button", { name: "Cancel RSVP", exact: true })
      .first()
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
        path.join(__dirname, "../src/assets/samples/member-avatar.png"),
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
    await b.getByRole("button", { name: "Close photo" }).click();
    await a.goto("/account");
    await a.getByRole("link", { name: "Edit profile" }).click();
    await a.getByText("Change cover", { exact: true }).click();
    await a.getByRole("button", { name: "Garden", exact: true }).click();
    await a.getByRole("slider").press("ArrowRight");
    await a
      .locator("input[type=file]")
      .setInputFiles(
        path.join(__dirname, "../src/assets/samples/member-avatar.png"),
      );
    await a.locator('img[src^="data:image/jpeg"]').first().waitFor();
    await screenshot(a, "me-before-save");
    await a
      .getByRole("textbox", { name: "Company or organization" })
      .fill("Sino–Thai Studio");
    await a.getByRole("button", { name: "Save profile" }).click();
    await a.getByText("Profile saved.").waitFor();
    await a.getByRole("link", { name: "Close", exact: true }).click();
    await a.getByText("Sino–Thai Studio", { exact: true }).waitFor();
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
    await a
      .getByRole("dialog")
      .locator('img[src^="data:image/jpeg"]')
      .waitFor();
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
    await a
      .getByRole("textbox", { name: "Write a message..." })
      .fill(`Private test ${run}`);
    await assertFullScreenChat(a);
    await a.setViewportSize({ width: 1024, height: 760 });
    await assertFullScreenChat(a);
    await a.setViewportSize({ width: 1440, height: 920 });
    const room = new URL(a.url()).pathname;
    assert.match(room, /^\/chats\/direct-/);
    await a.getByRole("button", { name: "Send message", exact: true }).click();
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
    await inboxButton("Chat options · " + avery.name).click();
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
    await inboxButton("Chat options · " + alias).click();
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

    // Create a private subgroup and verify delivery to a second signed-in browser.
    await b.goto("/chats");
    await inboxButton("New conversation").click();
    await inboxButton("New group").click();
    const newGroup = "Roundtable " + run;
    await preferences
      .getByRole("textbox", { name: "Group name" })
      .fill(newGroup);
    for (const name of [avery.name, "Wang Li"]) {
      await preferences
        .getByRole("checkbox", { name: new RegExp(name) })
        .check();
    }
    await screenshot(b, "chat-group-creation");
    await inboxButton("Create group").click();
    await b.waitForURL(/\/chats\/group-/);
    const groupPath = new URL(b.url()).pathname;
    const text = "Next meeting " + run;
    await b.getByRole("textbox", { name: "Write a message..." }).fill(text);
    await inboxButton("Send message").click();
    await a.goto(groupPath);
    await a.getByRole("log").getByText(text, { exact: true }).waitFor();
    await inboxButton("Conversation settings").click();
    await preferences
      .getByRole("button", { name: "Group members 3", exact: true })
      .click();
    await preferences.getByText(avery.name, { exact: true }).waitFor();
    await preferences.getByText("Wang Li", { exact: true }).waitFor();
    await screenshot(b, "chat-group-members");

    // Original Help Center has a real member request and a separate care queue.
    await a.goto("/support");
    await a
      .getByLabel("Subject", { exact: true })
      .fill(`Programme question ${run}`);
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
    await rm.goto("/support");
    const requestControl = rm.getByRole("combobox", {
      name: new RegExp(items[0].reference),
    });
    await requestControl.selectOption("in_progress");
    await rm.reload();
    await requestControl.waitFor();
    assert.equal(await requestControl.inputValue(), "in_progress");
    await a.reload();
    await a.getByText("In progress", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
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
