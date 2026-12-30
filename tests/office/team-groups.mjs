import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { teamRoomBrowser } from "./team-room-browser.mjs";
import { sandbox } from "./sandbox.mjs";

const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const download = (actor, id) =>
  actor.client.get(actor.path + "/files/" + id, { headers: actor.headers });
async function photoUpload(actor) {
  const upload = await actor.client.post(actor.path + "/media/chat", {
    headers: {
      ...actor.headers,
      "x-c2t-actor": actor.ctx.id,
      "x-c2t-file-name": encodeURIComponent("เอกสาร.png"),
      "content-type": "application/octet-stream",
    },
    data: photo,
  });
  assert.equal(upload.status(), 201, await upload.text());
  return upload.json();
}

await sandbox(async (role) => {
  const [
    root,
    backup,
    lead,
    manager,
    rm,
    west,
    bd,
    otherBd,
    student,
    partner,
    programme,
    other,
  ] = await Promise.all([
    ...[
      "root",
      "root2",
      "lead",
      "manager",
      "rm",
      "rm2",
      "bd",
      "bd2",
      "c1-e1",
      "partner",
      "programme",
    ].map((id) => role(id)),
    role("root", "c2"),
  ]);
  const name = "ประสานงานล่ามหน้างาน";
  const members = [rm.ctx.grant, bd.ctx.grant];
  const group = { name, members };
  for (const blocked of [partner, student, other])
    await blocked.cmd("internal.group", group, 403);
  await root.cmd("internal.group", { name, members: [student.ctx.grant] }, 403);
  await root.cmd(
    "internal.group",
    { name, members: [rm.ctx.grant, rm.ctx.grant] },
    400,
  );
  await manager.cmd("internal.group", { name, members: [west.ctx.grant] }, 403);
  await root.cmd(
    "internal.group",
    { name, members: [manager.ctx.grant, west.ctx.grant] },
    403,
  );
  const request = randomUUID();
  const { id: to } = await root.cmd(
    "internal.group",
    group,
    201,
    undefined,
    request,
  );
  assert.equal(
    (await root.cmd("internal.group", group, 201, undefined, request)).id,
    to,
  );
  await root.cmd("internal.group", group, 409);
  for (const actor of [rm, bd, root]) {
    const channel = (await actor.get()).team.groups.find(
      (group) => group.id === to,
    );
    assert.equal(channel.kind, "private");
    assert.equal(channel.memberCount, 3);
    assert.deepEqual(
      new Set(channel.members),
      new Set([(await root.get()).team.me, ...members]),
    );
  }
  await root.cmd("internal.create", { to, text: "ส่งให้ทุกคน" }, 403);
  await root.cmd(
    "internal.send",
    { to, caseId: "c1-t0", text: "ไม่แชร์เคสในกลุ่ม" },
    403,
  );
  await root.cmd("internal.send", { to, stickerId: "unknown" }, 400);
  await root.cmd("internal.send", { to, text: "  " }, 400);
  const image = await photoUpload(root);
  await rm.cmd("internal.send", { to, file: image }, 403);
  const posted = await root.cmd("internal.send", { to, file: image });
  const find = async (actor, id) =>
    (await actor.get()).team.messages.find((row) => row.id === id);
  const received = await find(bd, posted.id);
  assert.equal(received.file.id, image.uploadId);
  assert.equal(received.text, "");
  assert.equal(received.audience, undefined);
  assert.equal(received.receipts, undefined);
  for (const actor of [root, rm, bd])
    assert.deepEqual(
      await (await download(actor, image.uploadId)).body(),
      photo,
    );
  for (const actor of [
    backup,
    lead,
    manager,
    west,
    otherBd,
    student,
    partner,
    other,
  ]) {
    assert(!JSON.stringify(await actor.get()).includes(name));
    assert(!(await download(actor, image.uploadId)).ok());
    await actor.cmd("internal.send", { to, text: "ห้องคนอื่น" }, 403);
    await actor.cmd("internal.read", { ids: [posted.id] }, 403);
  }
  assert.equal((await rm.get()).team.unread, 1);
  await root.cmd("internal.read", { ids: [posted.id] }, 403);
  await rm.cmd("internal.read", { ids: [posted.id] });
  await rm.cmd("internal.read", { ids: [posted.id] });
  assert.equal((await rm.get()).team.unread, 0);
  assert.equal((await bd.get()).team.unread, 1);
  assert.equal((await find(root, posted.id)).readCount, 1);
  await bd.cmd("internal.read", { ids: [posted.id] });
  assert.equal((await find(root, posted.id)).readCount, 2);
  assert.equal((await find(root, posted.id)).recipientCount, 2);
  const sticker = await bd.cmd("internal.send", { to, stickerId: "thanks" });
  assert.equal((await find(rm, sticker.id)).stickerId, "thanks");
  const direct = await rm.cmd("internal.send", {
    to: bd.ctx.grant,
    file: await photoUpload(rm),
  });
  const directImage = (await find(bd, direct.id)).file;
  assert.deepEqual(await (await download(bd, directImage.id)).body(), photo);
  assert.equal((await download(root, directImage.id)).status(), 403);
  await bd.cmd("internal.read", { ids: [direct.id] });
  assert((await find(rm, direct.id)).read);
  const broad = await west.cmd("internal.send", {
    to: "staff:all",
    text: "จุดรับส่งฝั่งตะวันตก",
  });
  assert.equal((await find(manager, broad.id)).from, "staff:author");
  assert(
    !(await manager.get()).team.peers.some((p) => p.id === west.ctx.grant),
  );
  assert.equal((await find(manager, broad.id)).text, "จุดรับส่งฝั่งตะวันตก");
  assert.equal(await find(other, broad.id), undefined);
  assert(!JSON.stringify(await student.get()).includes("จุดรับส่งฝั่งตะวันตก"));
  console.log(
    "OK · cohort and private staff groups, grant boundaries, message receipts, stickers, protected media",
  );

  const staffJob = await root.cmd("internal.create", {
    to: bd.ctx.grant,
    text: "สรุปกำหนดการต้อนรับ",
  });
  const move = { id: staffJob.id, state: "pending", next: "doing" };
  await otherBd.cmd("internal.move", move, 403);
  await bd.cmd("internal.move", move);
  await bd.cmd("internal.move", {
    id: staffJob.id,
    state: "doing",
    next: "done",
    result: "แจ้งทีมเรียบร้อย",
  });
  assert.equal(
    (await root.get()).team.jobs.find((j) => j.id === staffJob.id).result,
    "แจ้งทีมเรียบร้อย",
  );
  assert(
    !(await bd.get()).team.peers.some(
      (p) => p.assignable || p.sharedCases.length,
    ),
  );
  await root.cmd(
    "internal.create",
    { to: bd.ctx.grant, text: "งานส่วนตัว", caseId: "c1-t0" },
    403,
  );
  const draft = await programme.cmd("event.save", {
    title: "เตรียมคาบทดสอบทีม",
    type: "class",
    venue: "อาคารตัวอย่าง",
    target: "all",
    starts: new Date(Date.now() + 86400000).toISOString(),
    ends: new Date(Date.now() + 90000000).toISOString(),
  });
  const event = (await programme.get()).meetings.find((e) => e.id === draft.id);
  const share = { event: event.id, version: event.version };
  await bd.cmd("event.share", share, 403);
  const first = await programme.cmd("event.share", share);
  await root.cmd("event.share", share, 409);
  const copy = await find(bd, first.id);
  assert.equal(copy.to, "staff:all");
  assert.equal(copy.schedule.title, event.title);
  assert(!JSON.stringify(await student.get()).includes(event.title));
  assert(!JSON.stringify(await other.get()).includes(event.title));
  console.log(
    "OK · BD task acceptance and completion, staff-only schedule snapshot without duplicate broadcasts",
  );

  await teamRoomBrowser(event);
  const tech = await role("tech");
  const reason = "ทดสอบผู้รับหลายบทบาท";
  const extra = await lead.cmd("grant.request", {
    user: "rm",
    role: "C",
    team: "main",
    language: "en",
    reason,
    until: new Date(Date.now() + 86400000).toISOString(),
  });
  await root.cmd("grant.review", { id: extra.id, reason, approve: true });
  await tech.cmd("grant.apply", { id: extra.id, reason });
  const secondRole = await role("rm", "c1", "C");
  assert.equal(await find(secondRole, broad.id), undefined);
  assert.equal(await find(secondRole, posted.id), undefined);
  assert(!(await download(secondRole, image.uploadId)).ok());
  await root.cmd(
    "internal.group",
    { name: "เลือกคนซ้ำ", members: [secondRole.ctx.grant, rm.ctx.grant] },
    403,
  );
  const headcount = (await root.get()).team.groups.find(
    (g) => g.kind === "all",
  ).memberCount;
  const followUp = await programme.cmd("event.save", {
    title: "ประกาศภายในถึงหลายบทบาท",
    type: "class",
    venue: "ห้องประชุม",
    target: "all",
    starts: new Date(Date.now() + 172800000).toISOString(),
    ends: new Date(Date.now() + 176400000).toISOString(),
  });
  const nextEvent = (await programme.get()).meetings.find(
    (e) => e.id === followUp.id,
  );
  const repeated = await programme.cmd("event.share", {
    event: nextEvent.id,
    version: nextEvent.version,
  });
  assert.equal(repeated.count, headcount - 1);
  assert.equal(
    (await find(programme, repeated.id)).recipientCount,
    repeated.count,
  );
  const shared = await root.cmd("internal.send", {
    to: "staff:all",
    text: "นัดประชุมทุกราย",
  });
  assert.equal((await find(root, shared.id)).recipientCount, headcount - 1);
  assert.equal((await find(secondRole, shared.id)).readAs, undefined);
  await secondRole.cmd("internal.read", { ids: [shared.id] });
  assert((await find(rm, shared.id)).read);
  await rm.cmd("internal.read", { ids: [shared.id] });
  assert.equal((await find(root, shared.id)).readCount, 1);
  console.log(
    "OK · multi-role staff counted once, no historical or private messages inherited by a new grant",
  );

  await root.cmd("grant.revoke", { id: rm.ctx.grant, reason: "ย้ายทีมทดสอบ" });
  const active = (await bd.get()).team.groups.find((g) => g.id === to);
  assert.equal(active.memberCount, 2);
  assert(!active.members.includes(rm.ctx.grant));
  assert(!(await download(rm, image.uploadId)).ok());
  assert(!(await download(bd, directImage.id)).ok());
  const next = await bd.cmd("internal.send", { to, text: "อัปเดตหลังเปลี่ยนสิทธิ์" });
  assert.equal((await find(bd, next.id)).recipientCount, 1);
  assert.equal((await find(root, next.id)).text, "อัปเดตหลังเปลี่ยนสิทธิ์");
  console.log(
    "OK · revoked grant loses group and media access, remaining members can continue",
  );
}, true);
