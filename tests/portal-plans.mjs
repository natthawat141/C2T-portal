import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { workForms, workKinds, canPlan } from "@c2t/types/office-plans";

export async function checkPlans({
  root,
  rm,
  one,
  two,
  member,
  director,
  r,
  client,
}) {
  const ask = async (actor, question) => {
    const res = await actor.tool("ask_workspace", { question });
    assert(
      res.result?.structuredContent,
      question + " " + JSON.stringify(res.error),
    );
    return res.result.structuredContent;
  };
  const seen = new Set(["course.update", "course.create"]);
  const proposal = async (
    actor,
    kind,
    values = {},
    prompt = "ร่าง " + workForms[kind].title,
  ) => {
    const ret = await ask(actor, prompt);
    assert.equal(ret.plan?.kind, kind, prompt + " " + ret.title);
    return { kind, values: { ...ret.plan.values, ...values } };
  };
  const draft = async (actor, p) => {
    const prev = await actor.load();
    const { id } = await actor.post("plan.save", p);
    const updated = await actor.load();
    assert.equal(updated.version, prev.version);
    assert.equal(updated.workDrafts.find((d) => d.id === id)?.kind, p.kind);
    return { draftId: id, revision: 1, confirm: true };
  };
  const submit = async (actor, kind, values, prompt) => {
    const plan = await proposal(actor, kind, values, prompt);
    const ref = await draft(actor, plan);
    const result = await actor.post(kind, ref);
    assert(!(await actor.load()).workDrafts.some((d) => d.id === ref.draftId));
    seen.add(kind);
    return result;
  };
  const after = (h) => new Date(Date.now() + h * 3600000).toISOString();
  const base = await root.load();
  for (const kind of workKinds.filter((k) => canPlan(base.context, k)))
    await proposal(root, kind);
  for (const prompt of [
    "ตอบแชทสมาชิก",
    "พิมพ์แชตให้ RM",
    "ร่างคำตอบให้สมาชิก",
    "ส่งข้อความหาสมาชิกทั้งรุ่น",
    "reply to this chat",
    "ร่างข้อความตอบกลับ",
    "ส่งแชทในกลุ่ม",
  ]) {
    const response = await ask(root, prompt);
    assert(
      !response.plan && !response.proposal && !response.reviewDrafts,
      prompt,
    );
  }
  assert.deepEqual((await root.load()).workDrafts, []);
  await root.post(
    "plan.save",
    { kind: "chat.send", values: { text: "ห้ามส่ง" } },
    403,
  );
  await root.post(
    "plan.save",
    { kind: "course.create", values: { open: "true" } },
    403,
  );
  const p = await proposal(
    root,
    "member.add",
    {},
    "เพิ่มสมาชิก สมชาย ตัวอย่าง member@c2t.test",
  );
  assert.equal(p.values.name, "สมชาย ตัวอย่าง");
  const ref = await draft(root, p);
  assert.deepEqual((await ask(root, "เผยแพร่")).reviewDrafts, [ref.draftId]);
  assert.equal((await root.load()).people.length, 0);
  const backup = client();
  await root.post("staff.create", {
    name: "สำรอง",
    contact: "backup@c2t.test",
    backup: true,
  });
  await backup.login("backup@c2t.test");
  const path = "cohorts/" + r.cohort + "/assistant/";
  const list = await root.send(path + "history");
  assert.equal(list.threads.length, 20);
  assert(list.more);
  const previous = await root.send(
    path + "history?before=" + list.threads.at(-1).latest,
  );
  assert(
    previous.threads.length &&
      previous.threads[0].latest < list.threads.at(-1).latest,
  );
  assert.deepEqual((await backup.send(path + "history")).threads, []);
  const thread = list.threads[0].thread;
  const query = path + "history?thread=" + thread;
  await backup.send(query, undefined, 403);
  await backup.send(
    path + "follow-up",
    { thread, kind: "course.update", prompt: "เผยแพร่", step: "review" },
    403,
  );
  const original = await root.send(query);
  assert.equal(original.turns.length, 1);
  for (const entry of original.turns) {
    assert(
      !entry.answer.plan &&
        !entry.answer.proposal &&
        !entry.answer.reviewDrafts,
    );
    assert(entry.answer.items.every((item) => !item.view && !item.id));
  }
  assert.deepEqual((await backup.load()).workDrafts, []);
  await backup.post("member.add", ref, 403);
  await root.post("member.add", { ...ref, confirm: false }, 403);
  await root.post("notice.send", ref, 403);
  await root.post("plan.save", { ...ref, ...p });
  await root.post("member.add", ref, 409);
  ref.revision++;
  const token = randomUUID();
  const { id: person } = await root.post("member.add", ref, undefined, token);
  assert((await root.post("member.add", ref, undefined, token)).duplicate);
  await root.post("member.add", ref, 404);
  seen.add("member.add");
  assert.equal((await root.load()).people.length, 1);
  const ids = [person];
  await submit(root, "member.review", { ids });
  await submit(root, "member.edit", {
    person,
    name: "สมชาย ตัวอย่าง",
    company: "C2T QA",
    language: "th",
    contact: "member@c2t.test",
    hours: "",
    reason: "ยืนยันข้อมูล",
  });
  await submit(root, "member.access", { ids, via: "โทรศัพท์" });
  await member.login("member@c2t.test", "member");
  await member.send(path + "history", undefined, 403);
  await member.send(query, undefined, 403);
  assert.deepEqual((await member.load()).workDrafts, []);
  await member.post("plan.save", p, 403);
  const staff = async (actor, name, role) => {
    await submit(root, "staff.create", {
      name,
      contact: name + "@c2t.test",
      role,
    });
    const a = await actor.login(name + "@c2t.test");
    assert.equal(a.role, role);
    return a;
  };
  const lead = await staff(rm, "care", "R"),
    bd = await staff(one, "one", "B");
  await staff(two, "two", "B");
  await staff(director, "director", "D");
  for (const who of [rm, one, two, director]) {
    const d = await who.load();
    assert(!(await ask(who, "สร้างหลักสูตร c2t รุ่นที่ 3 ให้หน่อย")).plan);
    for (const k of workKinds.filter((k) => canPlan(d.context, k)))
      await proposal(who, k);
  }
  const guideline = (await root.load()).knowledge;
  const direction = "ติดตามงานที่ยังไม่มีผู้รับก่อนเปิดรุ่น QA-C2T";
  const publication = {
    revision: guideline.revision,
    sections: { ...guideline.sections, direction },
  };
  await rm.post("knowledge.publish", publication, 403);
  await root.post("knowledge.publish", publication);
  await root.post("knowledge.publish", publication, 409);
  assert.equal((await one.load()).knowledge.sections.direction, direction);
  assert((await ask(rm, "ทิศทางทีมตอนนี้")).summary.includes(direction));
  assert((await ask(one, "ตอนนี้งานเราไปถึงไหนแล้ว")).localOnly);
  console.log(
    "PostgreSQL · published guidance visible to BD and RM, stale revision and RM write refused",
  );
  await one.post("plan.save", { kind: "deal.income", values: {} }, 403);
  await backup.post("plan.save", { kind: "score.publish", values: {} }, 403);
  await submit(root, "member.assign", { ids, owner: lead.grant });
  await submit(rm, "member.note", { person, text: "สนใจการส่งออก" });
  await submit(rm, "case.create", {
    person,
    subject: "เปลี่ยนกำหนดการ",
    text: "สอบถามสถานที่",
  });
  await submit(root, "task.assign", {
    ids,
    owners: [lead.grant],
    subject: "โทรหาสมาชิก",
    reason: "ยืนยันการนัดหมาย",
    due: after(2),
  });
  const task = (await rm.load()).tasks.find(
    (t) => t.subject === "โทรหาสมาชิก",
  ).id;
  await submit(root, "task.remind", { task, reason: "ขอข้อมูลเพิ่ม" });
  await submit(rm, "task.accept", { task });
  await submit(rm, "task.progress", { task, reason: "รอติดต่อ" });
  await submit(rm, "task.defer", { task, reason: "นัดโทรกลับ", due: after(5) });
  await submit(rm, "task.close", { task, reason: "ยืนยันแล้ว" });
  await submit(root, "task.reopen", { task, reason: "นัดใหม่", due: after(5) });
  await submit(root, "task.move", {
    task,
    owner: lead.grant,
    reason: "ส่งกลับให้ RM",
    due: after(5),
  });
  await submit(rm, "task.return", { task, reason: "ฝากทีมดูแล" });
  const { id: need } = await submit(rm, "need.create", {
    person,
    subject: "ส่งออก",
    description: "เฉพาะ RM",
    due: after(24),
  });
  await submit(rm, "need.update", { need, bd: bd.id, text: "ต้องการส่งออก" });
  const handoff = await draft(rm, await proposal(rm, "need.refer", { need }));
  await rm.post("need.refer", handoff, 409);
  assert.equal((await one.load()).deals.length, 0);
  await member.post("member.consent", { id: need, consent: true });
  const { id: deal } = await rm.post("need.refer", handoff);
  const seenDeal = await one.tool("active_deals");
  const report = path + "history?thread=" + seenDeal.result._meta.thread;
  await two.send(report, undefined, 403);
  assert((await one.send(report)).turns[0].answer.items.length);
  console.log(
    "Assistant history account, member and assigned BD isolation and paging verified",
  );
  seen.add("need.refer");
  await two.post("plan.save", { kind: "deal.work", values: { deal } }, 403);
  const work = await draft(
    one,
    await proposal(one, "deal.work", {
      deal,
      stage: "returned",
      text: "ต้องการรายละเอียด",
    }),
  );
  assert.equal((await two.load()).workDrafts.length, 0);
  await two.post("deal.work", work, 403);
  await one.post("deal.work", work);
  await submit(rm, "deal.more", { deal, text: "ขอข้อมูลคู่ค้า", due: after(12) });
  await submit(one, "deal.work", {
    deal,
    stage: "won",
    text: "ตกลง",
    value: "210000",
  });
  await submit(root, "deal.income", {
    deal,
    income: "3500",
    evidence: "ใบเสร็จทดสอบ",
  });
  assert.equal((await root.load()).deals[0].income, 3500);
  for (const [source, via] of [
    ["โทรศัพท์", "call"],
    ["แชต", "chat"],
  ]) {
    const offline = (
      await submit(rm, "need.create", {
        person,
        subject: "ขอพบผู้ดูแลทาง" + source,
        description: "สอบถาม",
        due: after(6),
      })
    ).id;
    const link = await proposal(
      rm,
      "need.refer",
      { need: offline, text: "ให้ติดต่อ", bd: bd.id },
      "ส่งต่อให้ BD สมาชิกอนุญาตทาง" + source,
    );
    assert.equal(link.values.via, via);
    const pending = await draft(rm, link);
    await rm.post("need.refer", pending, 403);
    await rm.post("need.refer", { ...pending, confirmPermission: true });
    assert(
      (await one.load()).deals.some((d) => d.topic === "ขอพบผู้ดูแลทาง" + source),
    );
  }
  console.log(
    "Private drafts, revisions, no replay, handoff with consent, BD separation and income verified",
  );
  await submit(root, "group.save", { name: "กลุ่มหนึ่ง", limit: "25" });
  const group = (await root.load()).teams[0].id;
  await submit(root, "group.place", { ids, group });
  await submit(root, "group.publish", {});
  await submit(root, "card.issue", { ids });
  await submit(root, "card.revoke", { ids, reason: "บัตรหาย" });
  await submit(
    root,
    "notice.send",
    {},
    "สร้างประกาศ “กำหนดการ” “พบกันพรุ่งนี้” ทั้งรุ่น",
  );
  assert((await member.load()).notices.some((n) => n.title === "กำหนดการ"));
  await submit(root, "course.features", { scoreMode: "end" });
  const { id: event } = await root.post("event.save", {
    title: "รอบเช้า",
    venue: "กรุงเทพฯ",
    type: "class",
    target: "all",
    required: true,
    starts: after(3),
    ends: after(5),
  });
  const audience = { event, cohorts: [r.cohort] };
  const { fingerprint } = await root.send(
    "cohorts/" + r.cohort + "/audience",
    audience,
  );
  await root.post("event.publish", { ...audience, fingerprint, ids });
  await submit(root, "event.change", {
    event,
    venue: "ห้อง A",
    capacity: "25",
    starts: after(4),
    ends: after(6),
    reason: "เปลี่ยนห้อง",
  });
  assert.equal((await member.load()).meetings[0].venue, "ห้อง A");
  await root.post("attendance.open", { event });
  await submit(root, "attendance.mark", {
    event,
    ids,
    status: "present",
    reason: "มาเรียน",
  });
  await submit(root, "attendance.end", { event });
  await submit(
    root,
    "poll.save",
    { event },
    "สร้างแบบสำรวจ “การส่งออก” “คุณสนใจเรื่องอะไร”",
  );
  const poll = (await member.load()).surveys.find(
    (x) => x.title === "การส่งออก",
  );
  assert(poll);
  await submit(root, "poll.remind", { poll: poll.id });
  await submit(root, "poll.state", { poll: poll.id, state: "closed" });
  await submit(root, "score.prepare", { event, ids });
  await submit(director, "score.save", {
    event,
    person,
    points: "94",
    bonus: "0",
    reason: "ตรวจผลแล้ว",
    assessor: "ผู้บริหาร",
  });
  await submit(director, "score.publish", { event, ids });
  assert.equal((await member.load()).marks.length, 0);
  await submit(director, "score.release", {});
  assert.equal((await member.load()).marks.length, 1);
  const cert = await draft(
    root,
    await proposal(root, "certificate.issue", { ids }),
  );
  await root.post("certificate.issue", cert, 400);
  await root.post("plan.discard", cert);
  await submit(root, "event.finish", { event });
  await submit(director, "grade.certify", { ids });
  await submit(root, "certificate.issue", { ids });
  const config = {
    title: "รอบเสริม",
    venue: "ห้องประชุม",
    starts: after(30),
    ends: after(32),
    type: "event",
    target: "all",
  };
  const added = (await root.post("event.save", config)).id;
  const extraAudience = { event: added, cohorts: [r.cohort] };
  const check = await root.send(
    "cohorts/" + r.cohort + "/audience",
    extraAudience,
  );
  await root.post("event.publish", {
    ...extraAudience,
    fingerprint: check.fingerprint,
    ids,
  });
  const extra = (
    await root.post("member.add", {
      people: [{ name: "เพิ่มใหม่", contact: "extra@c2t.test", language: "th" }],
    })
  ).id;
  await root.post("member.review", { id: extra, status: "approved" });
  await submit(root, "event.roster", { event: added, ids: [extra] });
  assert.deepEqual(
    workKinds.filter((k) => !seen.has(k)),
    [],
  );
  console.log(
    "Verified " +
      seen.size +
      " confirmation paths, plus uncertified document blocked",
  );
}
