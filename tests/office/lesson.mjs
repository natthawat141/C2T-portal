import assert from "node:assert/strict";
export async function lessonChecks(role) {
  const { rollups, activityStats } =
    await import("../../apps/api/.local/office-build/src/admin/office/insights.js");
  const roster = [
    ["present", "present", "excused"],
    ["late", "absent", "present", "present"],
    ["present", "absent", "present", "present"],
  ];
  const meetings = roster.map((_, i) => ({
    id: String(i),
    starts: "2026-12-0" + (i + 1),
    state: "done",
    required: true,
    checkin: "closed",
  }));
  const rows = roster.flatMap((m, i) =>
    m.map((attendance, j) => ({
      event: meetings[i].id,
      person: "ABCD"[j],
      attendance,
      rsvp: (i === 0 && j === 2) || (i === 2 && j === 3) ? "pending" : "yes",
    })),
  );
  const polls = meetings.map((m, i) => ({
    event: m.id,
    completed: 2,
    recipients: i === 0 ? 2 : 3,
    status: "closed",
  }));
  const counts = rollups(
    [...meetings, { ...meetings[2], id: "cancelled", state: "cancelled" }],
    rows,
    polls,
  );
  const sum = (f) => counts.reduce((s, x) => s + f(x), 0);
  assert.equal(counts.length, 3);
  assert.deepEqual(
    [
      sum((x) => x.present),
      sum((x) => x.eligible),
      sum((x) => x.survey.count),
      sum((x) => x.survey.base),
    ],
    [8, 11, 6, 8],
  );
  assert.deepEqual([counts[2].kept, counts[2].confirmed], [2, 3]);
  assert.deepEqual(activityStats(counts, rows), {
    learnerCount: 4,
    attended: 4,
    noVisits: 0,
    repeat: 3,
    absentTwice: 1,
  });
  assert.equal(
    rollups([{ ...meetings[0], paperDue: true }], rows, polls)[0].state,
    "review",
  );
  assert.equal(rollups(meetings, rows, [])[0].survey.base, 0);
  console.log(
    "OK · T16, T23 · 8/11 visits, 6/8 responses, 2/3 kept, no fabricated survey base",
  );

  const root = await role("root"),
    p = await role("programme"),
    director = await role("director"),
    guest = await role("c1-e1");
  const base = await p.get();
  const meeting = base.meetings.find(
    (m) =>
      m.state === "published" &&
      base.notices.some((n) => n.status === "failed" && n.event === m.id),
  );
  assert(meeting, "fixture must include failed deliveries");
  const event = meeting.id;
  const original = base.notices.find(
    (n) => n.person === guest.id && n.event === event && n.type === "event",
  );
  assert(original);
  await guest.cmd("member.read", { id: original.id });
  const guestDelivery = (data) =>
    data.invites.find((i) => i.event === event && i.person === guest.id)
      .delivery;
  assert.equal(guestDelivery(await p.get()), "read");
  const clk = (h) => new Date(Date.now() + 3600000 * h).toISOString();
  const venue = "โถงทดสอบ ชั้น 2";
  const move = {
    event,
    starts: clk(120),
    ends: clk(124),
    replyBy: clk(96),
    remindAt: clk(88),
    capacity: 0,
    venue,
    reason: "เปลี่ยนอาคารประชุม",
    reset: true,
  };
  await p.cmd("course.update", { ...base.cohort, state: "alumni" }, 400);
  const changed = await p.cmd("event.change", move);
  const revised = await p.get();
  const announcements = revised.notices.filter(
    (n) => n.type === "change" && n.event === event,
  );
  assert.equal(changed.count, announcements.length);
  const replacement = announcements.find((n) => n.person === guest.id);
  assert(replacement);
  assert.equal(guestDelivery(revised), "sent");
  await guest.cmd("member.read", { id: original.id });
  assert.equal(guestDelivery(await p.get()), "sent");
  await guest.cmd("member.read", { id: replacement.id });
  assert.equal(guestDelivery(await p.get()), "read");
  const bounced = announcements.filter((n) => n.status === "failed");
  assert(announcements.length > bounced.length && bounced.length);
  assert(changed.message.includes("ส่งไม่ถึง " + bounced.length + " คน"));
  assert(bounced.every((n) => n.body.includes(venue)));
  assert(
    !revised.notices.some(
      (n) => n.event === event && n.status === "failed" && n.type === "event",
    ),
  );
  const ok = announcements.find((n) => n.status === "sent");
  await p.cmd("notice.retry", { ids: [ok.id] }, 409);
  await p.cmd("notice.retry", { ids: bounced.map((x) => x.id) });
  await p.cmd("notice.retry", { ids: [bounced[0].id] }, 409);
  const retried = await p.get();
  assert.equal(
    retried.notices.find((n) => n.id === ok.id).attempts,
    ok.attempts,
  );
  for (const n of bounced) {
    const receipt = retried.notices.find((x) => x.id === n.id);
    assert.equal(receipt.status, "sent");
    assert.equal(receipt.attempts, n.attempts + 1);
  }
  assert.equal(
    (await guest.get()).meetings.find((e) => e.id === event).venue,
    venue,
  );
  assert(
    retried.notices.some((n) => n.event === event && n.status === "scheduled"),
  );
  console.log(
    "OK · T24 · changed venue, stale notices retired, retry failed only and latest details visible",
  );
  const mark = { event },
    participants = retried.invites
      .filter((x) => x.event === event)
      .map((x) => x.person);
  await director.cmd("attendance.backup", mark, 403);
  await p.cmd("attendance.backup", mark);
  await p.cmd("attendance.open", mark);
  await p.cmd("event.finish", mark, 400);
  await p.cmd("event.change", move, 400);
  await p.cmd("attendance.mark", {
    event,
    status: "present",
    ids: participants,
  });
  await p.cmd("attendance.end", mark);
  assert.equal(
    (await p.get()).meetings.find((m) => m.id === event).state,
    "published",
  );
  assert.equal(
    (await guest.get()).meetings.find((m) => m.id === event).paperDue,
    undefined,
  );
  await director.cmd(
    "score.prepare",
    { event, rows: [{ person: participants[0] }] },
    400,
  );
  await p.cmd("attendance.reconcile", {
    event,
    reason: "ตรวจจากเอกสารทุกฉบับแล้ว",
  });
  assert(!(await p.get()).meetings.find((m) => m.id === event).paperDue);
  await p.cmd("event.finish", mark);
  const done = await p.get();
  assert.equal(done.meetings.find((m) => m.id === event).state, "done");
  assert(
    !done.notices.some((n) => n.event === event && n.status === "scheduled"),
  );
  const cfg = {
    number: 973,
    label: "รุ่นตรวจรับ",
    course: "รุ่นเปล่าสำหรับทดสอบ",
    capacity: 100,
    starts: clk(3),
    ends: clk(180),
  };
  const made = await root.cmd("course.create", cfg);
  const newer = await role("root", made.id);
  await newer.cmd("course.update", { ...cfg, state: "alumni" });
  const archived = await newer.get();
  assert(!archived.context.actions.includes("attendance.open"));
  assert(archived.context.actions.includes("chat.send"));
  await newer.cmd("event.save", {}, 400);
  await newer.cmd("course.update", { ...cfg, state: "open" });
  assert((await newer.get()).context.actions.includes("attendance.open"));
  console.log(
    "OK · reconciliation holds publication, attendance and event close separately, archived scope is read-only for learning",
  );
}
