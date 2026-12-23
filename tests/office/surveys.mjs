import { strict as assert } from "node:assert";
export async function surveyChecks(role) {
  const lead = await role("lead"),
    p = await role("programme"),
    d = await role("director"),
    guest = await role("c1-e1"),
    g2 = await role("c1-e5");
  const base = await p.get(),
    e = base.meetings.find(
      (m) =>
        m.state === "published" &&
        !m.mirror &&
        !base.notices.some((n) => n.event === m.id && n.status === "failed"),
    );
  const forms = async (u, id) =>
    (await u.get()).surveys.find((x) => x.id === id);
  const structure = {
    title: "ข้อเสนอแนะรอบก่อนเรียน",
    event: e.id,
    purpose: "ปรับกิจกรรมครั้งถัดไป",
    audience: "all",
    deadline: new Date(Date.now() + 86400000).toISOString(),
    credit: 1,
    questions: [
      { id: "sat", title: "คะแนนความพึงพอใจ", type: "rating", required: true },
      {
        id: "choose",
        title: "ต้องการอะไร",
        type: "multiple",
        choices: "A\nB",
        choicesEn: "A\nB",
        required: true,
      },
      {
        id: "why",
        title: "เหตุผล",
        type: "text",
        required: true,
        depends: "choose",
        equals: "A",
      },
      { id: "date", title: "วันเวลา", type: "datetime" },
    ],
  };
  await lead.cmd("poll.save", structure, 403);
  await p.cmd(
    "poll.save",
    { ...structure, questions: structure.questions.slice().reverse() },
    400,
  );
  const { id } = await p.cmd("poll.save", structure);
  assert.equal(await forms(guest, id), undefined);
  const initial = await forms(p, id);
  assert(initial.plannedCount > 1);
  const state = (status, revision, expected = 201) =>
    p.cmd("poll.state", { id, revision, status }, expected);
  await state("open", 1);
  await state("open", 1, 409);
  assert.equal((await forms(p, id)).recipients, initial.plannedCount);
  const other = (
    await p.cmd("poll.save", {
      ...structure,
      title: "แบบรอบสอง",
      confidential: true,
    })
  ).id;
  await p.cmd("poll.state", { id: other, revision: 1, status: "open" });
  const row = await forms(guest, id);
  assert(row && row.questions.length === 4 && row.eligible.length === 1);
  await guest.cmd(
    "poll.respond",
    { id, values: { sat: ["2"], choose: ["B"], date: ["2026-02-31T09:00"] } },
    400,
  );
  await guest.cmd(
    "poll.respond",
    { id, values: { sat: ["5"], choose: ["A"] } },
    400,
  );
  await guest.cmd(
    "poll.respond",
    { id, values: { sat: ["6"], choose: ["B"] } },
    400,
  );
  const reminder = {
    ids: [guest.id],
    source: "survey",
    ref: id,
    subject: "แจ้งเตือนผู้ยังไม่ตอบ",
    owners: [],
    due: new Date(Date.now() + 3600000).toISOString(),
    reason: "ติดตามก่อนปิดรับ",
  };
  assert.equal((await lead.cmd("task.assign", reminder)).count, 1);
  const request = crypto.randomUUID();
  const given = {
    id,
    values: { sat: ["1"], choose: ["A"], why: ["ความคิดเห็นเฉพาะทีมหลักสูตร"] },
  };
  const needs = (await guest.get()).needs.length;
  await guest.cmd("poll.respond", given, 201, 1, request);
  await guest.cmd("poll.respond", given, 201, 1, request);
  await guest.cmd("poll.respond", given, 409);
  await p.cmd(
    "event.change",
    { event: e.id, cancel: true, reason: "ตรวจการรักษาคำตอบเดิม" },
    400,
  );
  assert.equal((await forms(guest, id)).submitted, true);
  const expired = (await lead.get()).tasks.find(
    (t) => t.ref === id && t.person === guest.id,
  );
  assert.equal(expired.state, "cancelled");
  await lead.cmd(
    "task.reopen",
    {
      id: expired.id,
      revision: expired.version,
      reason: reminder.reason,
      due: reminder.due,
    },
    409,
  );
  console.log(
    "OK · survey response ends the reminder job and prevents a duplicate call",
  );
  assert.equal((await guest.get()).needs.length, needs);
  assert.equal((await forms(p, id)).completed, 1);
  assert.equal(
    (await forms(p, id)).answers[0].values.why[0],
    given.values.why[0],
  );
  assert.equal((await forms(d, id)).answers[0].values, undefined);
  assert(!JSON.stringify(await lead.get()).includes(given.values.why[0]));
  await g2.cmd("poll.respond", {
    id,
    values: { sat: ["2"], choose: ["B"], why: ["hidden"] },
    callback: true,
    request: "ฝากช่วยติดต่อพรุ่งนี้เช้า",
  });
  assert.equal(
    (await forms(p, id)).answers.find((x) => x.person === g2.id).values.why,
    undefined,
  );
  assert(
    (await lead.get()).needs.some(
      (x) => x.description === "ฝากช่วยติดต่อพรุ่งนี้เช้า" && !x.consent,
    ),
  );
  assert((await p.cmd("poll.remind", { id })).count > 0);
  assert.equal((await p.cmd("poll.remind", { id })).count, 0);
  await guest.cmd("poll.respond", {
    ...given,
    id: other,
    callback: true,
    request: "never send",
  });
  assert.equal((await guest.get()).needs.length, needs);
  assert.equal((await forms(guest, other)).submitted, true);
  assert.equal((await forms(guest, other)).credit, 0);
  assert.equal(await forms(lead, other), undefined);
  await p.cmd("poll.state", { id: other, revision: 2, status: "closed" });
  assert.equal((await forms(p, other)).answers.length, 0);
  await state("paused", 2);
  await state("open", 3);
  await state("closed", 4);
  await p.cmd("poll.improve", {
    id,
    revision: 5,
    owner: base.staff.find((x) => x.role === "P").id,
    due: structure.deadline,
    text: "เพิ่มเวลาสนทนา",
  });
  assert.equal((await forms(p, id)).improvement.text, "เพิ่มเวลาสนทนา");
  console.log(
    "OK · survey revisions, participation, branching, confidentiality, reminders, independent callback and curriculum follow-up",
  );
}
