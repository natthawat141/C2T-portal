import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  handoffAlerts,
  reviewQueue,
  workAlerts,
  workItems,
} from "@c2t/types/office-work";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const [root, lead, manager, rm, otherRM, bd, otherBD, member] =
    await Promise.all(
      ["root", "lead", "manager", "rm", "rm2", "bd", "bd2", "c1-e1"].map((id) =>
        role(id),
      ),
    );
  const subject = "หาที่ปรึกษาโลจิสติกส์";
  const description = "เฉพาะ RM ดูแลและผู้มีสิทธิ์อ่านคำขอเดิม";
  const summary = "ขอหัวหน้าหาผู้เชี่ยวชาญเส้นทางไปจีน · ส่งภายในเท่านั้น";
  const shared = "ตกลงให้ BD ติดต่อเรื่องขนส่งทางรางไปจีน";
  const due = new Date(Date.now() + 86400000).toISOString();
  const { id } = await rm.cmd("need.create", {
    subject,
    description,
    person: member.id,
    callback: false,
  });
  const need = async (actor) =>
    (await actor.get()).needs.find((n) => n.id === id);
  const includes = (data, text) => JSON.stringify(data).includes(text);
  const review = (actor, action, text, expected) =>
    actor.cmd("need.review", { id, action, text }, expected);
  const receives = async (actor, ref) =>
    handoffAlerts(await actor.get()).some((a) => a.to.id === ref);

  // A private request is absent from a manager's inbox until intentionally escalated.
  assert.equal(await need(manager), undefined);
  await review(manager, "ask", "unrequested", 403);
  await review(otherRM, "submit", summary, 403);
  await review(bd, "ask", "wrong role", 403);
  await review(rm, "submit", summary);
  await review(rm, "submit", summary, 409);
  const pending = await manager.get();
  assert.equal(reviewQueue(pending)[0]?.id, id);
  assert(
    workItems(pending, false).some(
      (t) => t.to.filter === "handoff" && t.to.id === id,
    ),
  );
  assert.equal(includes(pending, description), false);
  assert(includes(pending, summary));
  assert.equal(await receives(manager, id), true);
  assert.equal(await receives(rm, id), false);
  await manager.cmd(
    "need.update",
    { id, status: "closed", text: "wrong scope" },
    403,
  );
  await review(manager, "finish", "รวบรวมเงื่อนไขเพิ่มเติมก่อนเสนอ BD");
  assert.equal(await receives(manager, id), false);
  assert.equal(await receives(rm, id), true);
  assert.equal(await receives(otherRM, id), false);
  await review(rm, "submit", "จะขนสินค้าจากกรุงเทพฯ");
  assert.equal(await receives(rm, id), false);
  await review(manager, "ask", "ต้องการขนส่งวิธีไหน");
  assert.equal(await receives(manager, id), false);
  assert.equal(await receives(rm, id), true);
  await review(lead, "reply", "wrong role", 403);
  await review(rm, "reply", "ทางราง");
  assert.equal(await receives(root, id), true);
  assert.equal((await need(manager)).review.messages.length, 5);

  await manager.cmd("need.update", {
    id,
    status: "consent",
    owner: bd.id,
    text: shared,
  });
  assert.equal(await receives(manager, id), false);
  const memberRequest = await need(member);
  assert.equal(memberRequest.shared, shared);
  assert.equal(memberRequest.review, undefined);
  assert.equal(includes(await member.get(), summary), false);
  assert.equal(includes(await bd.get(), shared), false);
  await member.cmd("member.consent", { id, consent: true });
  const approved = await manager.get();
  assert.equal(
    handoffAlerts(approved).find((a) => a.to.id === id)?.key,
    "need-ready:" + id,
  );
  assert(
    workItems(approved, false).some(
      (t) => t.to.filter === "ready" && t.to.view === "needs",
    ),
  );
  assert.equal(await receives(bd, id), false);
  const { id: ticket } = await manager.cmd("need.refer", { id, due });
  const deal = async (actor) =>
    (await actor.get()).deals.find((t) => t.id === ticket);
  const command = async (actor, action, fields = {}, expected) => {
    const t = await deal(actor);
    assert(t, actor.id + " cannot open ticket");
    return actor.cmd(
      "deal." + action,
      { id: ticket, version: t.version, ...fields },
      expected,
    );
  };

  assert.equal(await receives(manager, id), false);
  const invitation = await deal(bd);
  assert.equal(invitation.awaitingAcceptance, true);
  assert.equal(invitation.description, shared);
  assert.equal(invitation.topic, shared);
  assert.equal(invitation.canJoinChat, false);
  assert.equal(includes(await bd.get(), summary), false);
  assert.equal(includes(await bd.get(), description), false);
  assert.equal(await deal(otherBD), undefined);
  assert.equal(await receives(bd, ticket), true);
  assert.equal((await deal(manager)).history.length > 0, true);
  await command(root, "accept", {}, 403);
  await otherBD.cmd(
    "deal.accept",
    { id: ticket, version: invitation.version },
    403,
  );

  // A request to stop proactive contact is distinct from declining one event
  // or withdrawing consent for this BD. Use the normal outreach commands.
  const hours = (n) => new Date(Date.now() + n * 3600000).toISOString();
  const { id: event } = await root.cmd("event.save", {
    title: "การนัดหมายสำหรับทดสอบการพักติดต่อ",
    description: "ประชุม",
    starts: hours(60),
    ends: hours(62),
    replyBy: hours(56),
    venue: "ห้อง 1",
    target: "all",
    type: "class",
  });
  const ids = (await root.get()).people
    .filter((p) => p.status === "approved")
    .map((p) => p.id);
  await root.cmd("event.publish", { event, ids });
  const pause = async () => {
    const invite = (await root.get()).invites.find(
      (i) => i.event === event && i.person === member.id,
    );
    await root.cmd("call.log", {
      event,
      person: member.id,
      version: invite.version,
      outcome: "declined",
      rsvp: "pending",
      note: "ขอหยุดการติดต่อเชิงรุก",
    });
  };
  const resume = (confirmed, expected) =>
    root.cmd(
      "contact.resume",
      { person: member.id, reason: "สมาชิกแจ้งให้ติดต่ออีกครั้ง", confirmed },
      expected,
    );
  const { id: pausedRequest } = await rm.cmd("need.create", {
    subject: "สอบถามช่วงพัก",
    description: "ขอข้อมูล",
    person: member.id,
    callback: false,
  });
  const transferWhilePaused = {
    owner: otherBD.id,
    via: "call",
    confirmed: true,
    text: "ขั้นตอนที่ต้องหยุด",
    due,
  };
  await pause();
  const held = await deal(bd);
  assert.equal(held.paused, true);
  assert.equal(held.contact, "");
  assert.equal(held.canJoinChat, false);
  assert.equal(held.contactAllowed, false);
  assert.equal(held.awaitingAcceptance, false);
  assert.equal(held.history.length, 0);
  assert.equal(includes(held, invitation.name), false);
  assert.equal(includes(held, shared), false);
  assert.equal(await receives(bd, ticket), false);
  assert.equal(
    workAlerts(await bd.get()).some((a) => a.to.id === ticket),
    false,
  );
  assert.equal((await need(member)).consent, true);
  await command(bd, "accept", {}, 409);
  await command(manager, "transfer", transferWhilePaused, 409);
  await rm.cmd(
    "need.update",
    { id: pausedRequest, status: "consent", owner: bd.id, text: shared },
    409,
  );
  await rm.cmd(
    "need.refer",
    { id: pausedRequest, ...transferWhilePaused },
    409,
  );
  await resume(false, 400);
  assert.equal((await deal(bd)).paused, true);
  await resume(true);
  assert.equal((await deal(bd)).contact, invitation.contact);
  assert.equal((await deal(bd)).awaitingAcceptance, true);
  assert.equal(await receives(bd, ticket), true);
  assert.equal((await need(member)).consent, true);
  const request = randomUUID();
  const accept = { id: ticket, version: invitation.version };
  // An unrelated request may advance the cohort revision while a valid
  // editor is open. Every mutation still checks the ticket's own version.
  const oldCohortVersion = (await bd.get()).version;
  const { id: nearbyRequest } = await rm.cmd("need.create", {
    subject: "คำขออื่น",
    description: "ไม่เกี่ยวกับเคสนี้",
    person: member.id,
    callback: false,
  });
  assert.notEqual((await bd.get()).version, oldCohortVersion);
  await bd.cmd("deal.accept", accept, 201, oldCohortVersion, request);
  assert.equal(
    (await bd.cmd("deal.accept", accept, 201, undefined, request)).duplicate,
    true,
  );
  await bd.cmd("deal.accept", accept, 409);
  await bd.cmd("deal.return", { ...accept, text: "ภาพเก่า" }, 409);
  await manager.cmd(
    "deal.transfer",
    {
      ...accept,
      owner: otherBD.id,
      via: "call",
      confirmed: true,
      text: "ภาพเก่า",
    },
    409,
  );
  await command(bd, "accept", {}, 409);
  assert.equal(await receives(bd, ticket), false);
  assert((await deal(bd)).acceptedAt);
  for (const actor of [rm, bd])
    assert.equal((await deal(actor)).canJoinChat, true);
  for (const actor of [manager, lead, root])
    assert.equal((await deal(actor)).canJoinChat, false);

  // A reply belongs to its ticket even when a different appointment is sooner.
  const near = new Date(Date.now() + 300000).toISOString();
  const { id: nearby } = await rm.cmd("need.refer", {
    id: nearbyRequest,
    owner: bd.id,
    via: "call",
    confirmed: true,
    text: "ติดตามเรื่องอื่นก่อน",
    due: near,
  });
  const nearbyAction = async (actor, action, fields = {}) => {
    const row = (await actor.get()).deals.find((t) => t.id === nearby);
    await actor.cmd("deal." + action, {
      id: nearby,
      version: row.version,
      ...fields,
    });
  };
  await nearbyAction(bd, "accept");
  const notices = (data, ref) =>
    workAlerts(data).filter((a) => a.to.view === "deals" && a.to.id === ref);
  const replied = async (actor, ref) =>
    notices(await actor.get(), ref).some((a) => a.label === "RM ตอบข้อมูลแล้ว");
  await command(bd, "work", { stage: "returned", text: "ต้นทางอยู่ที่ไหน", due });
  await rm.cmd("deal.more", { ...accept, text: "ภาพเก่า", due }, 409);
  assert.equal(await receives(rm, ticket), true);
  await command(bd, "work", { stage: "won", text: "ตอบเอง" }, 409);
  await command(rm, "more", { text: "เชียงราย", due });
  assert.equal(await receives(rm, ticket), false);
  const current = await bd.get();
  const pair = {
    ...current,
    deals: current.deals.filter((t) => [ticket, nearby].includes(t.id)),
  };
  assert.equal(notices(pair, nearby).length, 1);
  assert.equal(notices(current, ticket).length, 1);
  assert.equal(notices(current, ticket)[0].label, "RM ตอบข้อมูลแล้ว");
  assert.equal(includes(notices(current, ticket), "เชียงราย"), false);
  assert.equal(await replied(otherBD, ticket), false);
  assert.equal(await replied(manager, ticket), false);
  await nearbyAction(bd, "work", {
    stage: "returned",
    text: "ขอรายละเอียด",
    due: near,
  });
  await nearbyAction(rm, "more", { text: "คำตอบอีกเคส", due: near });
  const both = await bd.get();
  for (const ref of [ticket, nearby]) {
    assert.equal(notices(both, ref).length, 1);
    assert.equal(notices(both, ref)[0].label, "RM ตอบข้อมูลแล้ว");
  }
  assert.notEqual(notices(both, ticket)[0].key, notices(both, nearby)[0].key);
  const sensitive = "brief visible to old BD only";
  await command(bd, "work", {
    stage: "contacted",
    text: "ส่งใบเสนอราคาเดิม",
    due,
    value: 312341,
    brief: { company: sensitive },
  });
  assert.equal(await replied(bd, ticket), false);
  assert.equal(await replied(bd, nearby), true);
  assert.equal((await deal(bd)).brief.company, sensitive);
  assert.equal((await deal(manager)).brief, undefined);
  assert.equal((await deal(manager)).value, undefined);

  await command(bd, "work", { stage: "returned", text: "ขอข้อมูลรอบที่สอง", due });
  await command(rm, "more", { text: "พร้อมเริ่มทันที", due });
  const followup = notices(await bd.get(), ticket);
  assert.equal(followup.length, 1);
  assert.notEqual(followup[0].version, notices(current, ticket)[0].version);
  await command(bd, "return", { text: " " }, 400);
  const returned = "ไม่มีผู้เชี่ยวชาญเส้นทางนี้ รบกวนหาผู้รับช่วง";
  await command(bd, "return", { text: returned });
  assert.equal(await deal(bd), undefined);
  assert.equal(await replied(bd, ticket), false);
  assert.equal((await deal(rm)).owner, "");
  assert.equal((await deal(rm)).canJoinChat, false);
  assert.equal(await receives(manager, ticket), true);
  assert.equal(await receives(rm, ticket), true);
  assert.equal((await deal(manager)).released.reason, returned);
  assert(includes((await deal(manager)).history, returned));
  const transfer = {
    owner: otherBD.id,
    via: "call",
    confirmed: true,
    text: "สมาชิกเลือก BD คนใหม่",
    due: "",
  };
  // A transfer must not carry the former owner's replies into the new assignment.
  await nearbyAction(manager, "transfer", transfer);
  assert.equal(await replied(bd, nearby), false);
  assert.equal(await replied(otherBD, nearby), false);
  await nearbyAction(otherBD, "accept");
  assert.equal(await replied(otherBD, nearby), false);
  await nearbyAction(otherBD, "work", {
    stage: "returned",
    text: "ขอรายละเอียดใหม่",
    due: near,
  });
  await nearbyAction(rm, "more", { text: "ตอบสำหรับผู้รับคนใหม่", due: near });
  assert.equal(await replied(otherBD, nearby), true);
  await pause();
  assert.equal(notices(await otherBD.get(), nearby).length, 0);
  assert.equal(await receives(manager, ticket), false);
  await command(manager, "transfer", transfer, 409);
  await member.cmd("member.consent", { id: nearbyRequest, consent: false });
  await resume(true);
  assert.equal(await receives(manager, ticket), true);
  assert.equal(
    (await otherBD.get()).deals.some((t) => t.id === nearby),
    false,
  );
  assert.equal(notices(await otherBD.get(), nearby).length, 0);
  await command(rm, "transfer", transfer, 403);
  await command(manager, "transfer", { ...transfer, confirmed: false }, 403);
  await command(manager, "transfer", { ...transfer, shared: "   " }, 400);
  await command(manager, "transfer", { ...transfer, text: "" }, 400);
  const approvedSummary = "ขอราคาเฉพาะเส้นทางกรุงเทพฯ ไปพัทยา";
  await command(manager, "transfer", { ...transfer, shared: approvedSummary });
  assert.equal((await need(member)).shared, approvedSummary);
  const next = await deal(otherBD);
  assert.equal(next.owner, otherBD.id);
  assert.equal(next.description, approvedSummary);
  assert.equal(next.topic, approvedSummary);
  assert(!includes(next, transfer.text));
  assert.equal(next.awaitingAcceptance, true);
  assert.equal(next.canJoinChat, false);
  assert.equal(next.due, due);
  assert.equal(next.value, undefined);
  assert.equal(next.released, undefined);
  assert.equal(await receives(rm, ticket), false);
  assert.equal(includes(next, sensitive), false);
  assert.equal(includes(next, "ส่งใบเสนอราคาเดิม"), false);
  assert.equal(includes(next, returned), false);
  assert.equal(await receives(manager, ticket), false);
  await bd.cmd("deal.accept", { id: ticket, version: next.version }, 403);
  await command(otherBD, "accept");
  assert.equal((await deal(otherBD)).canJoinChat, true);
  await command(otherBD, "work", {
    stage: "returned",
    text: "ยืนยันก่อนปิดดีล",
    due,
  });
  await command(rm, "more", { text: "ยืนยันปิดได้" });
  assert.equal((await deal(otherBD)).due, "");
  assert.equal(await replied(otherBD, ticket), true);
  await command(otherBD, "work", {
    stage: "won",
    text: "สำเร็จตามคำขอ",
    value: 500000,
  });
  assert.equal((await deal(otherBD)).canJoinChat, false);
  assert.equal(notices(await otherBD.get(), ticket).length, 0);
  assert.equal((await deal(rm)).stage, "won");
  assert.equal((await need(rm)).status, "closed");
  await command(otherBD, "return", { text: "สายไปแล้ว" }, 409);
  await review(manager, "ask", "เรื่องนี้ปิดแล้ว", 409);

  // The original screenshot's ownerless ticket must be assignable and remain
  // inaccessible to another BD or a manager outside the member's team.
  const original = (await root.get()).deals.find((t) => t.id === "c1-d6");
  assert(original && !original.owner);
  const otherTeam = (await root.get()).deals.find((t) => t.id === "c1-d5");
  assert(
    otherTeam &&
      !(await manager.get()).deals.some((t) => t.id === otherTeam.id),
  );
  await manager.cmd(
    "deal.transfer",
    { ...transfer, id: otherTeam.id, version: otherTeam.version },
    403,
  );
  await root.cmd("deal.transfer", {
    ...transfer,
    id: original.id,
    version: original.version,
  });
  assert.equal(
    (await otherBD.get()).deals.find((t) => t.id === original.id)
      .awaitingAcceptance,
    true,
  );
  assert.equal(
    (await bd.get()).deals.some((t) => t.id === original.id),
    false,
  );
  console.log(
    "PASS · RM summary and Q&A, scoped consent, explicit pickup, request for details, return, reassignment and close",
  );
  await browserHandoff(root, bd, manager, rm);
}, true);

async function browserHandoff(root, bd, manager, rm) {
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  try {
    const page = await browser.newPage({
      locale: "th-TH",
      timezoneId: "America/New_York",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const dialog = page.getByRole("dialog");
    const button = (name, scope = page) =>
      scope.getByRole("button", { name, exact: true });
    const submit = async (name, text) => {
      await dialog.locator("textarea").last().fill(text);
      await button(name, dialog).click();
      await dialog.waitFor({ state: "hidden" });
    };
    const capture = async (name) => {
      await page.evaluate(() => document.fonts.ready);
      await page.waitForFunction(() =>
        [
          ...document.querySelectorAll(
            "html, .readable, .detail-main, .detail, .scroll-page, .last-contact",
          ),
        ].every((el) => el.scrollWidth <= el.clientWidth + 1),
      );
      if (process.env.SHOT_DIR)
        await page.screenshot({
          path: process.env.SHOT_DIR + "/deal-" + name + ".png",
          animations: "disabled",
        });
    };
    const open = async (actor, width) => {
      await page.setViewportSize({ width, height: 844 });
      await page.goto(
        address + "?as=" + actor + "&cohort=c1&view=deals&id=c1-d0",
      );
      await page.locator(".detail-main h2").first().waitFor();
    };
    await open("root", 1366);
    await capture("root");
    await button("สอบถาม RM").click();
    await submit("สอบถาม RM", "สมาชิกอยากเริ่มงานเมื่อไหร่");
    await open("rm", 390);
    await button("ตอบหัวหน้า").click();
    await submit("ตอบหัวหน้า", "พร้อมเริ่มเดือนหน้า");
    await open("manager", 320);
    await page.getByText("พร้อมเริ่มเดือนหน้า", { exact: true }).waitFor();
    const queued = await manager.get();
    const unowned = queued.deals.find((t) => t.id === "c1-d0");
    const actions = handoffAlerts(queued).filter((a) =>
      [unowned.id, unowned.need].includes(a.to.id),
    );
    assert.equal(actions.length, 1);
    assert.equal(actions[0].to.id, unowned.id);
    assert.match(actions[0].title, /RM ตอบแล้ว/);
    await capture("manager");
    await button("มอบหมาย BD").click();
    const choose = async (index, name) => {
      await dialog.getByRole("combobox").nth(index).click();
      await page.getByRole("option", { name, exact: true }).click();
    };
    await choose(0, bd.ctx.name);
    await choose(1, "โทรศัพท์");
    await dialog.getByRole("checkbox").check();
    await capture("assignment");
    const reason = dialog.getByRole("textbox", { name: /เหตุผลที่มอบหมาย/ });
    assert.equal(await reason.evaluate((e) => e.required), false);
    const date = dialog.locator(".mantine-DateInput-input");
    const time = dialog.locator('input[type="time"]');
    await date.click();
    await page.locator(".mantine-DateInput-day:not([disabled])").last().click();
    await button("พรุ่งนี้", dialog).click();
    const tomorrow = new Date(Date.now() + 31 * 3600000)
      .toISOString()
      .slice(0, 10);
    const waitDay = (value) =>
      page.waitForFunction(
        (expected) =>
          document.querySelector(".mantine-DateInput-input")?.value ===
          expected,
        value,
      );
    await waitDay(tomorrow);
    assert.equal(await date.inputValue(), tomorrow);
    await dialog.getByRole("button", { name: /เลือกเวลา ·/ }).click();
    await button("14:00").waitFor();
    await capture("time");
    await button("14:00").click();
    assert.equal(await time.inputValue(), "14:00");
    await dialog.getByRole("button", { name: /เลือกเวลา ·/ }).click();
    await page.getByRole("combobox", { name: "ชั่วโมง", exact: true }).click();
    await page.getByRole("option", { name: "09", exact: true }).click();
    await page.getByRole("combobox", { name: "นาที", exact: true }).click();
    await page.getByRole("option", { name: "37", exact: true }).click();
    await button("ใช้เวลานี้").click();
    assert.equal(await time.inputValue(), "09:37");
    await dialog.getByRole("button", { name: /ล้างวันและเวลา ·/ }).click();
    assert.equal(await time.inputValue(), "");
    await waitDay("");
    assert.equal(await date.inputValue(), "");
    await button("ยืนยันมอบหมาย", dialog).click();
    await dialog.waitFor({ state: "hidden" });
    const current = async () =>
      (await root.get()).deals.find((t) => t.id === "c1-d0");
    assert.equal((await current()).owner, bd.id);
    assert.equal((await current()).due, "");
    await page.getByText("รอ BD รับเรื่อง", { exact: true }).first().waitFor();
    await page.getByText("BD ยังไม่กดรับเรื่อง", { exact: true }).waitFor();
    assert.equal(await page.getByText("ผู้รับที่ยืนยัน", { exact: true }).count(), 0);
    await capture("waiting-small");
    await page.setViewportSize({ width: 1200, height: 844 });
    await capture("waiting");

    await open("bd", 360);
    assert(
      !(await page.locator(".detail-main").innerText()).includes(
        "พร้อมเริ่มเดือนหน้า",
      ),
    );
    await capture("recipient");
    await button("รับเรื่อง").click();
    await button("รับเรื่อง").waitFor({ state: "detached" });
    assert((await current()).acceptedAt);
    const due = new Date(Date.now() + 86400000).toISOString();
    await bd.cmd("deal.work", {
      id: unowned.id,
      version: (await current()).version,
      stage: "returned",
      text: "พื้นที่ที่ต้องการ",
      due,
    });
    await rm.cmd("deal.more", {
      id: unowned.id,
      version: (await current()).version,
      text: "ขนาดสองไร่",
      due,
    });
    await page.goto(address + "?as=bd&cohort=c1&view=work");
    await page.getByRole("button", { name: /แจ้งเตือนของฉัน/ }).click();
    const notice = page
      .locator(".work-alert")
      .filter({ hasText: "RM ตอบข้อมูลแล้ว" });
    await notice.waitFor();
    assert.equal(await notice.count(), 1);
    await capture("reply");
    await notice.click();
    await page.waitForURL(
      ({ searchParams }) =>
        searchParams.get("view") === "deals" &&
        searchParams.get("id") === unowned.id,
    );
    await page
      .getByText(/ขนาดสองไร่/)
      .first()
      .waitFor();
    await button("คืนหัวหน้าทีม").click();
    await submit("ยืนยันส่งคืน", "ต้องการผู้เชี่ยวชาญประจำพื้นที่");
    assert.equal((await current()).owner, "");
    await open("root", 1366);
    await button("เปลี่ยนเป็นโหมดกลางคืน").click();
    await page
      .getByText(/ต้องการผู้เชี่ยวชาญประจำพื้นที่/)
      .first()
      .waitFor();
    await capture("returned");
    await button("แชตกับ RM").click();
    await page.waitForURL(
      ({ searchParams }) =>
        searchParams.get("view") === "team" &&
        searchParams.get("owner") === "c1-rm",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · manager asks RM, mobile allocation, BD pickup and return, supervisor follows up in team chat",
    );
  } finally {
    await browser.close();
  }
}
