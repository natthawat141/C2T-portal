import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const editor = await role("programme"),
    root = await role("root"),
    other = await role("root", "c2"),
    lead = await role("lead"),
    rm = await role("rm"),
    member = await role("c1-e1");
  const clock = (minutes) =>
    new Date(Date.now() + minutes * 60000).toISOString();
  const draft = {
    kind: "event",
    title: "เวทีธุรกิจรอบพิเศษ",
    venue: "ห้องสายธาร",
    starts: clock(20),
    ends: clock(100),
    type: "network",
    map: "https://maps.google.com/",
    description: "วงสนทนา",
  };
  const find = async (actor, id) =>
    (await actor.get()).assistantDrafts.find((d) => d.id === id);
  const meeting = async (actor, id) =>
    (await actor.get()).meetings.find((e) => e.id === id);
  const audience = async (event) => {
    const res = await root.client.post(root.path + "/audience", {
      headers: root.headers,
      data: { event, cohorts: ["c1"] },
    });
    assert.equal(res.status(), 201);
    const { fingerprint, rows } = await res.json();
    assert(rows.some((row) => row.id === member.ctx.id));
    return { event, cohorts: ["c1"], ids: [member.ctx.id], fingerprint };
  };
  await rm.cmd("draft.save", draft, 403);
  await member.cmd("draft.save", draft, 403);
  await editor.cmd("draft.save", { ...draft, publish: true }, 400);
  await editor.cmd(
    "draft.save",
    { ...draft, starts: draft.starts.slice(0, 16) },
    400,
  );
  await editor.cmd("draft.save", { ...draft, ends: draft.starts }, 400);
  const request = randomUUID(),
    start = (await editor.get()).version;
  const { id } = await editor.cmd("draft.save", draft, 201, start, request);
  const replay = await editor.cmd("draft.save", draft, 201, start, request);
  assert(replay.duplicate && replay.id === id);
  await editor.cmd("draft.save", draft, 409);
  const first = await find(root, id);
  assert(first && first.by === editor.ctx.name && first.type === draft.type);
  assert.equal((await meeting(editor, id)).state, "draft");
  assert.equal(await meeting(member, id), undefined);
  assert.equal(await find(rm, id), undefined);
  assert.equal(await find(other, id), undefined);
  assert.equal(await find(member, id), undefined);
  assert(!(await member.get()).notices.some((n) => n.event === id));
  await other.cmd(
    "draft.save",
    { ...draft, id, revision: first.revision },
    404,
  );
  await root.cmd(
    "draft.approve",
    { kind: "event", id, revision: first.revision, confirm: true },
    403,
  );
  await root.cmd("event.publish", { event: id, ids: [member.ctx.id] }, 400);
  await root.cmd("draft.delete", { id }, 403);
  const oldAudience = await audience(id);
  const edit = { ...draft, id, revision: first.revision, venue: "ห้องป่าสน" };
  await editor.cmd("draft.save", edit);
  await lead.cmd("draft.save", edit, 409);
  await root.cmd("event.publish", oldAudience, 409);
  assert.equal(await meeting(member, id), undefined);
  assert.equal((await find(root, id)).venue, edit.venue);
  await root.cmd("event.publish", await audience(id));
  assert.equal((await meeting(member, id)).venue, edit.venue);
  assert.equal(
    (await member.get()).notices.filter((n) => n.event === id).length,
    1,
  );
  assert.equal(await find(root, id), undefined);
  await editor.cmd("draft.save", { ...edit, revision: 2 }, 409);
  console.log(
    "OK · event draft only, scoped roles, no invitation before reviewed publication, stale edits and preview rejected",
  );

  const roll = { kind: "attendance", event: id };
  await lead.cmd("draft.save", roll, 403);
  await other.cmd("draft.save", roll, 404);
  const { id: rollId } = await root.cmd("draft.save", roll);
  const proposal = await find(editor, rollId);
  assert.equal(proposal.count, 1);
  assert.equal(await find(lead, rollId), undefined);
  assert.equal((await meeting(member, id)).checkin, "waiting");
  const qr = async () =>
    member.client.post(member.path + "/roll/issue", {
      headers: member.headers,
      data: { event: id },
    });
  assert.equal((await qr()).status(), 400);
  await root.cmd("draft.save", roll, 409);
  const approve = {
    id: rollId,
    kind: "attendance",
    revision: proposal.revision,
    confirm: true,
  };
  await editor.cmd("draft.approve", { ...approve, confirm: false }, 400);
  await editor.cmd("draft.approve", { ...approve, event: id }, 400);
  await member.cmd("draft.approve", approve, 403);
  await other.cmd("draft.approve", approve, 404);
  await root.cmd("draft.save", {
    ...roll,
    id: rollId,
    revision: proposal.revision,
  });
  await editor.cmd("draft.approve", approve, 409);
  assert.equal((await meeting(member, id)).checkin, "waiting");
  const approved = {
    ...approve,
    revision: (await find(editor, rollId)).revision,
  };
  const revision = (await editor.get()).version,
    key = randomUUID();
  await editor.cmd("draft.approve", approved, 201, revision, key);
  assert(
    (await editor.cmd("draft.approve", approved, 201, revision, key)).duplicate,
  );
  await root.cmd("draft.approve", approved, 409);
  assert.equal(await find(root, rollId), undefined);
  assert.equal((await meeting(member, id)).checkin, "open");
  assert.equal((await qr()).status(), 201);
  await root.cmd("attendance.end", { event: id });
  await root.cmd("draft.save", roll, 409);
  console.log(
    "OK · roll stays inactive until staff approval, QR activation, cohort checks, duplicate and stale approval handling",
  );

  const second = { ...draft, title: "งานแก้ด้วยมือ" };
  const { id: secondId } = await editor.cmd("draft.save", second);
  const before = await find(editor, secondId);
  await editor.cmd("event.save", {
    ...second,
    id: secondId,
    target: "all",
    title: "เจ้าหน้าที่ปรับชื่อแล้ว",
  });
  assert.equal(await find(editor, secondId), undefined);
  await root.cmd(
    "draft.save",
    { ...second, id: secondId, revision: before.revision },
    409,
  );
  console.log("OK · a human edit retires the old assistant proposal");
  await root.cmd("event.publish", await audience(secondId));
  const pending = await editor.cmd("draft.save", {
    kind: "attendance",
    event: secondId,
  });
  const initial = await editor.get();
  const notice = initial.assistantDrafts.find((item) => item.id === pending.id);
  assert(notice);
  await root.cmd("grant.revoke", {
    id: editor.ctx.grant,
    reason: "สิ้นสุดหน้าที่ในรุ่นทดสอบ",
  });
  await editor.cmd(
    "draft.approve",
    {
      id: notice.id,
      revision: notice.revision,
      kind: "attendance",
      confirm: true,
    },
    403,
    initial.version,
  );
  await editor.cmd("draft.save", draft, 403, start, request);
  assert.equal((await meeting(member, secondId)).checkin, "waiting");
  await root.cmd("attendance.open", { event: secondId });
  assert.equal(await find(root, notice.id), undefined);
  await root.cmd(
    "draft.approve",
    {
      id: notice.id,
      revision: notice.revision,
      kind: "attendance",
      confirm: true,
    },
    409,
  );
  console.log(
    "OK · revoked grant blocks approval and receipt replay, manual opening retires the proposal",
  );
});
