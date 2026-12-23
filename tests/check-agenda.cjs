const assert = require("node:assert/strict");

// Run in a dedicated signed-in demo context. Overridden lists only affect
// this member's tab. The pre-class question goes through the preview API.
module.exports = async function checkAgenda({ page, context }, screenshot) {
  const main = page.locator("main");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const [sessions, events, group] = await Promise.all(
    ["programme/sessions", "community/events", "community/group"].map(
      async (path) => (await context.request.get("/api/v1/" + path)).json(),
    ),
  );
  const classRow = sessions.find((s) => s.id === "programme-roundtable");
  const previous = sessions.find((s) => s.id === "founding-briefing");
  const required = events.find((e) => e.required);
  const invite = events.find((e) => e.id === "member-roundtable");
  const hour = 3600_000;
  const now = Date.now();
  const at = (hours) => new Date(now + hours * hour).toISOString();
  const link = (href) => main.locator('a[href="' + href + '"]');
  const shot = async (label) => screenshot(page, label);
  const title = (name) => main.getByRole("heading", { name, exact: true });
  await page.goto("/home");
  await title(classRow.title).waitFor();
  await link("/events/member-roundtable").getByText("Awaiting RSVP").waitFor();
  await link("/programme/sessions/cross-border-strategy").waitFor();
  await link("/events/site-visit")
    .getByText("Required · Confirm attendance")
    .waitFor();
  const dates = await main
    .locator(
      'a[href^="/programme/sessions/"] time[datetime], a[href^="/events/"] time[datetime]',
    )
    .evaluateAll((nodes) => nodes.map((el) => Date.parse(el.dateTime)));
  assert.equal(dates.length, 3);
  assert.deepEqual(
    dates,
    dates.slice().sort((a, b) => a - b),
  );
  assert.equal(
    await main.getByText("Roundtable agenda", { exact: true }).count(),
    0,
  );
  assert.equal(
    await main.getByRole("button", { name: /download/i }).count(),
    0,
  );
  await link("/events/member-roundtable").click();
  await title(invite.title).waitFor();
  await link("/home").click();
  await title(classRow.title).waitFor();

  await page.goto("/programme?learning=1");
  const question = link("/programme/sessions/programme-roundtable#preClass");
  const ask = main.getByRole("button", { name: "Ask a question before class" });
  const rate = main.getByRole("button", { name: "Rate a class or event" });
  await ask.waitFor();
  assert.equal(await ask.getAttribute("aria-expanded"), "false");
  assert.equal(
    await rate.count(),
    0,
    "No rating invitation without enrolment eligibility",
  );
  assert.equal(await question.isVisible(), false);
  const weekly = link("/programme/reflection?session=founding-briefing");
  assert.equal(await weekly.innerText(), "Open form");
  assert.equal(
    await main
      .getByText(previous.title, { exact: true })
      .filter({ visible: true })
      .count(),
    1,
  );
  await weekly.click();
  const submit = main.getByRole("button", { name: "Send reflection" });
  await submit.waitFor();
  assert.equal(await submit.isDisabled(), true);
  const rating = main.getByRole("button", { name: "5", exact: true });
  await rating.click();
  assert.equal(await submit.isEnabled(), true);
  assert.equal(
    await main.getByRole("checkbox").count(),
    0,
    "No callback without a recipient",
  );
  await link("/programme?learning=1").click();
  const guard = page.getByRole("dialog", { name: "Unsaved changes" });
  await guard.getByRole("button", { name: "Keep editing" }).click();
  assert.equal(await submit.isEnabled(), true);
  await link("/programme?learning=1").click();
  await guard.getByRole("button", { name: "Discard changes" }).click();
  await ask.click();
  await question.click();
  const field = main.locator("textarea");
  await field.waitFor();
  await page.waitForFunction(() => document.activeElement?.id === "preClass");
  const box = await field.boundingBox();
  assert.ok(
    box && box.y > 0 && box.y + box.height < 775,
    "question field opens in view",
  );
  await field.fill("Which documents should we prepare?");
  await main.locator('input[type="checkbox"]').last().check();
  await main.locator('form button[type="submit"]').click();
  await main.getByText("Question submitted to the programme team.").waitFor();
  await main
    .getByRole("region", { name: "Pre-class question" })
    .getByRole("link", { name: "Learning", exact: true })
    .click();
  await question.getByText("Submitted", { exact: true }).waitFor();
  assert.equal(await link("/events/executive-networking#network").count(), 0);
  await page.goto("/events/executive-networking#network");
  await title("Executive Networking").waitFor();
  assert.equal(await main.locator("#network form").count(), 0);
  await page.goto("/programme?learning=1");
  await main.getByRole("button", { name: "View submitted answers" }).click();
  await question.waitFor();
  assert.equal(await rate.count(), 0);
  let lessons = [];
  let activities = [
    { ...required, startsAt: at(1), endsAt: at(2), rsvp: null },
    { ...invite, startsAt: at(0.5), endsAt: at(1.5), rsvp: null },
  ];
  await page.route("**/api/v1/programme/sessions", (route) =>
    route.fulfill({ json: lessons }),
  );
  let failEvents = false;
  await page.route("**/api/v1/community/events", (route) =>
    route.fulfill(
      failEvents ? { status: 503, json: {} } : { json: activities },
    ),
  );
  await page.goto("/home");
  await title(required.title).waitFor();
  await main.getByText("Required · Confirm attendance").waitFor();
  assert.equal(await main.getByText("Roundtable agenda").count(), 0);
  await shot("only-required");
  await link("/events?pending=1").click();
  await title("Events").waitFor();
  await link("/events/" + invite.id).waitFor();
  assert.equal(await link("/events/" + required.id).count(), 0);
  await link("/events/" + invite.id).click();
  await title(invite.title).waitFor();
  await link("/events?pending=1").click();
  await link("/home").click();
  await title(required.title).waitFor();
  await page.goto("/programme");
  await link("/events/" + required.id)
    .getByText("Required · Confirm attendance")
    .waitFor();
  assert.equal(await link("/events/" + invite.id).count(), 0);

  activities = [];
  await page.goto("/home");
  await title("No upcoming appointments").waitFor();
  assert.equal(
    await link("/programme?period=past").count(),
    0,
    "No link to an empty archive",
  );
  await link("/programme/documents").waitFor();
  await link("/account/card").waitFor();
  await link("/chats/rm-concierge").waitFor();
  assert.equal(
    await main.getByRole("button", { name: "Add to calendar" }).count(),
    0,
  );
  await page.goto("/programme?learning=1");
  await link("/programme/documents").waitFor();
  assert.equal(await main.getByText("No weekly reflection due.").count(), 0);
  assert.equal(
    await main.locator('a[href^="/programme/reflection"]').count(),
    0,
  );
  await link("/programme/attendance").waitFor();
  assert.equal(await ask.count(), 0);
  assert.equal(await rate.count(), 0);
  const draft = {
    ...previous,
    id: "due-first",
    title: "Earlier deadline",
    reflectionStatus: "draft",
    reflectionClosesAt: at(1),
  };
  const later = {
    ...previous,
    id: "due-later",
    title: "Recent session",
    startsAt: at(-24),
    endsAt: at(-22),
    reflectionStatus: "pending",
    reflectionClosesAt: at(120),
  };
  lessons = [
    later,
    { ...draft, id: "expired", reflectionClosesAt: at(-1) },
    draft,
  ];
  await page.goto("/home");
  await link("/programme/reflection?session=due-first")
    .getByText("Continue draft")
    .waitFor();
  await main.getByText("2 remaining").waitFor();
  await page.goto("/programme?learning=1");
  await link("/programme/reflection?session=due-first").waitFor();
  assert.deepEqual(
    await main
      .locator('a[href^="/programme/reflection?session="]')
      .evaluateAll((rows) => rows.map((el) => el.search)),
    ["?session=due-first", "?session=due-later"],
  );

  lessons = Array.from({ length: 9 }, (_, i) => ({
    ...classRow,
    id: i === 8 ? classRow.id : "sample-" + i,
    title: i === 8 ? classRow.title : "Class " + (i + 1),
    startsAt: at((i + 1) * 48),
    endsAt: at((i + 1) * 48 + 2),
  }));
  activities = [
    { ...required, startsAt: at(240), endsAt: at(242), rsvp: null },
  ];
  failEvents = true;
  await page.goto("/home");
  await title("Class 1").waitFor();
  await main.getByText(/Only some appointments loaded/).waitFor();
  failEvents = false;
  await main.getByRole("button", { name: "Try again" }).click();
  await title("Class 1").waitFor();
  await link("/events/" + required.id)
    .getByText("Required · Confirm attendance")
    .waitFor();
  assert.equal(
    await main.locator('a[href^="/programme/sessions/"]').count(),
    4,
  );
  activities = [];
  await page.goto("/programme");
  const more = main.getByRole("button", { name: "Show 6 more appointments" });
  await more.waitFor();
  const displayed = main.locator('a[href^="/programme/sessions/"]:visible');
  assert.equal(await displayed.count(), 3);
  await shot("nine-classes");
  await more.click();
  await displayed.nth(8).waitFor();
  assert.equal(await displayed.count(), 9);
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  const scrolled = await page.evaluate(() => scrollY);
  assert.ok(scrolled > 100);
  await link("/programme/sessions/programme-roundtable").click();
  await title(classRow.title).waitFor();
  await link("/programme").click();
  await link("/programme/sessions/programme-roundtable").waitFor();
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 3, scrolled);
  await main.getByRole("button", { name: "Show fewer appointments" }).click();
  await more.waitFor();

  let fixture = group;
  await page.route("**/api/v1/community/group", (route) =>
    route.fulfill({ json: fixture }),
  );
  await page.goto("/group");
  const board = main.getByRole("list", { name: "Cohort rank" });
  const top = board.locator("li");
  await top.first().waitFor();
  const podium = await top.evaluateAll((rows) =>
    rows.slice(0, 3).map((row) => {
      const { x, y } = row.getBoundingClientRect();
      return { x, y };
    }),
  );
  const [first, second, third] = podium;
  assert.ok(
    second.x < first.x &&
      first.x < third.x &&
      first.y < second.y &&
      second.y < third.y,
    "podium arranged 2-1-3",
  );
  const setScore = async (score, teams = group.leaderboard) => {
    fixture = {
      ...group,
      leaderboard: teams.map((row) =>
        row.groupId === group.id ? { ...row, score } : row,
      ),
    };
    await page.reload();
    await board.locator('[aria-current="true"]').waitFor();
  };
  const ranks = () => top.evaluateAll((rows) => rows.map((row) => row.value));
  const showAll = main.getByRole("button", { name: "View all 10 groups" });
  assert.deepEqual(await ranks(), [1, 2, 3]);
  await showAll.waitFor();
  await setScore(82);
  await main.getByText("3 points to tie #3").waitFor();
  assert.equal(
    await board.locator('[aria-current="true"]').getAttribute("value"),
    "4",
  );
  await shot("fourth-place");
  await setScore(60);
  await main.getByText("Your group · #10 of 10").waitFor();
  assert.deepEqual(await ranks(), [1, 2, 3, 10]);
  await shot("last-place");
  await showAll.click();
  assert.deepEqual(await ranks(), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.equal(await top.last().getAttribute("aria-current"), "true");
  await shot("ten-teams");
  await main.getByRole("button", { name: "Show less" }).click();
  assert.equal(await showAll.getAttribute("aria-expanded"), "false");
  assert.deepEqual(await ranks(), [1, 2, 3, 10]);
  await setScore(92, group.leaderboard.slice(0, 4));
  assert.deepEqual(await ranks(), [1, 1, 3, 4]);
  assert.equal(await board.getAttribute("data-podium"), "false");
  fixture = { ...group, rankingStatus: "pending" };
  await page.reload();
  await main.getByRole("link", { name: "Group chat" }).waitFor();
  assert.equal(
    await main
      .getByText("Rankings will appear when scores are published.")
      .count(),
    0,
  );
  assert.equal(await board.count(), 0);
  fixture = null;
  await page.reload();
  await main.getByText("Your group has not been assigned yet.").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Agenda, priorities, return position, feedback and group ranking checks passed.",
  );
};
