import assert from "node:assert/strict";
import { rmFollowUps, workItems } from "@c2t/types/office-work";
import { address } from "./sandbox.mjs";

export async function checkQueueCallback(role, browser) {
  const root = await role("root");
  const rm = await role("rm");
  const hours = (n) => new Date(Date.now() + n * 3600000).toISOString();
  const draft = {
    title: "นัดติดตามโดยไม่เดาเวลา",
    description: "ประชุม",
    starts: hours(72),
    ends: hours(73),
    replyBy: hours(66),
    venue: "ห้อง 1",
    target: "all",
    type: "class",
  };
  const { id: event } = await root.cmd("event.save", draft);
  const ids = (await root.get()).people
    .filter((p) => p.status === "approved")
    .map((p) => p.id);
  await root.cmd("event.publish", { event, ids });
  const rows = (snapshot) => snapshot.invites.filter((i) => i.event === event);
  const pending = rows(await rm.get()).filter(
    (i) => i.status === "due" && i.owner === rm.ctx.grant,
  );
  assert(pending.length >= 6);
  const [first, ...others] = pending;
  const payload = (i) => ({ event, person: i.person, version: i.version });
  const page = await browser.newPage({
    locale: "th-TH",
    timezoneId: "America/New_York",
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(15000);
  const button = (name) =>
    page.getByRole("button", { name, exact: typeof name === "string" });
  const shot = async (name) => {
    await page.evaluate(() => document.fonts.ready);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    if (process.env.SHOT_DIR)
      await page.screenshot({
        path: process.env.SHOT_DIR + "/queue-" + name + ".png",
        animations: "disabled",
      });
  };
  try {
    const url =
      address +
      "?as=rm&cohort=c1&view=queue&event=" +
      encodeURIComponent(event);
    await page.goto(url + "&filter=due&id=" + encodeURIComponent(first.id));
    await button("ไม่รับสาย").click();
    const submit = button(/^บันทึกและไปคนถัดไป$|^บันทึกผล$/);
    await button("พรุ่งนี้").click();
    await submit.click();
    await page
      .getByText("เลือกทั้งวันและเวลา หรือล้างวันนัดเพื่อเก็บไว้ตามต่อ", { exact: true })
      .waitFor();
    await button(/ล้างวันและเวลา ·/).click();
    await shot("later-optional");
    const logged = page.waitForResponse((r) =>
      r.url().endsWith("/actions/call.log"),
    );
    await submit.click();
    assert((await logged).ok());
    await page.waitForFunction(
      (id) => new URL(location.href).searchParams.get("id") !== id,
      first.id,
    );
    for (const [index, outcome] of [
      "retry",
      "reached",
      "chat",
      "wrong",
      "review",
    ].entries()) {
      const note = index > 2 ? "ต้องการให้หัวหน้าช่วยตรวจสอบ" : "";
      await rm.cmd(outcome === "retry" ? "call.defer" : "call.log", {
        ...payload(others[index]),
        outcome,
        rsvp: "pending",
        note,
      });
    }
    const saved = await rm.get();
    const backlog = rows(saved).filter((i) => i.status === "unscheduled");
    assert.equal(backlog.length, 4);
    for (const i of backlog) {
      assert.equal(i.due, "");
      assert.equal(i.attempts, 1);
      assert.equal(i.owner, rm.ctx.grant);
      assert.equal(i.rsvp, "pending");
    }
    assert.equal(rows(saved).filter((i) => i.status === "review").length, 2);
    assert(
      !rmFollowUps(saved)
        .find((g) => g.meeting.id === event)
        ?.people.some((p) => backlog.some((i) => i.id === p.invite.id)),
    );
    assert(
      workItems(saved, false).some(
        (i) => i.to.event === event && i.to.filter === "unscheduled",
      ),
    );

    await root.cmd("event.change", {
      ...draft,
      event,
      venue: "ห้อง 3",
      reason: "เปลี่ยนห้องเท่านั้น",
      capacity: 0,
      reset: false,
      followUpAt: hours(24),
    });
    const updated = rows(await rm.get()).find((i) => i.id === first.id);
    assert.equal(updated.status, "unscheduled");
    assert.equal(updated.due, "");
    const action = { ...payload(updated), scheduleOnly: true };
    await rm.cmd("call.defer", { ...action, next: hours(-1) }, 400);
    await rm.cmd("call.defer", { ...action, next: hours(80) }, 400);
    await rm.cmd("call.defer", { ...action, next: "" }, 400);
    await rm.cmd(
      "call.defer",
      { ...action, next: hours(4), version: first.version },
      409,
    );
    await page.goto(
      url + "&filter=unscheduled&id=" + encodeURIComponent(first.id),
    );
    await button("ตั้งนัดติดตาม").waitFor();
    await shot("unscheduled");
    await button("ตั้งนัดติดตาม").click();
    await button("พรุ่งนี้").click();
    await button(/เลือกเวลา ·/).click();
    await button("14:00").click();
    await shot("select-date");
    const scheduled = page.waitForResponse((r) =>
      r.url().endsWith("/actions/call.defer"),
    );
    await button("บันทึกนัด").click();
    assert((await scheduled).ok());
    const appointed = rows(await rm.get()).find((i) => i.id === first.id);
    assert.equal(appointed.status, "later");
    assert.equal(appointed.attempts, 1);
    assert.equal(appointed.outcome, "unavailable");
    assert.equal(appointed.last, updated.last);
    const day = hours(31).slice(0, 10);
    assert.equal(appointed.due, day + "T07:00:00.000Z");
    // A pause takes precedence over an unscheduled follow-up, including stale links.
    const savedForLater = async () =>
      rows(await rm.get()).find((i) => i.id === others[0].id);
    const previous = await savedForLater();
    await rm.cmd("call.log", {
      ...payload(previous),
      outcome: "declined",
      rsvp: "pending",
      note: "สมาชิกขอพักการติดต่อ",
    });
    const held = await savedForLater();
    assert.equal(held.status, "hold");
    await rm.cmd(
      "call.defer",
      { ...payload(held), scheduleOnly: true, next: hours(3) },
      409,
    );
    await root.cmd("contact.resume", {
      person: held.person,
      reason: "สมาชิกยืนยันให้ติดต่อได้อีกครั้ง",
      confirmed: true,
    });
    assert.equal((await savedForLater()).status, "review");
    assert.deepEqual(errors, []);
    console.log(
      "PASS · optional call follow-up, separate unscheduled queue, no repeated attempts, no guessed times, Thai calendar and rescheduling",
    );
  } finally {
    await page.close();
  }
}
