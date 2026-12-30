import assert from "node:assert/strict";

import { basename, join } from "node:path";
export async function strategyChecks(role, dir) {
  const { waves } =
    await import("../../apps/api/.local/office-build/src/admin/office/insights.js");
  const p = {
    id: "pulse",
    status: "open",
    confidential: true,
    questions: [
      {
        id: "score",
        title: "Rate",
        type: "rating",
        condition: { id: "seen", value: "yes" },
      },
    ],
    answers: ["1", "3", "2", "3", "4", null, "5"].map((score, i) => ({
      values: { seen: [i === 6 ? "no" : "yes"], score: score ? [score] : [] },
    })),
  };
  assert.equal(waves([p])[0].ratings.length, 0);
  const q = waves([{ ...p, status: "closed" }])[0].ratings[0];
  assert.deepEqual(
    [q.count, q.shown, q.sum, q.distribution],
    [5, 6, 13, [1, 1, 2, 1, 0]],
  );
  assert.equal(
    waves([{ ...p, status: "closed", answers: p.answers.slice(0, 4) }])[0]
      .ratings.length,
    0,
  );

  const member = await role("c1-e1"),
    rm = await role("rm"),
    bd = await role("bd"),
    root = await role("root"),
    lead = await role("lead"),
    exec = await role("exec");
  const need = await member.cmd("member.feedback", {
    subject: "ต้องการคู่ค้า - ข้อมูลจำลอง",
    description: "ไม่แชร์เนื้อหานี้ให้ BD",
  });
  const due = new Date(Date.now() + 24 * 3600000).toISOString();
  const id = need.id;
  const callback = {
    ids: [member.id],
    source: "callback",
    ref: id,
    subject: "ช่วยติดต่อกลับ",
    owners: [],
    due,
    reason: "สมาชิกแจ้งให้ติดต่อกลับ",
  };
  assert.equal((await lead.cmd("task.assign", callback)).count, 1);
  const assigned = (await lead.get()).tasks.find(
    (t) => t.ref === id && t.source === "callback",
  );
  assert(assigned && assigned.state === "pending");
  await rm.cmd("need.update", {
    id,
    status: "contacted",
    text: "ติดต่อและยืนยันขอบเขต",
  });
  const progress = (await lead.get()).tasks.find((t) => t.id === assigned.id);
  assert.equal(progress.state, "done");
  await lead.cmd(
    "task.reopen",
    {
      id: progress.id,
      revision: progress.version,
      reason: callback.reason,
      due,
    },
    409,
  );
  const pending = (await root.get()).insights.journey.waiting;
  assert(pending.some((r) => r.name.includes("คุยแล้ว") && r.timed > 0));
  await rm.cmd("need.update", {
    id,
    status: "consent",
    owner: bd.id,
    text: "คุยเรื่องค้าชายแดน",
  });
  await member.cmd("member.consent", { id, consent: true });
  const result = await rm.cmd("need.refer", { id, due });
  const referral = async () =>
    (await bd.get()).deals.find((x) => x.id === result.id);
  const inbound = await referral();
  assert(inbound && inbound.description === "คุยเรื่องค้าชายแดน");
  assert.equal(inbound.stage, "new");
  assert.equal(inbound.owner, bd.id);
  assert(inbound.contact);
  assert.equal(inbound.next, "ติดต่อสมาชิก");
  assert.equal(inbound.due, due);
  const snapshot = await root.get();
  const before = snapshot.insights.journey.channels.find(
    (x) => x.name === "สมาชิกแจ้งเอง",
  );
  assert(before.callback >= 1 && before.referred >= 1);
  await bd.cmd("deal.work", {
    id: result.id,
    version: inbound.version,
    text: "รับแล้ว",
    stage: "new",
    due,
  });
  const received = await referral();
  assert(received.owner);
  assert(received.contact);
  assert.equal(received.stage, "new");
  await bd.cmd("deal.work", {
    id: result.id,
    version: received.version,
    text: "เลื่อนนัดติดตาม",
    stage: "new",
    due,
    brief: {
      company: "Private trading",
      budget: "5500000000",
      currency: "CNY",
    },
  });
  const contact = await referral();
  assert.equal(contact.stage, "new");
  assert.equal(contact.brief.budget, "5500000000");
  assert.equal(
    (await root.get()).deals.find((t) => t.id === result.id).brief.company,
    "Private trading",
  );
  assert.equal(
    (await rm.get()).deals.find((t) => t.id === result.id)?.brief,
    undefined,
  );
  await bd.cmd("deal.work", {
    id: result.id,
    version: contact.version,
    text: "ตกลงเงื่อนไขแล้ว",
    stage: "won",
    value: 850000,
  });
  const win = await referral();
  assert.equal(win.income, undefined);
  const pay = {
    id: result.id,
    version: win.version,
    income: 32100,
    evidence: "ตรวจยอดทดสอบ",
  };
  await bd.cmd("deal.income", pay, 403);
  await root.cmd("deal.income", pay);
  const stats = (await root.get()).insights;
  const after = stats.journey.channels.find((x) => x.name === before.name);
  assert.equal(after.pickedUp, before.pickedUp + 1);
  assert.equal(after.won, before.won + 1);
  assert.equal(after.requests, before.requests);
  const income = (s) =>
    s.business.find((x) => x.name.startsWith("รายรับ C2T"))?.value || 0;
  assert.equal(income(stats) - income(snapshot.insights), 32100);
  assert.equal(stats.journey.speed.length, 3);
  assert.equal(income((await lead.get()).insights), 0);
  assert.equal((await bd.get()).insights.journey, undefined);
  const execData = await exec.get();
  assert(execData.insights.journey.channels.every((x) => x.people >= 5));
  assert(!JSON.stringify(execData).includes("คุยเรื่องค้าชายแดน"));
  assert(execData.insights.journey.waiting.every((x) => !x.records));
  assert(!(await exec.get()).deals.length);
  const next = await member.cmd("member.feedback", {
    subject: "เปลี่ยนใจภายหลัง",
    description: "นัดเดียว",
  });
  await rm.cmd("need.update", {
    id: next.id,
    status: "consent",
    owner: bd.id,
    text: "ส่งเพื่อนัดหมาย",
  });
  await member.cmd("member.consent", { id: next.id, consent: true });
  const d = await rm.cmd("need.refer", { id: next.id, due });
  const copy = (await bd.get()).deals.find((x) => x.id === d.id);
  assert(copy);
  assert(basename(dir).startsWith("c2t-workspace-"));
  const { DatabaseSync } = await import("node:sqlite");
  const db = new DatabaseSync(join(dir, ".local/office-review.db"));
  try {
    const assign = db.prepare(
      "UPDATE BusinessDeal SET ownerId=? WHERE id=? AND officeManaged=1",
    );
    // Simulate a released deal with a previous owner's notes in this disposable fixture.
    assert.equal(assign.run(null, result.id).changes, 1);
    const unassigned = await referral();
    assert.equal(unassigned, undefined);
    assert.equal(assign.run(received.owner, result.id).changes, 1);

    const changeNeed = db.prepare(
      "UPDATE OfficeFact SET body=json_set(body, '$.until', ?, '$.person', ?) WHERE kind='need' AND item=? AND scope='c1'",
    );
    changeNeed.run(new Date(0).toISOString(), member.id, next.id);
    assert(!(await bd.get()).deals.some((x) => x.id === d.id));
    changeNeed.run(due, "unrelated-enrollment", next.id);
    assert(!(await bd.get()).deals.some((x) => x.id === d.id));
    changeNeed.run(due, member.id, next.id);
    const x = db
      .prepare(
        "UPDATE OfficeFact SET body=json_set(body, '$.until', ?) WHERE kind='need' AND item=? AND scope='c1'",
      )
      .run(new Date(Date.now() - 1000).toISOString(), next.id);
    assert.equal(x.changes, 1);
  } finally {
    db.close();
  }
  assert(!(await bd.get()).deals.find((x) => x.id === d.id));
  const renew = {
    id: next.id,
    owner: bd.id,
    status: "consent",
    text: "ส่งเพื่อนัดหมาย",
  };
  await rm.cmd("need.update", { ...renew, text: "ส่งมากกว่าเดิม" }, 403);
  await rm.cmd("need.update", renew);
  assert(!(await bd.get()).deals.find((x) => x.id === d.id));
  await member.cmd("member.consent", { id: next.id, consent: true });
  assert(
    (await bd.get()).deals.some(
      (x) => x.id === d.id && x.version > copy.version,
    ),
  );
  await bd.cmd(
    "deal.work",
    { id: d.id, version: copy.version, text: "รับแล้ว", stage: "contacted", due },
    409,
  );
  await member.cmd("member.consent", { id: next.id, consent: false });
  assert(!(await bd.get()).deals.find((x) => x.id === d.id));
  await bd.cmd(
    "deal.work",
    { id: d.id, version: copy.version, text: "รับแล้ว", stage: "contacted", due },
    403,
  );
  const final = (await root.get()).insights;
  assert.equal(
    final.journey.channels.find((x) => x.name === before.name).withdrawn,
    after.withdrawn + 1,
  );
  assert.equal(income(stats), income(final));
  console.log(
    "OK · eligibility by branch, confidential threshold, callback → consent → BD → actual income, withdrawal, restricted reports",
  );
}
