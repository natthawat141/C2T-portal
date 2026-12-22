import { strict as assert } from "node:assert";
export async function gradeChecks(role) {
  const dir = await role("director"),
    root = await role("root"),
    member = await role("c1-e1"),
    admin = await role("programme");
  const read = async (r = dir) => (await r.get()).gradebook;
  const sheet = await read();
  assert.equal((await read(member)).transcripts.length, 1);
  assert.equal(await read(admin), undefined);
  const result = (sheet, id) => sheet.transcripts.find((x) => x.person === id);
  const me = result(sheet, member.id);
  assert(me.hold.length > 0);
  const old = me.lessons.find(
    (x) => x.evidence?.credited.length && !x.issue && !x.proposal && !x.release,
  );
  assert(old, "sample history with attendance and survey receipt");
  const event = old.event,
    rows = [{ person: member.id }];
  const one = async (r = dir) =>
    result(await read(r), member.id).lessons.find((x) => x.event === event);
  await admin.cmd("score.prepare", { event, rows }, 403);
  await dir.cmd("grade.certify", { ids: [member.id] }, 400);
  await dir.cmd("score.prepare", { event, rows });
  const draft = (await one()).proposal;
  assert.equal(draft.evidence.extra, 1);
  assert.equal(draft.base, old.evidence.recommended);
  assert(!(await one(member)));
  await dir.cmd("score.publish", { event, rows });
  const released = (await one(member)).release;
  assert.equal(released.evidence.extra, 1);
  assert(!JSON.stringify(released).includes("takeaway"));
  assert(!released.by && !released.reason);
  await dir.cmd("score.revise", {
    event,
    rows: [{ person: member.id, points: 77, bonus: 1, reason: "งานเพิ่มเติม" }],
  });
  assert.deepEqual((await one(member)).release, released);
  await dir.cmd("score.publish", { event, rows });
  assert.equal((await one(member)).release.base, 77);
  const original = await read();
  const groups = original.preview;
  assert.equal(groups.length, 10);
  const hosts = groups
    .slice(0, 2)
    .map((g, i) => ({ group: g.group, share: i ? 60 : 40 }));
  await dir.cmd(
    "score.lesson",
    { event, hosts: [hosts[0]], weight: 1, reason: "จัดร่วม" },
    400,
  );
  await dir.cmd("score.lesson", {
    event,
    hosts,
    weight: 1,
    reason: "จัดงานร่วม",
  });
  const next = await read();
  const matches = next.preview.flatMap((g) =>
    g.events.filter((x) => x.event === event),
  );
  assert.equal(matches.length, 2);
  assert.equal(
    matches.reduce((a, x) => a + x.share, 0),
    100,
  );
  assert(matches.every((e) => e.visitors === matches[0].visitors));
  const approval = { reason: "ตามข้อมูลการเข้าร่วมที่ตรวจแล้ว" };
  await dir.cmd("team.propose", approval);
  await dir.cmd("team.confirm", approval, 403);
  assert(!(await read(member)).board);
  await root.cmd("team.confirm", approval);
  const board = (await read(member)).board;
  assert(board && !board.approvedBy && !board.by && board.rows.length === 10);
  await dir.cmd("team.propose", approval);
  await admin.cmd("attendance.mark", {
    event,
    ids: [member.id],
    status: old.evidence.status === "late" ? "present" : "late",
    reason: "บันทึกเวลาแก้ไขตามหลักฐาน",
  });
  const revised = await read();
  assert(revised.boardChanged && revised.stale);
  await root.cmd("team.confirm", approval, 409);
  assert.equal((await one(member)).release.base, 77);
  assert(result(revised, member.id).hold.includes("รอทบทวน"));
  await dir.cmd(
    "score.policy",
    { ...sheet.policy, reason: "สัดส่วนกลุ่มผิด", visitorWeight: 32 },
    400,
  );
  await dir.cmd("score.policy", {
    ...sheet.policy,
    reason: "ปรับเกณฑ์ตามมติคณะทำงาน",
    late: 65,
  });
  assert.equal((await read()).policy.version, 1);
  console.log(
    "OK · grade evidence, withheld drafts, member scope, course eligibility, host allocation and independent ranking approvals",
  );
}
