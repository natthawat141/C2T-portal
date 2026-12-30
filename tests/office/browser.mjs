import { verifySlowReads } from "./workspace-state.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync } from "node:fs";
import { sandbox, address, memberAddress } from "./sandbox.mjs";
const output = ".local/qa/verified";
mkdirSync(output, { recursive: true });
const button = (p, name) =>
  p
    .getByRole("button", { name, exact: typeof name === "string" })
    .or(p.getByRole("tab", { name, exact: typeof name === "string" }));
const click = (p, name) => button(p, name).first().click();
const visible = async (p, text) =>
  p.getByText(text, { exact: true }).first().waitFor();
const location = (account, q) =>
  address +
  "?" +
  (account ? "as=" + account + "&" : "") +
  "view=" +
  q +
  (q.includes("cohort=") ? "" : "&cohort=c1");
const submitDialog = async (p) => {
  const dialog = p
    .getByRole("dialog")
    .filter({ has: p.locator("button[type=submit]") })
    .last();
  await dialog.waitFor();
  await dialog.locator("button[type=submit]").last().click();
  await dialog.waitFor({ state: "hidden" });
};
const send = async (p, text) => {
  const field = p.getByRole("textbox", { name: /^ส่งถึง / });
  await field.fill(text);
  await click(p, "ส่ง");
  await p.getByRole("log").getByText(text, { exact: true }).first().waitFor();
};
await sandbox(async (role) => {
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
    headless: true,
  });
  const errors = [],
    pages = [];
  let current;
  async function open(account, q, width = 1366, height = 850) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
      locale: "th-TH",
    });
    pages.push([account, page]);
    current = page;
    page.setDefaultTimeout(10500);
    page.on("pageerror", (e) => errors.push([account, e.message]));
    page.on("response", (r) => {
      if (
        r.status() >= 400 &&
        r.url().includes("/api/v1/office/") &&
        !r.url().endsWith("/session")
      )
        errors.push([account, r.status(), new URL(r.url()).pathname]);
    });
    await page.goto(
      q === null ? address + "?as=" + account : location(account, q),
    );
    await page.getByRole("main").waitFor();
    return page;
  }
  async function snap(page, name) {
    current = page;
    await page
      .getByText("กำลังเปิดงาน", { exact: true })
      .waitFor({ state: "hidden" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: output + "/" + name + ".png",
      animations: "disabled",
    });
    const overflow = await page.evaluate(() => [
      document.documentElement.scrollWidth,
      window.innerWidth,
    ]);
    assert(
      overflow[0] <= overflow[1] + 1,
      name + " horizontal overflow " + overflow,
    );
  }
  try {
    await verifySlowReads(browser);
    const root = await open("root", null);
    await root.locator(".desk-rows button").first().waitFor();
    assert.equal(await root.locator(".desk-rows button").count(), 2);
    await snap(root, "pick");
    await click(root, /รุ่น 1 · Founding Edition/);
    await root.waitForURL(/cohort=c1.*view=work/);
    await snap(root, "today");
    await click(root, "คู่มือการใช้งาน");
    const guide = root.getByRole("dialog", { name: "คู่มือการใช้งาน" });
    const topic = guide.getByRole("textbox", { name: "ค้นหาวิธีใช้งาน" });
    await topic.fill("zz-nothing-here");
    await guide
      .getByRole("status")
      .filter({ hasText: "ไม่พบหัวข้อที่ค้นหา" })
      .waitFor();
    await click(guide, "ล้างการค้นหา");
    await topic.fill("กลุ่มย่อย");
    await click(guide, "สร้างกลุ่มแชตและรับงานบนบอร์ด");
    await guide.getByText(/ส่งผ่านเคสธุรกิจตามที่สมาชิกอนุญาต/).waitFor();
    await click(guide, "ทุกบท");
    await topic.fill("มอบหมาย");
    await snap(root, "guide-search");
    await click(guide, "มอบหมายงานให้ RM และตรวจภาระงาน");
    const beforeGuide = root.url();
    const writes = [];
    const capture = (req) => {
      if (req.method() === "POST" && req.url().includes("/office/"))
        writes.push(req.url());
    };
    root.on("request", capture);
    await click(guide, "มอบหมายซ้ำทั้งชุด");
    await guide.getByText(/ลองอีกครั้ง/).waitFor();
    await click(guide, "ตรวจเหตุผลและรายชื่อที่ข้าม");
    await guide.getByText(/เรียนแล้ว 1\//).waitFor();
    await snap(root, "guide-assignment");
    await click(guide, "ทุกบท");
    assert.equal(await topic.inputValue(), "มอบหมาย");
    await root.keyboard.press("Escape");
    await guide.waitFor({ state: "hidden" });
    root.off("request", capture);
    assert.deepEqual(writes, []);
    assert.equal(root.url(), beforeGuide);
    await click(root, "คู่มือการใช้งาน");
    await guide.getByText(/เรียนแล้ว 1\//).waitFor();
    await click(guide, "ปิดคู่มือ");
    console.log(
      "OK · guide search, retry, completion, close with no action request and restore progress",
    );
    await click(root, /^งานติดตามเกินกำหนด/);
    await root.waitForURL(/tab=overdue/);
    await visible(root, "Wu Fang");
    await snap(root, "tasks");
    await root.setViewportSize({ width: 973, height: 800 });
    await root.getByRole("columnheader", { name: "สถานะ / ผู้รับงาน" }).waitFor();
    await snap(root, "tasks-tablet");
    assert(
      await root
        .locator(".grid-scroll")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    );
    await root.setViewportSize({ width: 1366, height: 850 });
    await root.locator(".toolbar input").first().fill("Wu Fang");
    await click(root, "เปิดงาน");
    await visible(root, "ประวัติงาน");
    await snap(root, "task-review");
    await root.keyboard.press("Escape");
    await root.getByRole("dialog").waitFor({ state: "hidden" });
    assert.equal(
      await root.locator(".toolbar input").first().inputValue(),
      "Wu Fang",
    );
    await root.goto(location("", "members"));
    await click(root, "หน้าถัดไป");
    const footer = await root.locator(".pager > span").last().innerText();
    assert.match(footer, /21–40/);
    const rows = root.locator(".grid-scroll");
    await rows.evaluate((el) => (el.scrollTop = 256));
    await rows.locator("tbody .row-open").nth(7).click();
    await visible(root, "การดูแลในรุ่น 1");
    await root.locator(".crumb").click();
    assert.equal(
      await root.locator(".pager > span").last().innerText(),
      footer,
    );
    assert(await rows.evaluate((el) => el.scrollTop > 0));
    await root.goto(location("", "members&id=c1-e101"));
    await visible(root, "รอตรวจทะเบียนรุ่น 1");
    await snap(root, "registration");
    await root.setViewportSize({ width: 390, height: 844 });
    await snap(root, "registration-small");
    await root.setViewportSize({ width: 1366, height: 850 });
    await root.goto(location("", "members&id=c1-e1"));
    await visible(root, "การดูแลในรุ่น 1");
    await snap(root, "member-overview");
    await click(root, "การเรียน");
    await root
      .locator(".sub-options")
      .getByText("แบบสำรวจ", { exact: true })
      .click();
    await root.waitForURL(/section=surveys/);
    await root.goto(location("", "report"));
    await click(root, /^ปิดงานทันกำหนดเดิม/);
    await snap(root, "timing");
    const adminState = await (await role("root")).get();
    for (const key of ["onTime", "lateFinish", "dueOpen"]) {
      const metric = adminState.insights.tasks.find((t) => t.id === key);
      await click(root, "เปิด " + metric.name);
      await root.waitForURL(new RegExp("view=tasks.*tab=" + key));
      await root.locator(".list-wrap").waitFor();
      if (metric.value) await root.locator("tbody tr").first().waitFor();
      assert.equal(await root.locator("tbody tr").count(), metric.value);
      await root.locator(".crumb").click();
      await root.waitForURL(/view=report.*tab=service/);
    }
    await root.goto(location("", "tasks&cohort=unavailable&id=ignored"));
    await visible(root, "ลิงก์เดิมระบุรุ่นหรือสิทธิ์ที่เปิดไม่ได้ กรุณาเลือกใหม่");
    await click(root, /รุ่น 2 · Executive Edition/);
    await root.waitForURL(/cohort=c2.*view=work/);
    assert(!root.url().includes("ignored"));
    await root.close();
    const small = await open("rm", null, 390, 844);
    await click(small, "งานของฉันทุกรุ่น");
    await small.locator(".desk-rows button").first().waitFor();
    await snap(small, "personal");
    await small.locator(".desk-rows button").first().click();
    await visible(small, "ประวัติงาน");
    await snap(small, "mobile-detail");
    await click(small, "ปิดรายละเอียดงาน");
    await visible(small, "งานของฉันทุกรุ่น");
    await small.goto(location("", "tasks"));
    await visible(small, "Wu Fang");
    await snap(small, "mobile-tasks");
    await small.setViewportSize({ width: 320, height: 760 });
    await snap(small, "smallest-tasks");
    await small.close();
    console.log(
      "OK · scoped start, work filters, drawer, paging, profile, report denominators, invalid link and personal queue",
    );
    const service = await open("service", "work");
    const serviceData = await (await role("service")).get();
    const received = serviceData.cases.filter(
      (t) => t.state !== "resolved" && (t.toMe || (!t.owner && !t.offered)),
    );
    if (received.length) {
      await click(service, /^เคสรอรับเรื่อง/);
      await service.waitForURL(/view=cases.*filter=received/);
      await service.locator("tbody tr").first().waitFor();
      assert.equal(await service.locator("tbody tr").count(), received.length);
    }
    await service.close();
    const lead = await open("lead", "report&cohort=c2");
    await visible(lead, "รุ่น 2 · Executive Edition");
    await snap(lead, "lead-cohort2");
    await click(lead, /Founding Cohort Briefing · ยืนยันแล้วไม่มา/);
    await lead.locator('main input[type="checkbox"]').first().waitFor();
    const checks = lead.locator('main input[type="checkbox"]');
    assert.equal(
      await checks.count(),
      3,
      "2 missed participants plus select-all",
    );
    await checks.last().check();
    await click(lead, /^มอบหมาย 1 คน/);
    await lead.getByRole("dialog").waitFor();
    await snap(lead, "handover");
    await lead.keyboard.press("Escape");
    await lead.getByRole("dialog").waitFor({ state: "hidden" });
    await click(lead, "เปลี่ยนรุ่น");
    await lead
      .getByText(/รุ่น 1 · Founding Edition/)
      .last()
      .click();
    await lead.waitForURL(/cohort=c1/);
    assert.equal(await lead.locator("main input:checked").count(), 0);
    assert(!lead.url().includes("c2-"));
    console.log(
      "OK · cohort switch clears selection after drilling into missed RSVPs",
    );
    await lead.goto(location("", "report&cohort=c2"));
    await click(lead, /Founding Cohort Briefing · ยืนยันแล้วไม่มา/);
    await lead.locator("main input[type=checkbox]").last().check();
    await click(lead, /^มอบหมาย 1 คน/);
    const jobName = "ทวนเวลานัดสำหรับผู้ที่ยืนยันแล้วไม่ได้มา";
    const modal = lead.getByRole("dialog");
    await modal.getByRole("textbox", { name: /ชื่องาน/ }).fill(jobName);
    await modal
      .locator("textarea")
      .first()
      .fill("ทบทวนนัดกับสมาชิกและยืนยันก่อนส่งแผนที่");
    await modal.locator("button[type=submit]").click();
    await visible(lead, jobName);
    await visible(lead, "ภาระงานก่อนและหลังมอบหมาย");
    await snap(lead, "assignment-review");
    await submitDialog(lead);
    const book = await role("lead", "c2");
    const assigned = await book.get();
    const job = assigned.tasks.find((t) => t.subject === jobName);
    assert(job && job.state === "pending");
    const person = assigned.staff.find((x) => x.id === job.owner);
    const user = await open(person.account, "tasks&cohort=c2");
    await user
      .getByRole("row")
      .filter({ hasText: jobName })
      .getByRole("button", { name: "ดูและรับ", exact: true })
      .click();
    await click(user, "รับงาน");
    await button(user, "แชตกับสมาชิก").waitFor();
    await snap(user, "accepted");
    await click(user, "นัดครั้งถัดไป");
    const date = user.locator(".mantine-DateInput-input");
    await date.fill("2030-01-01");
    await date.blur();
    const clock = user.locator('input[type="time"]');
    await clock.fill("23:30");
    await user
      .getByText(/นอกเวลาที่สมาชิกสะดวก/)
      .first()
      .waitFor();
    await clock.fill("14:00");
    await user
      .getByText(/นอกเวลาที่สมาชิกสะดวก/)
      .first()
      .waitFor({ state: "hidden" });
    await click(user, "ยกเลิก");
    await button(user, "แชตกับสมาชิก").waitFor();
    await click(user, "แชตกับสมาชิก");
    await user.waitForURL(/view=chats/);
    assert.equal(
      new URL(user.url()).searchParams.get("id"),
      "rm." + job.person,
    );
    await user.goBack();
    await lead.goto(location("", "tasks&cohort=c2&id=" + job.id));
    await click(lead, "ขอความคืบหน้า");
    await lead.getByLabel(/ฝากถึงผู้รับงาน/).fill("ขอทราบผลนัดล่าสุด");
    await submitDialog(lead);
    await button(lead, "รอผู้รับงานอัปเดต").waitFor();
    await user.reload();
    await visible(user, "ขอทราบผลนัดล่าสุด");
    await click(user, "บันทึกความคืบหน้า");
    await user
      .getByLabel(/ทำอะไรแล้วและเหลืออะไรต่อ/)
      .fill("ส่งรายละเอียดแล้ว รอการยืนยัน");
    await submitDialog(user);
    await lead.reload();
    await visible(lead, "ส่งรายละเอียดแล้ว รอการยืนยัน");
    await button(lead, "ขอความคืบหน้า").waitFor();
    assert.equal(
      (await book.get()).tasks.find((t) => t.id === job.id).state,
      "active",
    );
    await click(user, "บันทึกผลและปิดงาน");
    const closing = user.getByRole("dialog", { name: "บันทึกผลและปิดงาน" });
    const result = closing.getByLabel(/ผลการติดต่อและสิ่งที่รับปาก/);
    const reference = closing.getByLabel(/หลักฐานอ้างอิง/);
    const outcome = "สมาชิกยืนยันแล้วและได้รับแผนที่";
    const evidence = "แชต RM วันที่ 8 ม.ค. เวลา 14.00 น.";
    await result.fill(outcome);
    await reference.fill("a".repeat(600));
    await click(closing, "ตรวจรายการ");
    await closing
      .getByRole("alert")
      .filter({ hasText: /เกิน 600/ })
      .waitFor();
    await reference.fill(evidence);
    await snap(user, "evidence-form");
    await click(closing, "ตรวจรายการ");
    await closing.getByText(/สมาชิกจะไม่ได้รับข้อความ/).waitFor();
    await closing
      .getByRole("region", { name: "ตรวจผลก่อนปิดงาน" })
      .filter({ hasText: evidence })
      .waitFor();
    assert.equal(
      (await book.get()).tasks.find((t) => t.id === job.id).state,
      "active",
    );
    await click(closing, "กลับไปแก้");
    assert.equal(await result.inputValue(), outcome);
    assert.equal(await reference.inputValue(), evidence);
    await user.setViewportSize({ width: 320, height: 640 });
    await click(closing, "ตรวจรายการ");
    await button(closing, "ยืนยันปิดงาน").waitFor();
    await snap(user, "evidence-review-320");
    await submitDialog(user);
    await visible(user.getByRole("dialog"), "ปิดงานแล้ว");
    await lead.reload();
    await lead.locator(".task-next").filter({ hasText: evidence }).waitFor();
    await snap(lead, "evidence-lead");
    const closedJob = (await book.get()).tasks.find((t) => t.id === job.id);
    assert.equal(closedJob.state, "done");
    assert.equal(
      closedJob.history.at(-1).reason,
      outcome + "\nอ้างอิง · " + evidence,
    );
    console.log(
      "OK · lead drills in, previews assignment, RM accepts, opens correct conversation, returns and closes with evidence",
    );
    current = lead;
    await lead.goto(location("", "report&cohort=c2&tab=business"));
    await button(lead, "รอ RM ติดต่อ").waitFor();
    await snap(lead, "business");
    await click(lead, "รอ RM ติดต่อ");
    await lead.waitForURL(/view=needs/);
    await lead.locator("main tbody tr").first().waitFor();
    assert.equal(await lead.locator("main tbody tr").count(), 1);
    await lead.goto(location("", "report&cohort=c2&tab=events"));
    await click(lead, "ส่งออกยอดรวม");
    const download = lead.waitForEvent("download");
    await submitDialog(lead);
    const exported = await download;
    const contents = readFileSync(await exported.path(), "utf8");
    assert(
      contents.includes("รุ่น 2 · Executive Edition") &&
        contents.includes("Founding Cohort Briefing") &&
        contents.includes("ยืนยันแล้วลา"),
    );
    assert(!/Founding Edition|Chen Wei|M-0001|\+1202|@c2t.test/.test(contents));
    console.log(
      "OK · exact cohort export without member fields and scoped pipeline drill-through",
    );
    await user.close();
    await lead.close();
    const rm = await open("rm", "chats&id=rm.c1-e1", 1280, 790);
    const member = await open("c1-e1", "chats&id=rm.c1-e1", 390, 844);
    const message = "ขอบคุณที่แจ้งครับ ขอแผนที่ด้วยครับ";
    await send(member, message);
    await visible(rm, message);
    await snap(rm, "rm-inbox");
    const answer = "ยินดีค่ะ เจอกันที่จุดลงทะเบียนค่ะ";
    await send(rm, answer);
    await visible(member, answer);
    await snap(member, "member-inbox");
    const g = await role("c1-e1"),
      p = await role("programme");
    const group = (await g.get()).chat.threads.find((x) => x.kind === "class");
    assert(group);
    const officer = await open("programme", "chats&tab=groups&id=" + group.id);
    const meet = "ทีมหลักสูตรรอที่อาคาร A ค่ะ";
    await send(officer, meet);
    current = member;
    await member.goto(location("", "chats&tab=groups&id=" + group.id));
    await visible(member, meet);
    await snap(member, "group-member");
    console.log(
      "OK · live in-app RM exchange and staff reply in an official room on mobile",
    );
    const client = await open("c1-e1", "portal", 390, 844);
    client.setDefaultTimeout(20000);
    await click(client, "เปิดเมนู");
    await click(client, "คู่มือการใช้งาน");
    await client.locator('[data-lesson="portal-calendar"]').waitFor();
    assert.equal(await client.locator('[data-lesson="assign"]').count(), 0);
    assert.equal(await client.locator('[data-lesson="team"]').count(), 0);
    await snap(client, "guide-member-portal");
    await click(client, "ปิดคู่มือ");
    await click(client, "แชตกับ RM");
    await client.waitForURL(memberAddress + "**");
    const field = client.locator(".chat-composer textarea").first();
    await field.waitFor();
    await visible(client.getByRole("log"), answer);
    const realMessage = "ขอข้อมูลที่จอดรถด้วยครับ";
    await field.fill(realMessage);
    await client.reload();
    await field.waitFor();
    assert.equal(await field.inputValue(), realMessage);
    await client.locator(".chat-composer button[type=submit]").click();
    await visible(rm, realMessage);
    const direction = "จอดรถได้ที่ชั้น B1 ค่ะ";
    await send(rm, direction);
    await visible(client.getByRole("log"), direction);
    await snap(client, "member-app-rm");
    await click(client, "กลับรายการแชต");
    await snap(client, "member-app-inbox");
    const language = client.locator(".club-language");
    await language.selectOption("en");
    await client.getByRole("heading", { name: "Chats", exact: true }).waitFor();
    await language.selectOption("zh");
    await client.reload();
    await client.getByRole("heading", { name: "聊天", exact: true }).waitFor();
    await click(client, "使用指南");
    await click(client, "联系客户经理");
    await click(client, "我的客户经理");
    await client.getByText(/已完成 1\//).waitFor();
    await snap(client, "guide-chat-zh");
    await click(client, "打开客户经理对话");
    await visible(client.getByRole("log"), direction);
    const zhDraft = "我会准时到，谢谢。";
    await field.fill(zhDraft);
    await click(client, "返回聊天列表");
    await snap(client, "member-app-zh");
    await language.selectOption("th");
    await client.locator(".club-row").filter({ hasText: direction }).click();
    assert.equal(await field.inputValue(), zhDraft);
    await field.fill("");
    await click(client, "กลับรายการแชต");
    console.log(
      "OK · localized inbox retains the draft in the right room across language changes",
    );
    await client.locator(".club-row").filter({ hasText: group.name }).click();
    await visible(client.getByRole("log"), meet);
    const groupText = "ผมถึงจุดลงทะเบียนแล้วครับ";
    await field.fill(groupText);
    await client.locator(".chat-composer button[type=submit]").click();
    await visible(officer, groupText);
    await snap(client, "member-app-group");
    await p.cmd("room.send", {
      room: group.id,
      text: "จุดรับบัตร",
      file: {
        name: "map.png",
        mime: "image/png",
        data: "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
      },
    });
    await click(client, "แตะเพื่อเปิดรูป · map.png");
    const lightbox = client.locator("dialog.club-picture[open]");
    await lightbox.waitFor();
    assert(
      await lightbox
        .locator("img")
        .evaluate((n) => n.complete && n.naturalWidth === 1),
    );
    await lightbox.getByRole("button", { name: "ปิด", exact: true }).click();
    await lightbox.waitFor({ state: "hidden" });
    console.log("OK · authenticated attachment preview in a member group");
    await click(client, "กลับรายการแชต");
    await click(client, "สร้างกลุ่มย่อย");
    const name = "เพื่อนกลุ่มเดินทาง";
    await client.locator("dialog[open] input[placeholder*='นัดพบ']").fill(name);
    await client
      .locator("dialog[open] .club-contacts label")
      .filter({ hasText: "Zhang Lin" })
      .first()
      .click();
    await click(client, "ส่งคำเชิญ 1 คน");
    await client.getByRole("heading", { name, exact: true }).waitFor();
    const invitee = await open("c1-e5", "portal", 360, 780);
    await invitee.goto(memberAddress + "?as=c1-e5");
    await invitee.locator(".club-row").filter({ hasText: name }).click();
    await click(invitee, "เข้าร่วมกลุ่ม");
    await invitee.locator(".chat-composer textarea").first().waitFor();
    await snap(invitee, "member-app-circle");
    const admin = await role("root");
    assert(!(await admin.get()).chat.threads.some((x) => x.name === name));
    await invitee.close();
    await client.close();
    console.log(
      "OK · separate member app ↔ RM and group, draft persistence, private group invitation and consent",
    );
    current = officer;
    await officer.goto(location("", "surveys&kind=new"));
    await officer.getByRole("combobox", { name: "เลือกแม่แบบ" }).click();
    await officer
      .getByRole("option", { name: "หลังกิจกรรม", exact: true })
      .click();
    const title = "ประเมินกิจกรรมสำหรับทดสอบ";
    await officer.getByLabel("ชื่อแบบสำรวจ").fill(title);
    const grip = officer.getByRole("separator", {
      name: "ปรับความกว้างเมนูด้านข้าง",
    });
    await grip.press("Home");
    await click(officer, "เปลี่ยนเป็นโหมดกลางคืน");
    await grip.press("Enter");
    assert.equal(await officer.getByLabel("ชื่อแบบสำรวจ").inputValue(), title);
    await officer
      .getByRole("combobox", { name: "กิจกรรม", exact: true })
      .click();
    await officer.locator('[role=option]:visible[value="c1-s1"]').click();
    await officer.getByRole("spinbutton", { name: /คะแนนเสริม/ }).fill("1");
    await snap(officer, "new-survey");
    await click(officer, "เปลี่ยนเป็นโหมดกลางวัน");
    await click(officer, "เก็บร่าง");
    await button(officer, "เปิดรับคำตอบ").waitFor();
    await click(officer, "เปิดรับคำตอบ");
    await submitDialog(officer);
    const poll = (await p.get()).surveys.find((x) => x.title === title);
    assert(
      poll && poll.status === "open" && poll.questions.length === 3,
      "survey open",
    );
    const callbackBefore = (await g.get()).needs.length;
    current = member;
    await member.goto(location("", "portal&tab=learning&id=" + poll.id));
    const form = member.locator(".survey-form");
    const th = async () => {
      await form.getByRole("combobox", { name: "ภาษาแบบสำรวจ" }).click();
      await member.getByRole("option", { name: "ไทย", exact: true }).click();
    };
    await th();
    await form.locator(".survey-scale label").last().click();
    const feedback = "เพิ่มเวลาพบปะช่วงพักอีกสิบนาที";
    await form.locator("textarea").first().fill(feedback);
    await member.reload();
    await th();
    assert.equal(await form.locator("textarea").first().inputValue(), feedback);
    assert(await form.locator("input[type=radio]").last().isChecked());
    await snap(member, "survey-draft");
    await click(form, "ส่งคำตอบ");
    await form.waitFor({ state: "hidden" });
    const after = await g.get();
    assert.equal(after.needs.length, callbackBefore);
    assert(after.surveys.find((x) => x.id === poll.id).submitted);
    await snap(member, "survey-receipt");
    current = officer;
    await officer.reload();
    await officer
      .getByText(/ครั้งหน้าควรปรับอะไร/)
      .first()
      .click();
    await visible(officer, feedback);
    await snap(officer, "survey-results");
    console.log(
      "OK · multi-question editor, publishing, draft recovery, member receipt, feedback without CRM callback",
    );
    const callRequest = await g.cmd("member.feedback", {
      subject: "ช่วยนัดวันคุยเรื่องจัดงาน",
      description: "ข้อมูลส่วนตัวสำหรับ RM เท่านั้น",
    });
    const leadDesk = await open("lead", "needs&id=" + callRequest.id);
    await click(leadDesk, "มอบหมายให้ติดต่อกลับ");
    const offer = leadDesk.getByRole("dialog").last();
    await offer.locator("textarea").first().fill("เช็กช่วงเวลาที่สะดวกก่อนนัด");
    await offer.locator("button[type=submit]").click();
    await submitDialog(leadDesk);
    await click(leadDesk, "ดูงานติดต่อกลับ");
    await visible(leadDesk, "ติดต่อกลับตามคำขอ");
    await button(leadDesk, "ดูคำขอ").waitFor();
    await snap(leadDesk, "callback-owner");
    const assignedCallback = (await admin.get()).tasks.find(
      (t) => t.ref === callRequest.id,
    );
    assert(assignedCallback && assignedCallback.state === "pending");
    await rm.goto(location("", "tasks&id=" + assignedCallback.id));
    await click(rm, "รับงาน");
    await button(rm, "ดูคำขอและลงผลการติดต่อ").waitFor();
    await snap(rm, "callback-agent");
    await click(rm, "ดูคำขอและลงผลการติดต่อ");
    await visible(rm, "ข้อมูลส่วนตัวสำหรับ RM เท่านั้น");
    await click(rm, "ลงผลการติดต่อ");
    await rm
      .getByRole("dialog")
      .last()
      .locator("textarea")
      .first()
      .fill("นัดคุยสัปดาห์หน้าแล้ว");
    await submitDialog(rm);
    assert.equal(
      (await g.get()).needs.find((n) => n.id === callRequest.id).status,
      "contacted",
    );
    assert.equal(
      (await admin.get()).tasks.find((t) => t.id === assignedCallback.id).state,
      "done",
    );
    await leadDesk.reload();
    await visible(leadDesk, "เหตุที่ต้องติดตามสิ้นสุดแล้ว ดูผลล่าสุดในประวัติงาน");
    assert.equal(await button(leadDesk, "เปิดงานใหม่").count(), 0);
    await leadDesk.close();
    await rm.close();
    console.log(
      "OK · member request, lead assignment, RM callback, recorded result and completed task in both views",
    );
    await officer.goto(location("", "attendance&event=c1-s1"));
    await button(officer, "ใบสำรอง").waitFor();
    await officer.evaluate(() => {
      window.print = () => {};
    });
    await click(officer, "ใบสำรอง");
    await submitDialog(officer);
    await officer.emulateMedia({ media: "print" });
    await officer.locator(".office-paper-roster tbody tr").first().waitFor();
    const roster = await officer.locator("body").innerText();
    assert(roster.includes("C2T-01-0001") && roster.includes("Chen Wei"));
    assert.equal(
      await officer.locator(".office-paper-roster tbody tr").count(),
      100,
    );
    assert(!/\+1202|@c2t.test|คิวติดตาม|สลับบทบาท|รหัสผ่าน/.test(roster));
    await officer.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await officer
      .locator(".office-paper-roster")
      .waitFor({ state: "detached" });
    await officer.emulateMedia({ media: "screen" });
    console.log(
      "OK · standby print uses all 100 invitations without contacts and cleans up after printing",
    );
    const director = await open("director", "scores");
    await director.locator("main table").first().waitFor();
    assert.equal(await button(director, /^แชตสมาชิก/).count(), 0);
    await snap(director, "director-gradebook");
    const gradeTable = director.locator(".grade-table");
    const gradeRows = gradeTable.locator("tbody tr");
    const grades = await (await role("director")).get();
    const { transcripts } = grades.gradebook;
    const opening = grades.meetings.find((m) => m.title === "Opening Forum");
    for (const width of [1106, 973, 390, 320]) {
      await director.setViewportSize({
        width,
        height: width === 320 ? 640 : 844,
      });
      await snap(director, "director-gradebook-" + width);
      const total = gradeTable.getByRole("columnheader", {
        name: "รวม",
        exact: true,
      });
      await total.waitFor();
      assert(
        await total.evaluate((th) => {
          const table = th.closest(".grade-table");
          return (
            table.scrollWidth <= table.clientWidth + 1 &&
            th.getBoundingClientRect().right <=
              table.getBoundingClientRect().right + 1
          );
        }),
        "gradebook must show totals without horizontal scrolling at " + width,
      );
    }
    await director
      .getByRole("combobox", { name: "คาบที่จัดการ", exact: true })
      .click();
    await director.getByRole("option", { name: /Opening Forum/ }).click();
    await director.waitForURL(
      (url) => url.searchParams.get("event") === opening.id,
    );
    const gradeFilter = director.getByRole("combobox", {
      name: "กรองผลสะสม",
      exact: true,
    });
    await gradeFilter.click();
    await director
      .getByRole("option", { name: "รับรองแล้ว", exact: true })
      .click();
    assert.equal(
      await gradeRows.count(),
      transcripts.filter((t) => t.certified).length,
    );
    await gradeFilter.click();
    await director
      .getByRole("option", { name: "ทุกสถานะ", exact: true })
      .click();
    await director.getByLabel("ค้นหาผู้เรียน", { exact: true }).fill("C2T-01-0001");
    await gradeRows.getByText("Chen Wei", { exact: true }).waitFor();
    assert.equal(await gradeRows.count(), 1);
    const learner = gradeRows.first().locator("td:first-child button");
    await learner.press("Enter");
    const proof = director
      .getByRole("dialog")
      .filter({ has: button(director, "ปิดหลักฐาน") });
    await proof
      .getByText(/Chen Wei/)
      .first()
      .waitFor();
    assert.equal(new URL(director.url()).searchParams.get("event"), opening.id);
    const lessonPicker = proof.getByRole("combobox", { name: "ดูหลักฐานของคาบ" });
    assert.match(await lessonPicker.inputValue(), /Opening Forum/);
    await lessonPicker.click();
    await director.getByRole("option", { name: /China Market Lab/ }).click();
    assert.match(await lessonPicker.inputValue(), /China Market Lab/);
    await snap(director, "director-gradebook-proof");
    await director.keyboard.press("Escape");
    await proof.waitFor({ state: "hidden" });
    await learner.and(director.locator(":focus")).waitFor();
    assert.equal(await gradeRows.count(), 1);
    assert.equal(new URL(director.url()).searchParams.get("event"), opening.id);
    await click(director, "ล้างคำค้น");
    assert.equal(await gradeRows.count(), transcripts.length);
    await director.setViewportSize({ width: 1366, height: 850 });
    await director.goto(location("", "scores"));
    await gradeTable.waitFor();
    console.log(
      "OK · gradebook totals fit 320–1106 px, lesson, filter, student ID and focus after evidence",
    );
    const exec = await open("exec", "report&cohort=c1");
    await visible(exec, "รุ่น 1 · Founding Edition");
    await visible(exec, "ยืนยันแล้วลา 5");
    await snap(exec, "executive");
    const content = await exec.locator("body").innerText();
    assert(!/Chen Wei|M-0001|\+1202|@c2t.test/.test(content));
    await click(exec, "คู่มือการใช้งาน");
    await exec.locator('[data-lesson="report"]').waitFor();
    assert.deepEqual(
      await exec
        .locator("[data-lesson]")
        .evaluateAll((nodes) => nodes.map((n) => n.dataset.lesson).sort()),
      ["ai", "knowledge", "report", "work"],
    );
    await click(exec, "อ่านรายงานโดยไม่ปะปนหลายรุ่น");
    await snap(exec, "guide-aggregate");
    await click(exec, "เปิดรายงาน");
    await exec.getByRole("dialog").waitFor({ state: "hidden" });
    console.log(
      "OK · member and executive guide boundaries, Chinese practice and real chat destination",
    );
    assert.deepEqual(errors, []);
    console.log(
      "OK · director can review scores, executive sees aggregate only, clean runtime",
    );
  } catch (error) {
    for (const [name, page] of pages.filter(([, p]) => !p.isClosed())) {
      console.error(name, page.url());
      await page
        .screenshot({ path: output + "/fail-" + name + ".png" })
        .catch(() => {});
      if (page === current || pages.length < 3)
        console.error(
          (
            await page
              .locator("body")
              .ariaSnapshot()
              .catch(() => "")
          ).slice(-1550),
        );
    }
    console.error(errors);
    throw error;
  } finally {
    await browser.close();
  }
}, true);
