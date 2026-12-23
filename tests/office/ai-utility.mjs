// Use disposable, seeded Office data as the source of truth. No paid provider,
// shared accounts or real conversations are needed for the relevance checks.
import assert from "node:assert/strict";
import { sandbox } from "./sandbox.mjs";

const ask = async (actor, question) => {
  const res = await actor.client.post(actor.path + "/mcp", {
    headers: {
      ...actor.headers,
      accept: "application/json, text/event-stream",
      "mcp-protocol-version": "2025-11-25",
    },
    data: {
      jsonrpc: "2.0",
      method: "tools/call",
      id: crypto.randomUUID(),
      params: { name: "ask_workspace", arguments: { question } },
    },
  });
  assert.equal(res.status(), 200, question);
  const reply = (await res.json()).result.structuredContent;
  assert(reply && !reply.model, question);
  for (const row of reply.items)
    assert(!row.view || actor.ctx.pages.includes(row.view), question);
  return reply;
};
const day = (iso, offset = 0) =>
  new Date(Date.parse(iso) + (7 + offset * 24) * 3600000)
    .toISOString()
    .slice(0, 10);

await sandbox(async (role) => {
  const root = await role("root");
  const rm = await role("rm", "c1", "R");
  const exec = await role("exec");
  const data = await root.get();
  const viewer = await exec.get();
  const staff = await rm.get();
  const { assistantTotals } =
    await import("../../apps/api/.local/office-build/src/admin/office/assistant.js");

  const attendance = await ask(root, "แต่ละกิจกรรมคนมาเรียนกี่คน");
  const closed = data.insights.lessons
    .filter((x) => x.state === "closed")
    .reverse();
  assert.equal(attendance.layout, "comparison");
  assert.deepEqual(
    attendance.items.map((i) => [i.event, i.metric, i.tab]),
    closed.map((e) => [
      e.id,
      { value: e.present, total: e.eligible },
      "events",
    ]),
  );
  const mandatory = closed.filter((x) => x.required);
  const present = mandatory.reduce((s, t) => s + t.present, 0);
  const eligible = mandatory.reduce((s, t) => s + t.eligible, 0);
  assert(attendance.summary.includes(present + " จาก " + eligible + " ครั้ง"));
  console.log("OK ·", attendance.summary);

  const survey = await ask(exec, "มีคนตอบแบบสอบถามแค่ไหน");
  const rounds = viewer.insights.responses.filter((x) => x.state === "closed");
  assert(
    rounds.length && viewer.insights.responses.some((x) => x.state === "open"),
  );
  const done = rounds.reduce((s, p) => s + p.completed, 0);
  const sent = rounds.reduce((s, p) => s + p.sent, 0);
  assert(survey.summary.includes(done + " จาก " + sent + " สิทธิ์"));
  assert(
    survey.items.every(
      (i) => i.view === "report" && i.tab === "surveys" && !i.id,
    ),
  );
  const mandatoryOnly = await ask(
    root,
    "สรุปอัตราการเข้าเรียนคาบบังคับ ครั้งไหนมีสัดส่วนน้อยที่สุด",
  );
  assert.deepEqual(
    mandatoryOnly.items.map((x) => x.event),
    mandatory.map((x) => x.id),
  );
  for (const [state, prompt] of [
    ["closed", "สรุปอัตราการตอบแบบสำรวจรอบที่ปิดแล้ว รอบไหนอัตราต่ำสุด"],
    ["open", "แบบสอบถามที่ยังเปิดรับตอบไปเท่าไหร่แล้ว"],
  ]) {
    const filtered = await ask(root, prompt);
    const expected = data.insights.responses.filter((x) => x.state === state);
    assert(expected.length);
    assert.deepEqual(
      filtered.items.map((x) => x.id).sort(),
      expected.map((x) => x.id).sort(),
    );
    assert.equal(
      Object.keys(assistantTotals(filtered)).length,
      expected.filter((x) => x.sent > 0).length + 1,
    );
  }
  const adminSurvey = await ask(root, "สรุปจำนวนคนตอบแบบสำรวจรายกิจกรรม");
  assert(adminSurvey.items.length);
  for (const row of adminSurvey.items) {
    const survey = data.insights.responses.find((p) => p.id === row.id);
    assert.equal(row.view, "surveys");
    assert.deepEqual(row.metric, {
      value: survey.completed,
      total: survey.sent,
    });
  }
  console.log("OK ·", survey.summary);

  const team = await ask(root, "ใครมีงานเกินนัดบ้างในทีม");
  const open = data.tasks.filter(
    (t) => !["done", "cancelled"].includes(t.state),
  );
  const late = open.filter((t) => t.due < data.now);
  assert(
    team.summary.includes(
      "งานเปิด " + open.length + " งาน · เกินนัด " + late.length + " งาน",
    ),
  );
  assert.deepEqual(Object.keys(assistantTotals(team)), ["ภาระงานของทีม"]);
  const jobs = await ask(rm, "วันนี้มีงานไหนที่ต้องทำก่อน");
  const due = staff.tasks
    .filter(
      (t) =>
        t.mine &&
        !["done", "cancelled"].includes(t.state) &&
        day(t.due) === day(staff.now),
    )
    .sort((a, b) => a.due.localeCompare(b.due));
  assert.deepEqual(
    jobs.items.map((i) => i.id),
    due.map((t) => t.id).slice(0, 6),
  );
  console.log("OK ·", team.summary, "· RM", jobs.summary);

  const urgent = await ask(root, "เคสบริการเร่งด่วนมีอะไรบ้าง");
  const critical = data.cases.filter(
    (t) => t.priority === "high" && t.state !== "resolved",
  );
  assert(critical.length);
  assert.deepEqual(
    urgent.items.map((i) => i.id).sort(),
    critical.map((t) => t.id).sort(),
  );
  const overdue = await ask(root, "มีเคสไหนเกินนัดบ้าง");
  assert.equal(overdue.title, "เคสบริการที่ยังเปิด");
  assert.equal(
    overdue.items.length,
    data.cases.filter(
      (t) => t.state !== "resolved" && t.due && t.due < data.now,
    ).length,
  );
  console.log("OK ·", urgent.summary, "·", overdue.summary);

  for (const [question, offset] of [
    ["วันนี้มีเรียนอะไรบ้าง", 0],
    ["พรุ่งนี้มีกิจกรรมอะไรบ้าง กี่โมง", 1],
  ]) {
    const answer = await ask(root, question);
    assert.equal(answer.layout, "schedule");
    const events = data.meetings.filter(
      (t) =>
        t.state === "published" &&
        t.ends > data.now &&
        day(t.starts) === day(data.now, offset),
    );
    assert.deepEqual(
      answer.items.map((x) => x.id).sort(),
      events.map((e) => e.id).sort(),
    );
    console.log("OK ·", answer.summary);
  }

  const member = await role("c1-e1");
  const owner = (await member.get()).people[0].owner;
  const agent = await role(
    data.staff.find((s) => s.id === owner).account,
    "c1",
    "R",
  );
  const selected = (await agent.get()).chat.threads.find(
    (t) => t.person === member.id,
  );
  const transcript = "QA-private-only";
  await member.cmd("chat.send", {
    person: selected.person,
    text: transcript,
    last: selected.posts.at(-1)?.id ?? "",
  });
  const before = (await agent.get()).chat.threads
    .filter((t) => t.kind === "direct" && t.awaiting)
    .sort((a, b) => a.waitingSince.localeCompare(b.waitingSince));
  const waiting = await ask(agent, "มีแชตไหนรอทีมตอบบ้าง");
  assert(waiting.items.some((i) => i.id === selected.id));
  assert.deepEqual(
    waiting.items.map((i) => [i.id, i.view, i.tab]),
    before.slice(0, 6).map((t) => [t.id, "chats", "waiting"]),
  );
  assert(!JSON.stringify(waiting).includes(transcript));
  assert.deepEqual(assistantTotals(waiting), {
    [waiting.title]: waiting.summary,
  });
  assert.deepEqual(
    (await agent.get()).chat.threads.find((t) => t.id === selected.id),
    before.find((t) => t.id === selected.id),
  );
  for (const [actor, q] of [
    [rm, "รุ่น 2 มีคนมาเรียนกี่คน"],
    [rm, "ภาระงานของทีม"],
    [exec, "ใครรอให้ตอบแชทบ้าง"],
  ]) {
    const denied = await ask(actor, q);
    assert(denied.localOnly);
    assert.deepEqual(denied.items, []);
    assert.deepEqual(assistantTotals(denied), {});
  }
  const unrelated = await ask(root, "พรุ่งนี้ฝนตกไหม");
  assert.equal(unrelated.items.length, 0);
  assert.deepEqual(assistantTotals(unrelated), {});
  console.log(
    "OK ·",
    waiting.summary,
    "· preserved unread, scope and conversation privacy",
  );
});
