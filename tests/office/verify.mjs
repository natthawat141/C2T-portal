import { strategyChecks } from "./strategy.mjs";
import { timeChecks } from "./times.mjs";
import { handoffChecks } from "./handoff.mjs";
import { lessonChecks } from "./lesson.mjs";
import { gradeChecks } from "./gradebook.mjs";
import { surveyChecks } from "./surveys.mjs";
import { chatChecks } from "./chat.mjs";
import { strict as assert } from "node:assert";
import { sandbox } from "./sandbox.mjs";
await sandbox(async (role, dir) => {
  const boss = await role("root", "c2"),
    executive = await role("exec", "c2");
  const d = await boss.get();
  const e = await executive.get();
  assert.equal(
    e.people.length + e.invites.length + e.surveys.length + e.tasks.length,
    0,
  );
  assert.deepEqual(e.insights.lessons, d.insights.lessons);
  const lesson = d.insights.lessons.filter((x) => x.state === "closed").at(-1);
  const missed = d.invites.filter(
    (x) =>
      x.event === lesson.id &&
      x.rsvp === "yes" &&
      ["absent", "excused"].includes(x.attendance),
  );
  assert.equal(missed.length, lesson.confirmed - lesson.kept);
  const student = d.people.find(
    (x) => missed.some((m) => m.person === x.id) && x.owner && !x.paused,
  );
  assert(student);
  const lead = await role("lead", "c2");
  const data = {
    source: "missed",
    subject: "ยืนยันแผนครั้งต่อไป",
    reason: "ช่วยเช็กตารางเรียน",
    owners: [],
    ids: [student.id],
    ref: lesson.id,
    due: new Date(Date.now() + 86400000).toISOString(),
  };
  const assigned = await lead.cmd("task.assign", data);
  assert.equal(assigned.count, 1);
  const duplicate = await boss.cmd(
    "task.assign",
    { ...data, source: "attendance" },
    201,
    d.version,
  );
  assert.equal(duplicate.count, 0);
  assert.equal(duplicate.skipped.length, 1);
  const owner = d.staff.find((t) => t.id === student.owner);
  const rm = await role(owner.account, "c2", "R");
  const task = (await rm.get()).tasks.find(
    (x) => x.subject === data.subject && x.person === student.id,
  );
  assert(task && task.mine && !task.contact);
  const ref = { id: task.id, revision: task.version };
  await rm.cmd("task.accept", ref);
  await rm.cmd("task.accept", ref, 409);
  const t = (await rm.get()).tasks.find((x) => x.id === task.id);
  assert(t.contact && t.state === "active");
  const other = d.staff.find(
    (s) => s.role === "R" && s.id !== t.owner && s.team === t.team,
  );
  if (other) {
    const rm2 = await role(other.account, "c2", "R");
    assert(!(await rm2.get()).tasks.some((j) => j.id === t.id));
    await lead.cmd("task.move", {
      id: t.id,
      revision: t.version,
      reason: "ส่งต่อคนเข้าเวร",
      due: t.due,
      owner: other.id,
    });
    const offered = (await rm2.get()).tasks.find((j) => j.id === t.id);
    assert(offered.offeredToMe && !offered.contact);
    assert((await rm.get()).tasks.some((j) => j.id === t.id && j.contact));
    await rm2.cmd("task.accept", { id: t.id, revision: offered.version });
    assert(!(await rm.get()).tasks.some((j) => j.id === t.id));
  }
  const current = other ? await role(other.account, "c2", "R") : rm;
  const receipt = (await current.get()).tasks.find((j) => j.id === t.id);
  await current.cmd("task.close", {
    id: t.id,
    revision: receipt.version,
    reason: "สมาชิกยืนยันแล้ว",
  });
  assert.equal(
    (await lead.get()).tasks.find((j) => j.id === t.id).state,
    "done",
  );
  assert.equal(
    (await lead.get()).people.find((m) => m.id === student.id).owner,
    student.owner,
  );
  await boss.cmd("task.assign", { ...data, ids: ["c1-e1"] }, 403);
  console.log(
    "OK · restricted totals, drill-through, assignment, stale work, scope and completion",
  );
  await chatChecks(role);
  await timeChecks(role);
  await surveyChecks(role);
  await gradeChecks(role);
  await strategyChecks(role, dir);
  await lessonChecks(role);
  await handoffChecks(role, dir);
});
