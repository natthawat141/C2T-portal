import { strict as assert } from "node:assert";
export async function chatChecks(role) {
  const guest = await role("c1-e1"),
    other = await role("c1-e5"),
    root = await role("root"),
    admin = await role("programme"),
    tech = await role("tech"),
    director = await role("director");
  const owner = (await guest.get()).people[0].owner;
  const staff = (await root.get()).staff.find((s) => s.id === owner);
  const rm = await role(staff.account, "c1", "R");
  const threads = async (u) => (await u.get()).chat.threads;
  const direct = async (u) =>
    (await threads(u)).find((t) => t.person === guest.id);
  const id = guest.id;
  const count = (await guest.get()).cases.length;
  const latest = await direct(guest);
  const send = {
    person: id,
    last: latest.posts.at(-1)?.id || "",
    text: "สวัสดีครับ อยากปรึกษาสองเรื่อง",
  };
  const request = crypto.randomUUID();
  const result = await guest.cmd("chat.send", send, 201, 1, request);
  const dup = await guest.cmd("chat.send", send, 201, 1, request);
  assert.equal(dup.id, result.id);
  await rm.cmd("chat.send", { ...send, text: "ร่างเก่า" }, 409);
  const inbox = await direct(rm);
  assert.equal(inbox.posts.at(-1).text, send.text);
  assert(inbox.unread > 0);
  await rm.cmd("chat.read", { person: id, last: result.id });
  assert.equal((await direct(rm)).unread, 0);
  await rm.cmd("chat.send", {
    person: id,
    quote: result.id,
    text: "ยินดีช่วยค่ะ",
    last: result.id,
  });
  const reply = await direct(guest);
  assert.equal(reply.posts.at(-1).quote.id, result.id);
  assert.equal(reply.unread, 1);
  assert.equal((await guest.get()).cases.length, count);
  assert(!(await tech.get()).chat && !(await director.get()).chat);
  assert(!(await direct(admin)));
  assert(!(await direct(root)).posts.length);
  await root.cmd("chat.send", send, 403);
  await other.cmd("chat.send", send, 403);
  const opened = ["ขอแผนที่", "สอบถามเรื่องเข้าห้อง"];
  const refs = [];
  for (const subject of opened) {
    const ticket = await rm.cmd("case.create", {
      type: "private",
      person: id,
      origin: result.id,
      subject,
      text: subject,
    });
    refs.push(ticket.id);
  }
  assert.equal(
    (await direct(rm)).posts.find((p) => p.id === result.id).links.length,
    2,
  );
  assert(!(await direct(guest)).posts.find((p) => p.id === result.id).links);
  await rm.cmd("case.reply", {
    id: refs[0],
    text: "บันทึกภายในเฉพาะ RM ทดสอบ",
    internal: true,
  });
  assert(
    !JSON.stringify(await guest.get()).includes("บันทึกภายในเฉพาะ RM ทดสอบ"),
  );
  await rm.cmd("case.close", { id: refs[0], reason: "ทดสอบห้ามปิดก่อนตอบ" }, 400);
  await rm.cmd("case.reply", { id: refs[0], text: "ส่งแผนที่ให้แล้วค่ะ" });
  await rm.cmd("case.close", { id: refs[0], reason: "เรียบร้อย" });
  const cases = (await guest.get()).cases;
  assert.equal(cases.find((x) => x.id === refs[0]).state, "resolved");
  assert.equal(cases.find((x) => x.id === refs[1]).state, "in_progress");
  console.log(
    "OK · T19 · two independent requests in one conversation and private notes withheld",
  );
  const first = (await threads(guest)).find((r) => r.kind === "class");
  assert(first);
  const room = first.id;
  const posted = await admin.cmd("room.send", {
    room,
    text: "จุดนัดพบอยู่ชั้น 2",
    file: {
      data: Buffer.from("89504e470d0a1a0a", "hex").toString("base64"),
      name: "meeting.png",
      mime: "image/png",
    },
  });
  const target = async (u) => (await threads(u)).find((t) => t.id === room);
  const post = (await target(guest)).posts.at(-1);
  assert.equal(post.id, posted.id);
  assert(post.staff);
  assert(!(await target(other)));
  const getFile = (u) =>
    u.client.get(u.path + "/files/" + post.file.id, { headers: u.headers });
  assert((await getFile(guest)).ok());
  assert(!(await getFile(other)).ok());
  await other.cmd("room.send", { room, text: "wrong room" }, 403);
  await admin.cmd("room.participant", {
    room,
    revision: first.revision,
    op: "remove",
    reason: "กำลังตรวจสิทธิ์",
    person: id,
  });
  assert(!(await target(guest)) && !(await getFile(guest)).ok());
  await admin.cmd("room.participant", {
    room,
    revision: first.revision + 1,
    op: "restore",
    reason: "คืนสิทธิ์",
    person: id,
  });
  assert.equal((await target(guest)).posts.length, 0);
  assert(!(await getFile(guest)).ok());
  const circle = (
    await guest.cmd("room.create", { ids: [other.id], name: "ผู้ประกอบการ" })
  ).id;
  const privatePost = await guest.cmd("room.send", {
    room: circle,
    text: "ข้อมูลสำหรับสมาชิกกลุ่มที่เข้าร่วมแล้ว",
  });
  assert(privatePost.id);
  assert(!(await threads(admin)).find((t) => t.id === circle));
  await other.cmd("room.reply", { room: circle, accept: true });
  assert.equal(
    (await threads(other)).find((t) => t.id === circle).posts.length,
    0,
  );
  const flag = await guest.cmd("room.send", {
    room: circle,
    text: "ข้อความที่รายงาน",
  });
  const ticket = await other.cmd("room.report", {
    room: circle,
    message: flag.id,
    reason: "ขอตรวจข้อความ",
  });
  assert.equal((await guest.get()).chat.reports.length, 0);
  const report = (await admin.get()).chat.reports.find(
    (r) => r.id === ticket.id,
  );
  assert(
    report.canReview && report.evidence === "ข้อความที่รายงาน" && !report.from,
  );
  await admin.cmd("room.decide", {
    report: ticket.id,
    version: 1,
    decision: "hide",
    reason: "ไม่เหมาะสม",
  });
  const visible = (await guest.get()).chat.reports.find(
    (r) => r.id === ticket.id,
  );
  assert(visible.canAppeal && visible.reason !== "ขอตรวจข้อความ");
  await guest.cmd("room.appeal", {
    report: ticket.id,
    version: 2,
    reason: "โปรดตรวจใหม่",
  });
  await admin.cmd(
    "room.decide",
    {
      report: ticket.id,
      version: 3,
      decision: "restore",
      reason: "ทบทวนเองไม่ได้",
    },
    403,
  );
  await root.cmd("room.decide", {
    report: ticket.id,
    version: 3,
    decision: "restore",
    reason: "ให้คืนข้อความ",
  });
  assert.equal(
    (await threads(other)).find((t) => t.id === circle).posts.at(-1).hidden,
    false,
  );
  console.log(
    "OK · direct room, consent boundary, concurrent reply, private files, circle invitation and independent moderation",
  );
}
