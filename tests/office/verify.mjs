import { networkChecks } from "./network.mjs";
import { strategyChecks } from "./strategy.mjs";
import { timeChecks } from "./times.mjs";
import { handoffChecks } from "./handoff.mjs";
import { lessonChecks } from "./lesson.mjs";
import { gradeChecks } from "./gradebook.mjs";
import { surveyChecks } from "./surveys.mjs";
import { chatChecks } from "./chat.mjs";
import { strict as assert } from "node:assert";
import { sandbox } from "./sandbox.mjs";

async function verifyHandoverEvidence(role) {
  const lead = await role("lead"),
    owner = await role("rm"),
    receiver = await role("service"),
    member = await role("c1-e1");
  const subject = "ส่งต่องานพร้อมหลักฐาน",
    offer = "รับช่วงติดตามนัด",
    evidence = "ผลระหว่างรอรับช่วง QA-PRIVATE-REF",
    due = new Date(Date.now() + 86400000).toISOString();
  const task = async (actor) =>
    (await actor.get()).tasks.find((t) => t.subject === subject);
  await lead.cmd("task.assign", {
    source: "care",
    ref: "",
    subject,
    owners: [],
    ids: [member.id],
    due,
    reason: "ตรวจตารางแล้วแจ้งผล",
  });
  const { id, version } = await task(owner);
  await owner.cmd("task.accept", { id, revision: version });
  await lead.cmd("task.move", {
    id,
    owner: receiver.ctx.grant,
    due,
    reason: offer,
    revision: (await task(owner)).version,
  });
  const initial = await task(receiver);
  assert(initial.offeredToMe && !initial.contact);
  await owner.cmd("task.progress", {
    id,
    revision: initial.version,
    reason: evidence,
  });
  const offered = await task(receiver);
  assert.deepEqual(
    offered.history.map((h) => h.reason),
    [offer],
  );
  assert(!JSON.stringify(await receiver.get()).includes(evidence));
  assert.equal((await task(lead)).history.at(-1).reason, evidence);
  await receiver.cmd("task.accept", { id, revision: initial.version }, 409);
  await receiver.cmd("task.accept", { id, revision: offered.version });
  assert.equal(await task(owner), undefined);
  const accepted = await task(receiver);
  assert(accepted.history.some((h) => h.reason === evidence));
  const result = "ติดต่อแล้ว\nอ้างอิง · QA-REF-41";
  await receiver.cmd("task.close", {
    id,
    revision: accepted.version,
    reason: result,
  });
  const review = await lead.get();
  assert.equal(
    review.tasks.find((t) => t.id === id).history.at(-1).reason,
    result,
  );
  assert(
    review.history.some((h) => h.type === "call" && h.text.includes(result)),
  );
  assert(!review.history.some((h) => h.text.includes(evidence)));
  const visible = JSON.stringify(await member.get());
  assert(!visible.includes(evidence) && !visible.includes("QA-REF-41"));
  console.log(
    "OK · evidence stays private until acceptance, closing records CRM history without messaging the member",
  );
}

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
      x.event === lesson.id && x.rsvp === "yes" && x.attendance === "absent",
  );
  assert.equal(missed.length, lesson.missed);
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
  const before = (await rm.get()).tasks.find((x) => x.id === task.id);
  const scopeList = await (await rm.client.get("desk")).json();
  assert(scopeList.some((row) => row.grant === rm.ctx.grant && !!row.course));
  assert(
    scopeList.every(
      (row) => row.count === undefined && row.capacity === undefined,
    ),
  );
  const queue = await (
    await rm.client.get(rm.path + "/personal", { headers: rm.headers })
  ).json();
  assert(queue.some((row) => row.id === task.id));
  assert(
    queue.every((row) => !row.contact && !row.instructions && !row.history),
  );
  assert.equal(
    (
      await executive.client.get(executive.path + "/personal", {
        headers: executive.headers,
      })
    ).status(),
    403,
  );
  const ping = {
    id: task.id,
    revision: before.version,
    reason: "ขอทราบความคืบหน้า",
  };
  await rm.cmd("task.remind", ping, 403);
  await lead.cmd("task.remind", ping);
  const asked = (await rm.get()).tasks.find((x) => x.id === task.id);
  assert.equal(asked.history.at(-1).action, "ขอความคืบหน้า");
  await lead.cmd("task.remind", { ...ping, revision: asked.version }, 409);
  await rm.cmd("task.progress", {
    ...ping,
    revision: asked.version,
    reason: "กำลังตรวจสอบเวลา",
  });
  const t = (await rm.get()).tasks.find((x) => x.id === task.id);
  assert.equal(t.history.at(-1).reason, "กำลังตรวจสอบเวลา");
  assert.equal(t.due, before.due);
  assert.equal(t.accepted, before.accepted);
  console.log(
    "OK · desk projection, personal tasks, private progress and duplicate reminder guard",
  );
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
  const otherAbsence = missed.find(
    (x) =>
      x.person !== student.id &&
      d.people.some((z) => z.id === x.person && z.owner && !z.paused),
  );
  assert(otherAbsence);
  const follow = { ...data, ids: [otherAbsence.person] };
  assert.equal((await lead.cmd("task.assign", follow)).count, 1);
  assert.equal(
    (
      await lead.cmd("task.assign", {
        ...follow,
        source: "care",
        ref: "",
        subject: "สอบถามสิ่งที่ต้องการให้ช่วย",
      })
    ).count,
    1,
  );
  const pending = (await lead.get()).tasks.find(
    (x) => x.person === otherAbsence.person && x.source === "missed",
  );
  const pendingOwner = d.staff.find((t) => t.id === pending.owner);
  const desk = await role(pendingOwner.account, "c2", "R");
  const admin = await role("programme", "c2");
  await admin.cmd("attendance.mark", {
    event: lesson.id,
    ids: follow.ids,
    status: "excused",
    reason: "มีข้อมูลลาเพิ่มเติมจากผู้ประสานงาน",
  });
  await desk.cmd(
    "task.accept",
    { id: pending.id, revision: pending.version },
    409,
  );
  const corrected = await lead.get();
  const ended = corrected.tasks.find((t) => t.id === pending.id);
  assert.equal(ended.state, "cancelled");
  assert(
    corrected.tasks.some(
      (t) =>
        t.person === otherAbsence.person &&
        t.source === "care" &&
        t.state === "pending",
    ),
  );
  assert.equal(
    corrected.insights.lessons.find((x) => x.id === lesson.id).missed,
    lesson.missed - 1,
  );
  assert.equal((await lead.cmd("task.assign", follow)).count, 0);
  await lead.cmd(
    "task.reopen",
    {
      id: pending.id,
      revision: ended.version,
      due: follow.due,
      reason: follow.reason,
    },
    409,
  );
  console.log(
    "OK · approved leave excludes missed RSVP calls, stops the affected task and rejects stale acceptance or reopening",
  );
  await verifyHandoverEvidence(role);
  await chatChecks(role);
  await timeChecks(role);
  await surveyChecks(role);
  await gradeChecks(role);
  await strategyChecks(role, dir);
  await lessonChecks(role);
  await handoffChecks(role, dir);
  await networkChecks(role);
});
