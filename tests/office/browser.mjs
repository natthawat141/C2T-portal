import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { sandbox, address } from "./sandbox.mjs";
const output = ".local/qa/verified";
mkdirSync(output, { recursive: true });
const button = (p, name) =>
  p.getByRole("button", { name, exact: typeof name === "string" });
const click = (p, name) => button(p, name).first().click();
const visible = async (p, text) =>
  p.getByText(text, { exact: true }).first().waitFor();
const location = (account, q) =>
  address + "?" + (account ? "as=" + account + "&" : "") + "view=" + q;
const submitDialog = async (p) => {
  const dialog = p.getByRole("dialog").last();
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
    await page.goto(location(account, q));
    await page.getByRole("main").waitFor();
    return page;
  }
  async function snap(page, name) {
    current = page;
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
    current = officer;
    await officer.goto(location("", "surveys&kind=new"));
    await officer.getByLabel("เลือกแม่แบบ").selectOption("after");
    const title = "ประเมินกิจกรรมสำหรับทดสอบ";
    await officer.getByLabel("ชื่อแบบสำรวจ").fill(title);
    await officer
      .getByRole("combobox", { name: "กิจกรรม", exact: true })
      .selectOption("c1-s1");
    await officer.getByRole("spinbutton", { name: /คะแนนเสริม/ }).fill("1");
    await snap(officer, "new-survey");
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
    const th = async () => form.getByLabel("ภาษาแบบสำรวจ").selectOption("th");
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
    const director = await open("director", "scores");
    await director.locator("main table").first().waitFor();
    assert.equal(await button(director, /^แชตสมาชิก/).count(), 0);
    await snap(director, "director-gradebook");
    const exec = await open("exec", "report&cohort=c1");
    await visible(exec, "รุ่น 1 · Founding Edition");
    await snap(exec, "executive");
    const content = await exec.locator("body").innerText();
    assert(!/Chen Wei|M-0001|\+1202|@c2t.test/.test(content));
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
