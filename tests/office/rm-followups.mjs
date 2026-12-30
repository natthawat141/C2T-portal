import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { rmFollowUps, workAlerts, workItems } from "@c2t/types/office-work";
import { address, sandbox } from "./sandbox.mjs";
import { checkQueueCallback } from "./queue-callback.mjs";

const output = ".local/qa/rm-followups";
mkdirSync(output, { recursive: true });

// Restrict each scenario to a single real invitation from the disposable snapshot.
function checkEligibility(d, { meeting, people }) {
  const { person, invite } = people[0];
  const fixture = {
    ...d,
    people: [person],
    meetings: [meeting],
    invites: [invite],
  };
  assert.equal(rmFollowUps(fixture)[0].people[0].invite.id, invite.id);
  const now = Date.parse(d.now);
  const changedInvite = (x) => ({ invites: [{ ...invite, ...x }] });
  const changedMeeting = (x) => ({ meetings: [{ ...meeting, ...x }] });
  const changedPerson = (x) => ({ people: [{ ...person, ...x }] });
  const actionsWithout = (key) => ({
    context: {
      ...d.context,
      actions: d.context.actions.filter((a) => a !== key),
    },
  });
  const saved = {
    ...fixture,
    ...changedInvite({ status: "unscheduled", due: "" }),
  };
  const queues = (data) =>
    workItems(data, false).filter(
      (item) => item.to.view === "queue" && item.to.event === meeting.id,
    );
  assert.deepEqual(
    queues(saved).map((item) => [item.to.filter, item.priority]),
    [["unscheduled", 1]],
  );
  assert(!workAlerts(saved).some((alert) => alert.to.view === "queue"));
  const coveredByRoot = {
    ...saved,
    context: {
      ...d.context,
      role: "X",
      grant: "",
      actions: [...d.context.actions, "call.assign"],
    },
    cohort: { ...d.cohort, operationsOwner: "root" },
    invites: [{ ...saved.invites[0], owner: "" }],
  };
  assert.deepEqual(
    queues(coveredByRoot).map((q) => q.to.filter),
    ["unscheduled"],
  );
  assert(
    !queues({
      ...coveredByRoot,
      cohort: { ...d.cohort, operationsOwner: "" },
    }).some((q) => q.to.filter === "unscheduled"),
  );
  for (const changes of [
    { owner: "other" },
    { attendance: "yes" },
    { rsvp: "yes" },
    { shadow: true },
  ])
    assert.deepEqual(
      queues({ ...saved, invites: [{ ...saved.invites[0], ...changes }] }),
      [],
    );
  for (const change of [
    changedInvite({ status: "unscheduled", due: "" }),
    changedInvite({ owner: "" }),
    changedInvite({ owner: "other" }),
    changedInvite({ shadow: true }),
    changedInvite({ attendance: "present" }),
    changedInvite({
      working: {
        mine: false,
        by: "other",
        until: new Date(now + 60000).toISOString(),
      },
    }),
    changedInvite({
      status: "later",
      due: new Date(now + 60000).toISOString(),
    }),
    changedInvite({ status: "hold" }),
    changedInvite({ status: "review" }),
    changedInvite({ due: new Date(now + 60000).toISOString() }),
    changedInvite({ rsvp: "yes" }),
    changedInvite({ rsvp: "no" }),
    changedPerson({ paused: true }),
    changedPerson({ status: "suspended" }),
    changedMeeting({ respond: false }),
    changedMeeting({ state: "cancelled" }),
    changedMeeting({ state: "draft" }),
    changedMeeting({ starts: d.now }),
    changedMeeting({
      starts: new Date(now - 3600000).toISOString(),
      ends: d.now,
    }),
    actionsWithout("call.log"),
    {
      context: {
        ...d.context,
        pages: d.context.pages.filter((p) => p !== "queue"),
      },
    },
    { context: { ...d.context, role: "B" } },
  ]) {
    const candidate = { ...fixture, ...change };
    assert.equal(
      rmFollowUps(candidate).length,
      0,
      "excluded " + Object.keys(change)[0],
    );
    if (change.meetings) {
      assert(
        !workItems(candidate, false).some(
          (item) => item.to.view === "queue" && item.to.event === meeting.id,
        ),
      );
    }
  }
  const afterDeadline = { ...fixture, ...changedMeeting({ replyBy: d.now }) };
  assert.equal(rmFollowUps(afterDeadline).length, 1);
  assert.equal(
    workAlerts({ ...fixture, ...changedMeeting({ starts: d.now }) }).filter(
      (a) => a.to.view === "queue",
    ).length,
    0,
  );
  const noChat = rmFollowUps({ ...fixture, ...actionsWithout("chat.send") });
  assert(!noChat[0].people[0].threadId);
}

await sandbox(async (role) => {
  const rm = await role("rm", "c1", "R");
  const d = await rm.get();
  const [group] = rmFollowUps(d);
  assert.equal(group.meeting.id, "c1-s1");
  checkEligibility(d, group);
  const event = group.meeting.id;
  const alerts = (snapshot) =>
    workAlerts(snapshot).filter(
      (a) =>
        a.to.view === "queue" && a.to.event === event && a.to.filter === "due",
    );
  const before = alerts(d);
  assert.equal(before.length, 1);
  const preview = group.people.slice(0, 3);
  assert.equal(preview.length, 3);
  assert(preview.every((p) => p.invite.attempts > 0));
  const first = preview[0];
  const forChat = preview.find((p) => p.person.id === "c1-e1");
  const answering = preview.find((p) => p.person.id === "c1-e5");
  assert(forChat?.threadId && answering);
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  try {
    const page = await browser.newPage({
      locale: "th-TH",
      timezoneId: "America/Los_Angeles",
      reducedMotion: "reduce",
      viewport: { width: 1440, height: 850 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => {
      console.error(e.message);
      errors.push(e.message);
    });
    let sending = false;
    page.on("request", (request) => {
      if (sending && request.url().endsWith("/actions/chat.send")) return;
      if (
        /\/actions\/(chat.send|member.message|call.message|call.begin|call.log)$/.test(
          new URL(request.url()).pathname,
        )
      )
        errors.push("navigation triggered a send or call");
    });
    const home = (as = "rm") =>
      page.goto(address + "?as=" + as + "&cohort=c1&view=work");
    const panel = page.locator(".rm-followups");
    const contacts = panel.locator(".rm-contact");
    const row = (p) => contacts.filter({ hasText: p.person.name });
    async function shot(name) {
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: output + "/" + name + ".png",
        animations: "disabled",
      });
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " overflow",
      );
      assert(
        await page
          .locator(".rm-followups,.rm-contact")
          .evaluateAll((rows) =>
            rows.every((r) => r.scrollWidth <= r.clientWidth + 1),
          ),
        name + " clipped follow-up",
      );
    }
    async function checkDestination(p, chat) {
      await page.waitForURL(
        ({ searchParams: q }) =>
          q.get("view") === "queue" &&
          q.get("event") === event &&
          q.get("id") === p.invite.id &&
          q.get("filter") === "due" &&
          q.get("recordTab") === (chat ? "chat" : null),
      );
      await page
        .locator(".contact-title")
        .getByRole("heading", { name: p.person.name, exact: true })
        .waitFor();
      if (chat)
        await page
          .getByRole("textbox", { name: "ส่งถึง " + p.person.name, exact: true })
          .waitFor();
      else await page.locator(".contact-page .call-form").waitFor();
    }
    await home();
    await contacts
      .first()
      .waitFor({ timeout: 25000 })
      .catch(async (e) => {
        await shot("failed");
        throw e;
      });
    const picker = panel.getByLabel("เลือกนัดที่ต้องติดตาม");
    assert((await picker.inputValue()).includes(group.meeting.title));
    const secondGroup = rmFollowUps(d)[1];
    await picker.click();
    await page
      .getByRole("option", { name: new RegExp(secondGroup.meeting.title) })
      .click();
    assert((await picker.inputValue()).includes(secondGroup.meeting.title));
    await picker.click();
    await page
      .getByRole("option", { name: new RegExp(group.meeting.title) })
      .click();
    for (const width of [1440, 973, 390, 320]) {
      await page.setViewportSize({ width, height: width < 500 ? 812 : 850 });
      assert.equal(await contacts.count(), 3);
      for (const [i, p] of preview.entries())
        assert((await contacts.nth(i).innerText()).includes(p.person.name));
      await shot("home-" + width);
    }
    await page.setViewportSize({ width: 1440, height: 850 });
    const replyDate = new Date(Date.parse(group.meeting.replyBy) + 7 * 3600000)
      .toISOString()
      .slice(0, 10);
    await page.locator('[data-calendar-date="' + replyDate + '"]').click();
    const deadline = page.locator(
      '.work-calendar-entry[data-id="rsvp:' + event + '"]',
    );
    if (!(await deadline.count()))
      await page.getByRole("button", { name: /^ดูอีก .* รายการ$/ }).click();
    assert((await deadline.innerText()).includes(group.meeting.title));
    await deadline.click();
    await page.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "queue" &&
        q.get("event") === event &&
        q.get("filter") === "due",
    );
    await page.goBack();
    await row(first).waitFor();
    await page.setViewportSize({ width: 320, height: 812 });
    await row(first)
      .getByRole("button", { name: /^เปิดคิวโทร/ })
      .press("Enter");
    await checkDestination(first, false);
    await shot("queue-320");
    await page.goBack();
    await row(forChat).waitFor();
    await page.setViewportSize({ width: 1440, height: 850 });
    await row(forChat).getByRole("button", { name: /^แชต/ }).click();
    await checkDestination(forChat, true);
    await shot("chat-1440");
    const staleUrl = page.url();
    // The sandbox owns the two test accounts and does not contact external recipients.
    const text = "ทดสอบยืนยันกิจกรรมในฐานจำลอง";
    const composer = page.getByRole("textbox", {
      name: "ส่งถึง " + forChat.person.name,
      exact: true,
    });
    await composer.fill(text);
    const response = page.waitForResponse((r) =>
      r.url().endsWith("/actions/chat.send"),
    );
    sending = true;
    await composer.press("Enter");
    const sent = await response;
    sending = false;
    assert.equal(sent.status(), 201);
    const data = sent.request().postDataJSON().data;
    assert.equal(data.followUpEvent, event);
    assert.equal(data.followUpVersion, forChat.invite.version);
    const thread = (await rm.get()).chat.threads.find(
      (t) => t.id === forChat.threadId,
    );
    const last = thread.posts.at(-1);
    assert.equal(last.text, text);
    const retry = { ...data, last: last.id };
    await rm.cmd("chat.send", { ...retry, followUpVersion: undefined }, 400);
    await rm.cmd(
      "chat.send",
      { ...retry, followUpVersion: data.followUpVersion + 1 },
      409,
    );
    await page.goBack();
    await row(answering).waitFor();
    const member = await role(answering.person.id);
    await member.cmd("member.rsvp", {
      event,
      version: answering.invite.version,
      choice: "yes",
    });
    await row(answering).waitFor({ state: "detached", timeout: 15000 });
    await contacts.first().waitFor();
    assert.equal(await row(answering).count(), 0);
    const after = await rm.get();
    const [alert] = alerts(after);
    assert.equal(alert.key, before[0].key);
    assert.equal(alert.version, before[0].version);
    const refreshed = rmFollowUps(after).find((x) => x.meeting.id === event);
    assert.equal(refreshed.people.length, group.people.length - 1);
    assert(!refreshed.people.some((p) => p.person.id === answering.person.id));

    // A stale queue link must not open another person's chat after a handover.
    const lead = await role("lead");
    const service = await role("service");
    await lead.cmd("call.assign", {
      event,
      ids: [forChat.person.id],
      owner: service.ctx.grant,
    });
    await rm.cmd("chat.send", retry, 403);
    const serviceInvite = (await service.get()).invites.find(
      (i) => i.id === forChat.invite.id,
    );
    await service.cmd("call.begin", {
      event,
      person: forChat.person.id,
      version: serviceInvite.version,
    });
    const otherWindow = await role("service");
    await otherWindow.cmd(
      "call.message",
      { event, person: forChat.person.id, text },
      409,
    );
    await page.goto(staleUrl);
    await page.getByText("ไม่พบงานติดตามนี้ในคิวของคุณ", { exact: true }).waitFor();
    assert.equal(
      await page.locator(".contact-title h2,.talk-compose textarea").count(),
      0,
    );
    await home("bd");
    await page.locator(".work-home").waitFor();
    assert.equal(await panel.count(), 0);
    assert.deepEqual(errors, []);
    await checkQueueCallback(role, browser);
    console.log(
      "PASS · RM invitation scope, call and chat links, RSVP, ownership change, BD isolation and responsive Home",
    );
  } finally {
    await browser.close();
  }
}, true);
