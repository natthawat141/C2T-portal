import assert from "node:assert/strict";
import { join, basename } from "node:path";

export async function handoffChecks(role, dir) {
  const p = await role("programme"),
    admin = await role("root"),
    tech = await role("tech"),
    lead = await role("lead"),
    other = await role("c1-e5"),
    g = await role("c1-e1"),
    rm = await role("rm"),
    sub = await role("rm2");
  const data = await p.get();
  const start = data.people.find((x) => x.id === g.id);
  const swap = data.people.find((x) => x.id === other.id);
  assert(
    swap.liveGroup && start.liveGroup && swap.liveGroup !== start.liveGroup,
  );
  const roomA = "class." + start.liveGroup,
    roomB = "class." + swap.liveGroup;
  const getRoom = async (who, room) =>
    (await who.get()).chat.threads.find((x) => x.id === room);
  const fileOf = (u, id) =>
    u.client.get(u.path + "/files/" + id, { headers: u.headers });
  const file = {
    data: Buffer.from("89504e470d0a1a0a", "hex").toString("base64"),
    mime: "image/png",
    name: "group.png",
  };
  const attachment = await p.cmd("room.send", {
    room: roomA,
    text: "ห้องเดิม",
    file,
  });
  const note = (await getRoom(g, roomA)).posts.find(
    (x) => x.id === attachment.id,
  );
  assert((await fileOf(g, note.file.id)).ok());
  const preserved = (await g.get()).invites
    .filter((i) => i.attendance)
    .map((i) => [i.event, i.attendance, i.cohortGroup]);
  const classmates = (await getRoom(p, roomA)).members;
  const blocked = classmates.find((m) =>
    data.people.some((x) => x.id === m.id && x.id !== g.id && !m.removed),
  );
  assert(blocked);
  await p.cmd("room.participant", {
    room: roomA,
    op: "remove",
    person: blocked.id,
    reason: "ระงับระหว่างตรวจสอบ",
    revision: (await getRoom(p, roomA)).revision,
  });
  await p.cmd("group.place", {
    moves: [
      { person: g.id, group: swap.liveGroup },
      { person: other.id, group: start.liveGroup },
    ],
  });
  assert(await getRoom(g, roomA));
  await p.cmd("group.publish", {});
  assert(!(await getRoom(g, roomA)));
  await g.cmd("room.send", { room: roomA, text: "ใช้ลิงก์เก่า" }, 403);
  assert(!(await fileOf(g, note.file.id)).ok());
  assert(
    (await getRoom(p, roomA)).members.find((x) => x.id === blocked.id).removed,
  );
  await p.cmd("room.send", { room: roomB, text: "ยินดีต้อนรับสมาชิกใหม่" });
  assert.equal((await getRoom(g, roomB)).posts.at(-1).text, "ยินดีต้อนรับสมาชิกใหม่");
  assert.deepEqual(
    (await g.get()).invites
      .filter((i) => i.attendance)
      .map((i) => [i.event, i.attendance, i.cohortGroup]),
    preserved,
  );
  console.log(
    "OK · T20 · group changes take effect on publication, revoked room and file access, exclusions retained, old attendance unchanged",
  );

  const reason = "ทดสอบรับช่วงงานในรุ่น";
  const request = await lead.cmd("grant.request", {
    user: "rm2",
    role: "C",
    team: "west",
    language: "zh",
    reason,
    until: new Date(Date.now() + 86400000).toISOString(),
  });
  await tech.cmd("grant.apply", { id: request.id, reason }, 409);
  await admin.cmd("grant.review", { id: request.id, reason, approve: true });
  await admin.cmd("grant.apply", { id: request.id, reason }, 403);
  await tech.cmd("grant.apply", { id: request.id, reason });
  assert((await role("rm2", "c1", "C")).ctx.grant === request.id);
  const sent = await g.cmd("chat.send", {
    person: g.id,
    text: "ไฟล์สำหรับยืนยันการรับช่วง",
    last: (await getRoom(g, "rm." + g.id)).posts.at(-1).id,
    file,
  });
  const latest = (await getRoom(g, "rm." + g.id)).posts.find(
    (x) => x.id === sent.id,
  );
  const notices = async () =>
    (await g.get()).notices.filter((n) => n.type === "assignment").length;
  const count = await notices();
  assert(!(await fileOf(sub, latest.file.id)).ok());
  await lead.cmd("member.cover", {
    ids: [g.id],
    owner: sub.ctx.grant,
    until: new Date(Date.now() + 3600000).toISOString(),
    reason,
  });
  assert.equal(await notices(), count);
  assert((await fileOf(sub, latest.file.id)).ok());
  const before = await sub.get();
  // Advance this one coverage window in the disposable sandbox without sleeping.
  assert(basename(dir).startsWith("c2t-workspace-"));
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dir, ".local/office-review.db"));
  try {
    const result = db
      .prepare(
        "UPDATE OfficeFact SET body=json_set(body, '$.coverageTo', ?) WHERE kind='person' AND item=? AND scope='c1'",
      )
      .run(new Date(Date.now() - 5000).toISOString(), g.id);
    assert.equal(result.changes, 1);
  } finally {
    db.close();
  }
  await sub.cmd(
    "chat.send",
    { person: g.id, last: sent.id, text: "หมดเวลาแล้ว" },
    403,
    before.version,
  );
  assert(!(await fileOf(sub, latest.file.id)).ok());
  assert((await fileOf(rm, latest.file.id)).ok());
  const subject = "โทรยืนยันที่นั่งรอรับช่วง";
  const res = await lead.cmd("task.assign", {
    ids: [g.id],
    owners: [],
    subject,
    reason,
    source: "care",
    due: new Date(Date.now() + 7200000).toISOString(),
  });
  assert.equal(res.count, 1);
  const task = (await rm.get()).tasks.find((t) => t.subject === subject);
  await rm.cmd("task.accept", { id: task.id, revision: task.version });
  await p.cmd("room.manage", {
    room: roomB,
    manager: rm.ctx.grant,
    backup: sub.ctx.grant,
    revision: (await getRoom(p, roomB)).revision,
    reason,
  });
  await tech.cmd("grant.revoke", { id: rm.ctx.grant, reason });
  const updated = await getRoom(p, roomB);
  assert.equal(updated.manager, sub.ctx.grant);
  assert(!updated.backup);
  assert(!(await fileOf(rm, latest.file.id)).ok());
  assert.equal(
    (await lead.get()).tasks.find((t) => t.subject === subject).state,
    "returned",
  );
  assert((await notices()) > count);
  await lead.cmd("member.assign", {
    ids: [g.id],
    owner: sub.ctx.grant,
    reason,
  });
  assert((await fileOf(sub, latest.file.id)).ok());
  assert.equal((await g.get()).people[0].owner, sub.ctx.grant);
  console.log(
    "OK · T18 · separate permission approval, cover expiry denies writes and files, permanent handoff returns jobs and promotes a backup moderator",
  );
}
