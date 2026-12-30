import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const hours = (h) => new Date(Date.now() + h * 3600_000).toISOString();
const draft = {
  title: "พบทีมโลจิสติกส์ · รอบกิจการข้ามแดน",
  description: "เตรียมคำถามสำหรับวิทยากร",
  starts: hours(60),
  ends: hours(62),
  replyBy: hours(56),
  remindAt: hours(12),
  followUpAt: hours(36),
  venue: "ห้องประชุม 5",
  target: "all",
  type: "class",
};
const button = (page, name) =>
  page.getByRole("button", { name, exact: typeof name === "string" });
const shot = (page, name) =>
  page.screenshot({ path: ".local/qa/event-broadcast/" + name + ".png" });
const fits = async (page) => {
  await page.evaluate(() => document.fonts.ready);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "page overflow",
  );
};
const invite = (data, event, person = "c1-e1") =>
  data.invites.find((i) => i.event === event && i.person === person);
const meeting = (data, event) => data.meetings.find((m) => m.id === event);
const version = async (actor, id) => meeting(await actor.get(), id).version;
const office = (as, view, tail = "") =>
  address + "?as=" + as + "&cohort=c1&view=" + view + tail;

async function exerciseFollowUpRounds({
  staff,
  owner,
  manager,
  body,
  called,
  answered,
}) {
  const event = body.event;
  const [person] = body.ids;
  const before = await manager.get();
  const initial = invite(before, event, person);
  const other = before.invites.find(
    (i) => i.event === event && i.outreach?.canRemind,
  );
  assert(other);
  await manager.cmd("event.remind", { ...body, ids: [other.person] });
  const reminded = invite(await manager.get(), event, other.person).outreach
    .reminder;
  assert(reminded && !reminded.read);
  const details = {
    ...draft,
    event,
    followUpAt: "",
    reason: "เพิ่มจำนวนที่นั่ง",
    capacity: 120,
  };
  await owner.cmd("event.change", { ...details, reset: false });
  const unchanged = await manager.get();
  const kept = invite(unchanged, event, person);
  assert.deepEqual(kept.outreach.chat, initial.outreach.chat);
  assert.equal(invite(unchanged, event, answered).rsvp, "yes");
  assert.deepEqual(
    invite(unchanged, event, other.person).outreach.reminder,
    reminded,
  );
  assert.equal(invite(unchanged, event, called.person).due, called.due);
  assert.equal(
    invite(unchanged, event, called.person).attempts,
    called.attempts,
  );
  for (const id of [person, other.person, called.person]) {
    const i = invite(unchanged, event, id);
    assert(!i.outreach.canRemind && !i.outreach.scheduled);
    await manager.cmd(
      "event.remind",
      { ...body, ids: [id], version: meeting(unchanged, event).version },
      409,
    );
  }
  await staff.goto(
    office("manager", "invitations", "&event=" + event + "&filter=chat"),
  );
  await staff
    .getByText(/ทักแชต · /)
    .first()
    .waitFor();
  await staff.goto(
    office("manager", "invitations", "&event=" + event + "&filter=logged"),
  );
  await staff
    .getByText(/นัดโทรกลับ/)
    .first()
    .waitFor();
  console.log(
    "OK · changing capacity keeps answers, chat, existing reminder, call and callback without repeat outreach",
  );

  await owner.cmd("event.change", {
    ...details,
    reset: true,
    reason: "ขอยืนยันจำนวนที่นั่งอีกครั้ง",
  });
  await owner.cmd("event.change", { ...details, capacity: 125, reset: false });
  const reset = await manager.get();
  for (const id of [person, other.person, called.person, answered]) {
    const i = invite(reset, event, id);
    assert.equal(i.rsvp, "pending");
    assert(i.outreach.canRemind && i.outreach.scheduled === draft.remindAt);
    assert(!i.outreach.chat && !i.outreach.reminder && !i.outreach.loggedBy);
    assert(!i.last && !i.attempts);
  }
  const timeline = (await owner.get()).history.filter(
    (log) => log.event === event,
  );
  assert(
    timeline.some((log) => log.person === person && log.status === "chat"),
  );
  assert(
    timeline.some((log) => log.person === called.person && log.type === "call"),
  );
  body.version = meeting(reset, event).version;
  await manager.cmd("event.remind", body);
  await manager.cmd("event.remind", body, 409);
  console.log(
    "OK · explicit RSVP reset starts one new round, another edit keeps its boundary and the old history",
  );
}

async function exerciseSeries(staff, admin, rm, member) {
  const title = "สัมมนาผู้ประกอบการรายสัปดาห์";
  const { id } = await admin.cmd("event.save", { ...draft, title, repeat: 4 });
  const data = await admin.get();
  const series = meeting(data, id).series;
  const dates = data.meetings
    .filter((m) => m.series === series)
    .sort((a, b) => a.starts.localeCompare(b.starts));
  assert.equal(dates.length, 4);
  const ref = (m) => ({ event: m.id, version: m.version });
  const [first, second, third] = dates;
  const unrelated = data.meetings.find((m) => m.series !== series);
  await admin.cmd(
    "event.share",
    { ...ref(first), occurrences: [ref(first)] },
    400,
  );
  await admin.cmd(
    "event.share",
    { ...ref(first), occurrences: [ref(unrelated)] },
    403,
  );

  await staff.goto(office("programme", "schedule", "&id=" + id));
  await button(staff, "แชร์ร่างทั้งชุด (4 นัด)").click();
  const dialog = staff.getByRole("dialog");
  await dialog.getByText(title, { exact: true }).nth(2).waitFor();
  await button(dialog, "ส่งเข้าห้องเจ้าหน้าที่").click();
  await button(staff, "เปิดห้องทีม").click();
  const card = staff.locator(".team-schedule").filter({ hasText: title });
  await button(card, "เปิดร่างกำหนดการ").nth(2).waitFor();
  await button(card, "ดูอีก 1 นัด").click();
  await button(card, "เปิดร่างกำหนดการ").nth(3).waitFor();
  await card.getByText(/ผู้เรียนไม่เห็นข้อความนี้/).waitFor();
  await fits(staff);
  await shot(staff, "series");

  const posts = (await rm.get()).team.messages.filter(
    (m) => m.schedule?.event === id,
  );
  assert.equal(posts.length, 1);
  const { schedule } = posts[0];
  assert.deepEqual(
    [schedule, ...schedule.occurrences].map((m) => m.start),
    dates.map((m) => m.starts),
  );
  assert(!JSON.stringify(await member.get()).includes(title));
  await admin.cmd("event.share", ref(second), 409);

  await admin.cmd("event.save", {
    ...draft,
    id: second.id,
    title: "รอบใหม่ · สัมมนา",
    venue: "ห้องประชุม 2",
    starts: second.starts,
    ends: second.ends,
  });
  await staff.goto(office("programme", "schedule", "&id=" + second.id));
  await staff.getByText(/ปรับร่างหลังแชร์ฉบับที่/).waitFor();
  const revised = {
    event: second.id,
    version: await version(admin, second.id),
  };
  await admin.cmd(
    "event.share",
    { ...revised, occurrences: [ref(third)] },
    409,
  );
  await admin.cmd("event.share", revised);
  await staff.goto(office("rm", "team", "&tab=chat&owner=staff%3Aall"));
  await card.getByText(/ข้อมูลเปลี่ยนแล้ว/).waitFor();
  assert.equal(await button(card, /เปิด(ร่างกำหนดการ|ฉบับล่าสุด)/).count(), 0);
  await staff.setViewportSize({ width: 390, height: 840 });
  await fits(staff);
  await shot(staff, "series-rm");
  console.log(
    "OK · one internal post for all four dates, no repeat or unrelated drafts, revision clear to RM",
  );
}

await sandbox(async (role) => {
  const owner = await role("root");
  const other = await role("root", "c2");
  const admin = await role("programme");
  const manager = await role("manager");
  const rm = await role("rm");
  const bd = await role("bd");
  const member = await role("c1-e1");
  const guest = await role("c1-e91", "c2");
  const approved = (await owner.get()).people.filter(
    (m) => m.status === "approved",
  );
  const ids = approved.map((m) => m.id);
  const team = new Set(
    approved.filter((m) => m.team === manager.ctx.team).map((m) => m.id),
  );
  assert(team.has(member.id) && !team.has("c1-e3"));
  await admin.cmd("event.save", { ...draft, followUpAt: hours(59) }, 400);
  const { id: event } = await admin.cmd("event.save", draft);
  const v = await version(admin, event);
  await rm.cmd("event.share", { event, version: v }, 403);
  await other.cmd("event.share", { event, version: v }, 404);
  await owner.cmd(
    "event.remind",
    { event, version: v, ids: [member.id], body: "ยังเป็นร่าง" },
    409,
  );

  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const staff = await browser.newPage({
    viewport: { width: 1330, height: 840 },
    reducedMotion: "reduce",
  });
  const phone = await browser.newPage({
    viewport: { width: 375, height: 812 },
    reducedMotion: "reduce",
  });
  const errors = [];
  for (const page of [staff, phone]) {
    page.setDefaultTimeout(11000);
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("response", (r) => {
      if (new URL(r.url()).pathname.startsWith("/api/") && r.status() >= 400)
        errors.push(r.status() + " " + new URL(r.url()).pathname);
    });
  }
  await phone.addInitScript(() => localStorage.setItem("cuw.lang", "th"));
  try {
    await staff.goto(office("programme", "schedule", "&id=" + event));
    await button(staff, "แชร์ร่างในแชตทีม").click();
    await staff.getByRole("dialog").getByText(draft.description).waitFor();
    await shot(staff, "draft");
    await button(staff, "ส่งเข้าห้องเจ้าหน้าที่").click();
    await button(staff, "เปิดห้องทีม").waitFor();
    const shared = (await bd.get()).team.messages.filter(
      (m) => m.schedule?.event === event,
    );
    assert.equal(shared.length, 1);
    assert.equal(shared[0].schedule.venue, draft.venue);
    assert.equal(shared[0].schedule.detail, draft.description);
    assert(!JSON.stringify(await member.get()).includes(draft.title));
    assert(!JSON.stringify(await other.get()).includes(draft.title));
    assert(!meeting(await rm.get(), event));
    await owner.cmd("event.share", { event, version: v }, 409);
    await admin.cmd("event.save", { ...draft, id: event, venue: "ห้องประชุม 6" });
    await owner.cmd("event.share", { event, version: v }, 409);
    await owner.cmd("event.share", {
      event,
      version: await version(owner, event),
    });
    assert.equal(
      (await rm.get()).team.messages.filter((m) => m.schedule?.event === event)
        .length,
      2,
    );
    console.log(
      "OK · staff-only draft, scoped to one cohort and a single share per version",
    );

    await owner.cmd("event.publish", { event, ids });
    await owner.cmd("event.publish", { event, ids }, 409);
    const announced = await member.get();
    assert.equal(meeting(announced, event).followUpAt, undefined);
    assert.equal(invite(announced, event).outreach, undefined);
    assert.equal(announced.notices.filter((n) => n.event === event).length, 1);
    assert(!meeting(await guest.get(), event));
    const one = invite(await manager.get(), event);
    assert.equal(one.status, "later");
    assert.equal(one.due, draft.followUpAt);
    assert.equal(one.outreach.scheduled, draft.remindAt);
    assert(one.outreach.canRemind);
    assert(!invite(await manager.get(), event, "c1-e3"));
    assert(!invite(await rm.get(), event, "c1-e3"));
    const service = await role("service");
    await manager.cmd("call.assign", {
      event,
      ids: ["c1-e2"],
      owner: service.ctx.grant,
    });
    assert.equal(
      invite(await service.get(), event, "c1-e2").due,
      draft.followUpAt,
    );
    const current = await version(owner, event);
    const remind = {
      event,
      version: current,
      ids: [member.id],
      body: "ช่วยยืนยันก่อนวันเรียน",
    };
    await rm.cmd("event.remind", remind, 403);
    await manager.cmd(
      "event.remind",
      { ...remind, ids: [member.id, "c1-e3"] },
      403,
    );
    await manager.cmd(
      "event.remind",
      { ...remind, ids: [member.id, "c2-e1"] },
      403,
    );
    await manager.cmd(
      "event.remind",
      { ...remind, ids: [member.id, member.id] },
      400,
    );
    await other.cmd("event.remind", remind, 404);
    assert.equal(
      (await member.get()).notices.filter((n) => n.event === event).length,
      1,
    );
    console.log(
      "OK · one invitation per member, delayed RM queue, mixed-team and duplicate recipient checks",
    );

    await staff.goto(office("manager", "invitations", "&event=" + event));
    const all = button(staff, /เตือนผู้ยังไม่ตอบ \(/);
    await all.waitFor();
    await fits(staff);
    await shot(staff, "manager");
    await all.click();
    const dialog = staff.getByRole("dialog");
    await dialog.getByRole("textbox").fill(remind.body);
    await button(dialog, "ตรวจรายการ").click();
    const listed = dialog.locator(".preview-people > div");
    assert.equal(await listed.count(), team.size);
    await shot(staff, "confirmation");
    await button(dialog, /ยืนยันส่ง [1-9]/).click();
    await dialog.waitFor({ state: "hidden" });
    await all.waitFor({ state: "hidden" });
    await manager.cmd("event.remind", remind, 409);
    const after = await owner.get();
    const notices = after.notices.filter(
      (n) => n.event === event && n.type === "reminder",
    );
    assert.equal(notices.filter((n) => n.status === "sent").length, team.size);
    assert(
      notices
        .filter((n) => n.status === "sent")
        .every((n) => team.has(n.person)),
    );
    assert(
      notices
        .filter((n) => n.status === "scheduled")
        .every((n) => !team.has(n.person)),
    );
    assert(!invite(after, event).outreach.canRemind);
    assert(invite(after, event, "c1-e3").outreach.canRemind);
    for (const width of [320, 390, 768, 973, 1440]) {
      await staff.setViewportSize({ width, height: 850 });
      await staff
        .getByText(/กดอ่านคำเชิญ/)
        .first()
        .waitFor();
      await fits(staff);
      if (width === 390 || width === 973) await shot(staff, "tracker-" + width);
    }
    console.log(
      "OK · manager previews only team, sends once, replaces this team’s scheduled reminders",
    );

    await phone.goto(new URL("/updates?as=c1-e1", memberAddress).href);
    const latest = phone.locator("article").filter({ hasText: remind.body });
    await button(latest, "เข้าร่วม").waitFor();
    await button(latest, "ไม่เข้าร่วม").waitFor();
    await fits(phone);
    await shot(phone, "member");
    await button(latest, "ไม่เข้าร่วม").click();
    await latest.getByText("แจ้งไม่เข้าร่วมแล้ว").waitFor();
    await phone.reload();
    await latest.getByText("แจ้งไม่เข้าร่วมแล้ว").waitFor();
    const declined = invite(await manager.get(), event);
    assert.equal(declined.rsvp, "no");
    assert.equal(declined.status, "done");
    assert.equal(declined.delivery, "sent", "an answer is not a read receipt");
    await button(latest, "ทำเครื่องหมายว่าอ่านแล้ว").click();
    await latest.getByText("อ่านแล้ว", { exact: true }).waitFor();
    const receipt = invite(await manager.get(), event);
    assert(receipt.outreach.reminder.read);
    assert.equal(receipt.delivery, "sent");
    assert(!receipt.outreach.canRemind);
    console.log(
      "OK · one-tap member decline persists; invite delivery, reminder read and RSVP stay independent",
    );

    await staff.goto(office("manager", "notices"));
    await button(staff, "สร้างประกาศ").click();
    await dialog.getByLabel(/หัวเรื่อง/).fill("ประกาศทีมล่วงหน้า");
    await dialog.getByLabel(/^ข้อความ/).fill("กรุณาตรวจเอกสาร");
    await button(dialog, "ตรวจรายการ").click();
    assert.equal(await listed.count(), team.size);
    await button(dialog, "ยืนยันส่ง").click();
    await dialog.waitFor({ state: "hidden" });
    const mine = (await manager.get()).notices;
    assert.equal(mine.length, team.size);
    assert(mine.every((n) => n.type === "announcement" && team.has(n.person)));
    await button(staff, "เตือนและดูคำตอบ").click();
    await staff.waitForURL(/view=invitations/);
    await manager.cmd(
      "notice.send",
      { ids: ["c1-e3"], title: "ข้ามทีม", body: "ข้ามทีม" },
      403,
    );
    await rm.cmd(
      "notice.send",
      { ids: [member.id], title: "ไม่มีสิทธิ์", body: "ไม่มีสิทธิ์" },
      403,
    );
    const msg = { ids, title: "ประกาศทั้งรุ่น", body: "ข่าวสารทั้งรุ่น" };
    const replay = randomUUID();
    const before = (await owner.get()).version;
    await owner.cmd("notice.send", msg, 201, before, replay);
    await owner.cmd("notice.send", msg, 201, before, replay);
    assert.equal(
      (await member.get()).notices.filter((n) => n.title === msg.title).length,
      1,
    );
    assert(!(await manager.get()).notices.some((n) => n.title === msg.title));
    console.log(
      "OK · general broadcasts by team or cohort, idempotent retry and private manager history",
    );

    const nowEvent = (
      await admin.cmd("event.save", {
        ...draft,
        title: "นัดใหม่ · ทักในแชต",
        followUpAt: "",
      })
    ).id;
    await owner.cmd("event.publish", { event: nowEvent, ids });
    const direct = { person: member.id, text: "สวัสดีเรื่องอื่น" };
    const last = (await rm.get()).chat.threads
      .find((t) => t.kind === "direct" && t.person === member.id)
      .posts.at(-1)?.id;
    const previousChat = await rm.cmd("chat.send", { ...direct, last });
    const contact = invite(await manager.get(), nowEvent);
    assert(contact.outreach.canRemind);
    assert.equal(contact.outreach.scheduled, draft.remindAt);
    const body = {
      event: nowEvent,
      version: await version(owner, nowEvent),
      ids: [member.id],
      body: "เตือนรายคน",
    };
    await rm.cmd("chat.send", {
      ...direct,
      last: previousChat.id,
      text: "ยืนยันเรื่องวันนัด",
      followUpEvent: nowEvent,
      followUpVersion: contact.version,
    });
    const sent = invite(await manager.get(), nowEvent);
    assert.equal(sent.outreach.chat.by, rm.ctx.name);
    assert(!sent.outreach.canRemind);
    assert.equal(sent.outreach.scheduled, undefined);
    assert(!JSON.stringify(sent.outreach).includes("ยืนยันเรื่องวันนัด"));
    await manager.cmd("event.remind", body, 409);
    const call = {
      event: nowEvent,
      person: "c1-e2",
      version: invite(await rm.get(), nowEvent, "c1-e2").version,
    };
    await rm.cmd("call.begin", call);
    await owner.cmd("event.remind", { ...body, ids: [call.person] }, 409);
    await rm.cmd("call.log", {
      ...call,
      outcome: "unavailable",
      rsvp: "pending",
      next: hours(5),
    });
    const called = invite(await manager.get(), nowEvent, call.person);
    assert.equal(called.outreach.loggedBy, rm.ctx.name);
    assert.equal(called.status, "later");
    assert(!called.outreach.canRemind);
    assert.equal(called.outreach.scheduled, undefined);
    await manager.cmd("call.assign", {
      event: nowEvent,
      ids: [call.person],
      owner: service.ctx.grant,
    });
    assert.equal(
      invite(await service.get(), nowEvent, call.person).due,
      called.due,
    );
    const another = await role("c1-e5");
    const otherInvite = invite(await another.get(), nowEvent, another.id);
    await another.cmd("member.rsvp", {
      event: nowEvent,
      version: otherInvite.version,
      choice: "yes",
    });
    assert.equal(
      invite(await owner.get(), nowEvent, another.id).outreach.scheduled,
      undefined,
    );

    await exerciseFollowUpRounds({
      staff,
      owner,
      manager,
      body,
      called,
      answered: another.id,
    });
    await phone.reload();
    const currentInvite = phone
      .locator("article")
      .filter({ hasText: "นัดใหม่ · ทักในแชต" });
    await button(currentInvite, "เข้าร่วม").click();
    await currentInvite.getByText("ยืนยันเข้าร่วมแล้ว").waitFor();
    assert.equal(invite(await rm.get(), nowEvent).rsvp, "yes");
    await owner.cmd("event.remind", body, 409);
    console.log(
      "OK · only event-specific chat counts, live call blocks reminders, RM sees member’s yes",
    );

    const previous = invite(await member.get(), nowEvent).version;
    await owner.cmd("event.change", {
      ...draft,
      event: nowEvent,
      venue: "สถานที่ใหม่",
      capacity: 0,
      reason: "ย้ายสถานที่",
    });
    await member.cmd(
      "member.rsvp",
      { event: nowEvent, version: previous, choice: "no" },
      409,
    );
    await owner.cmd("event.change", {
      event: nowEvent,
      cancel: true,
      reason: "ยกเลิก",
    });
    await owner.cmd(
      "event.remind",
      { ...body, version: await version(owner, nowEvent) },
      409,
    );
    const info = (
      await admin.cmd("event.save", {
        ...draft,
        title: "แจ้งเพื่อทราบ",
        informOnly: true,
      })
    ).id;
    await owner.cmd("event.publish", { event: info, ids });
    await owner.cmd(
      "event.remind",
      { ...body, event: info, version: await version(owner, info) },
      409,
    );
    assert.equal(invite(await member.get(), info).rsvp, "info");
    const nextClass = {
      ...draft,
      starts: hours(0.5),
      ends: hours(1),
      replyBy: hours(0.4),
      remindAt: "",
      followUpAt: "",
      title: "คิวที่ถึงเวลาติดต่อ",
    };
    const pending = await admin.cmd("event.save", {
      ...nextClass,
      starts: hours(0.3),
      replyBy: hours(0.25),
      followUpAt: hours(0.2),
      title: "นัดก่อนหน้า · ยังไม่ต้องโทร",
    });
    const activeEvent = await admin.cmd("event.save", nextClass);
    await owner.cmd("event.publish", { event: pending.id, ids });
    await owner.cmd("event.publish", { event: activeEvent.id, ids });
    for (const view of ["queue", "invitations"]) {
      await staff.goto(office("manager", view));
      await staff
        .locator(".event-picker")
        .getByText(nextClass.title, { exact: true })
        .waitFor();
    }
    await staff.goto(office("manager", "queue", "&event=" + pending.id));
    await staff
      .locator(".event-picker")
      .getByText("นัดก่อนหน้า · ยังไม่ต้องโทร", { exact: true })
      .waitFor();
    console.log(
      "OK · manager lands on a due queue, explicit links still preserve a later callback",
    );
    await exerciseSeries(staff, admin, rm, member);
    assert.deepEqual(errors, []);
    console.log(
      "OK · stale answers, cancelled and informational meetings excluded",
    );
  } catch (error) {
    await Promise.allSettled([
      shot(staff, "staff-error"),
      shot(phone, "member-error"),
    ]);
    throw error;
  } finally {
    await browser.close();
  }
}, true);
