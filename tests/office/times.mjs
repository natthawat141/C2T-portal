import assert from "node:assert/strict";
export async function timeChecks(role) {
  const { workingTime, turns } =
    await import("../../apps/api/.local/office-build/src/admin/office/service-times.js");
  const hours = {
    start: "09:00",
    end: "17:00",
    days: ["1", "2", "3", "4", "5"],
    dates: ["2026-12-21"],
  };
  const start = Date.parse("2026-12-18T16:45:00+07:00"),
    end = Date.parse("2026-12-22T09:20:00+07:00");
  assert.equal(
    workingTime(start, end, hours),
    35 * 60000,
    "skip weekend and exceptional holiday",
  );
  const rows = ["member", "member", "system", "staff", "member", "system"].map(
    (author, i) => ({
      author,
      createdAt: new Date(start + i * 10000),
      enrollmentId: "abc",
    }),
  );
  const seq = turns(rows);
  assert.equal(seq.open.get("abc"), start + 40000);
  assert.deepEqual(seq.closed, [
    { person: "abc", from: start, to: start + 30000 },
  ]);
  const lead = await role("lead"),
    boss = await role("exec"),
    guest = await role("c1-e1"),
    rm = await role("rm");
  const info = async (u) => (await u.get()).insights.service;
  const when = {
    ...hours,
    dates: hours.dates.join(","),
    reason: "ทดลองช่วงจัดเวร",
  };
  await rm.cmd("task.hours", when, 403);
  await lead.cmd("task.hours", { ...when, dates: "2026-02-30" }, 400);
  await lead.cmd("task.hours", when);
  assert.deepEqual((await info(boss)).hours.dates, hours.dates);
  assert(!(await info(await role("exec", "c2"))).hours);
  const thread = async (u) =>
    (await u.get()).chat.threads.find((x) => x.person === guest.id);
  const current = await thread(rm);
  const text = "ข้อความรอการตอบเฉพาะทีมทดสอบ";
  const result = await guest.cmd("chat.send", {
    person: guest.id,
    text,
    last: current.posts.at(-1)?.id || "",
  });
  const unseen = await thread(lead);
  assert(
    unseen.awaiting &&
      unseen.restricted &&
      !unseen.posts.length &&
      unseen.waitingSince,
  );
  assert(!JSON.stringify(await boss.get()).includes(text));
  const pending = (await info(boss)).rows.find(
    (r) => r.id === "pendingChats",
  ).value;
  await rm.cmd("chat.read", { person: guest.id, last: result.id });
  assert((await thread(lead)).awaiting);
  await rm.cmd("chat.send", {
    person: guest.id,
    last: result.id,
    text: "รับทราบค่ะ",
  });
  assert.equal(
    (await info(boss)).rows.find((r) => r.id === "pendingChats").value,
    pending - 1,
  );
  console.log(
    "OK · oldest unanswered message, no false resolution on read, hours and holidays scoped per cohort",
  );
}
