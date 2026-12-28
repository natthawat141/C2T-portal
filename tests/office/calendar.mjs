import assert from "node:assert/strict";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const lead = await role("lead");
  const rm = await role("rm", "c1", "R");
  const other = await role("rm2");
  const programme = await role("programme");
  const bangkokDate = (iso) =>
    new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Bangkok" }).format(
      new Date(iso),
    );
  const today = bangkokDate((await lead.get()).now);
  // Always cross a month boundary, beyond the seeded three-week schedule.
  const [year, month] = today.split("-").map(Number);
  const nextMonth = (day) =>
    new Date(Date.UTC(year, month, day)).toISOString().slice(0, 10);
  const date = nextMonth(25);
  const tomorrow = nextMonth(26);
  const at = (time, day = date) =>
    new Date(day + "T" + time + ":00+07:00").toISOString();

  // This deadline is on the previous UTC date, even on a browser outside Thailand.
  const text = "ส่งผังห้องและจุดลงทะเบียน";
  const job = await lead.cmd("internal.create", {
    to: rm.ctx.grant,
    text,
    due: at("00:15"),
  });
  const draft = (type, title, starts, ends) =>
    programme.cmd("event.save", {
      type,
      title,
      starts,
      ends,
      venue: "ห้องสยาม",
      target: "all",
    });
  const lesson = await draft("class", "การเจรจาธุรกิจ", at("08:15"), at("10:00"));
  const workshop = await draft("event", "จับคู่ธุรกิจ", at("14:00"), at("16:00"));
  const dinner = await draft(
    "network",
    "อาหารค่ำ",
    at("19:00"),
    at("00:00", tomorrow),
  );
  assert(!(await other.get()).team.jobs.some((j) => j.id === job.id));
  assert(!(await rm.get()).meetings.some((m) => m.id === lesson.id));

  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  const calendar = (page) =>
    page.getByRole("region", { name: "ปฏิทินงานและกิจกรรม" });
  const button = (page, name) =>
    calendar(page).getByRole("button", { name, exact: true });
  const day = (page, value) =>
    calendar(page).locator(`[data-calendar-date="${value}"]`);
  const entry = (page, item) =>
    calendar(page).locator(`.work-calendar-entry[data-id="${item.id}"]`);
  const open = async (actor, width = 1440) => {
    const page = await browser.newPage({
      viewport: { width, height: 850 },
      locale: "th-TH",
      timezoneId: "America/Los_Angeles",
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(15000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(address + "?as=" + actor.id + "&cohort=c1&view=work");
    await calendar(page).waitFor();
    assert.equal(await day(page, today).getAttribute("aria-current"), "date");
    assert.equal(await day(page, today).getAttribute("aria-pressed"), "true");
    return page;
  };
  const selectDate = async (page) => {
    await button(page, "เดือนถัดไป").click();
    await day(page, date).click();
    assert.equal(await day(page, date).getAttribute("aria-pressed"), "true");
  };
  const shot = async (page, name) => {
    await page.evaluate(() => document.fonts.ready);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    assert(
      await calendar(page).evaluate(
        (el) => el.scrollWidth <= el.clientWidth + 1,
      ),
    );
    await page.screenshot({
      path: ".local/qa/calendar/" + name + ".png",
      animations: "disabled",
    });
  };
  const checkLink = async (page, item, route) => {
    await entry(page, item).click();
    await page.waitForURL(({ searchParams }) =>
      Object.entries({ ...route, id: item.id }).every(
        ([key, value]) => searchParams.get(key) === value,
      ),
    );
  };
  const checkBoard = async (page, filter) => {
    await checkLink(page, job, { view: "team", tab: "board", filter });
    const card = page
      .locator(".team-job[data-selected]")
      .filter({ hasText: text });
    await card.waitFor();
    assert(await card.evaluate((node) => node === document.activeElement));
    await page
      .locator(".team-columns")
      .getByRole("group", { name: text })
      .waitFor();
  };
  const focused = async (locator) =>
    assert(await locator.evaluate((node) => node === document.activeElement));
  const checkQuickNav = async (page) => {
    const yearButton = button(page, "เลือกปี");
    await yearButton.click();
    await focused(button(page, String(year)));
    await button(page, "ช่วงปีถัดไป").click();
    await button(page, String(year + 12)).waitFor();
    await button(page, "ช่วงปีก่อนหน้า").click();
    await button(page, String(year)).press("ArrowDown");
    await focused(button(page, String(year + 3)));
    await page.keyboard.press("Enter");
    await button(page, "มกราคม " + (year + 3)).waitFor();
    await page.keyboard.press("Escape");
    await focused(yearButton);
    assert.equal(await day(page, today).getAttribute("aria-pressed"), "true");

    // Travel from Jan 31 to the last day of February without rolling into March.
    const target = year + 1;
    const jan = target + "-01-31";
    const feb = new Date(Date.UTC(target, 2, 0)).toISOString().slice(0, 10);
    await button(page, "เลือกเดือน").click();
    await button(page, "ปีถัดไป").click();
    await button(page, "มกราคม " + target).click();
    await day(page, jan).click();
    await page.keyboard.press("PageDown");
    await focused(day(page, feb));
    await page.keyboard.press("ArrowRight");
    await focused(day(page, target + "-03-01"));
    await page.keyboard.press("Home");
    const monday = new Date(Date.UTC(target, 2, 1));
    monday.setUTCDate(1 - ((monday.getUTCDay() + 6) % 7));
    await focused(day(page, monday.toISOString().slice(0, 10)));
    await page.keyboard.press("End");
    monday.setUTCDate(monday.getUTCDate() + 6);
    await focused(day(page, monday.toISOString().slice(0, 10)));
    await button(page, "กลับมาวันนี้").click();
    await focused(day(page, today));
  };

  try {
    const sender = await open(lead);
    await checkQuickNav(sender);
    await selectDate(sender);
    for (const kind of ["task", "lesson", "event"])
      await day(sender, date).locator(`i[data-kind="${kind}"]`).waitFor();
    assert.match(await entry(sender, job).innerText(), /มอบให้ /);
    assert.match(await entry(sender, lesson).innerText(), /เรียน · 08:15–10:00/);
    assert.match(await entry(sender, lesson).innerText(), /ฉบับร่าง · ห้องสยาม/);
    assert.match(
      await entry(sender, workshop).innerText(),
      /กิจกรรม · 14:00–16:00/,
    );
    await button(sender, "ดูอีก 1 รายการ").click();
    assert.deepEqual(
      await calendar(sender)
        .locator(".work-calendar-entry strong")
        .allTextContents(),
      [text, "การเจรจาธุรกิจ", "จับคู่ธุรกิจ", "อาหารค่ำ"],
    );
    await shot(sender, "sender");
    await day(sender, date).press("ArrowRight");
    assert.equal(
      await day(sender, tomorrow).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(
      await entry(sender, dinner).count(),
      0,
      "midnight end is exclusive",
    );
    await day(sender, tomorrow).press("ArrowLeft");
    await checkBoard(sender, "sent");

    const receiver = await open(rm, 320);
    const visibleDays = calendar(receiver).locator(
      "[data-calendar-date]:visible",
    );
    assert.equal(await visibleDays.count(), 7);
    await button(receiver, "เลือกเดือน").click();
    assert.equal(
      await calendar(receiver)
        .getByRole("group", { name: "เดือน" })
        .getByRole("button")
        .count(),
      12,
    );
    await shot(receiver, "receiver-quick-nav");
    await receiver.keyboard.press("Escape");
    await focused(button(receiver, "เลือกเดือน"));
    assert.equal(await visibleDays.count(), 7);
    await button(receiver, "สัปดาห์ถัดไป").click();
    assert.equal(await day(receiver, today).isVisible(), false);
    await button(receiver, "กลับมาวันนี้").click();
    assert.equal(
      await day(receiver, today).getAttribute("aria-pressed"),
      "true",
    );
    await button(receiver, "ดูทั้งเดือน").click();
    assert((await visibleDays.count()) >= 28);
    await selectDate(receiver);
    assert.match(await entry(receiver, job).innerText(), /กำหนดส่ง · 00:15/);
    assert.match(await entry(receiver, job).innerText(), /มอบโดย /);
    assert.equal(
      await calendar(receiver).locator(".work-calendar-entry").count(),
      1,
    );
    assert.equal(await day(receiver, date).locator("i[data-kind]").count(), 1);
    await shot(receiver, "receiver-month");
    await button(receiver, "ดูสัปดาห์").click();
    assert.equal(await visibleDays.count(), 7);
    await shot(receiver, "receiver-week");
    await checkBoard(receiver, "mine");

    const unrelated = await open(other);
    await selectDate(unrelated);
    assert.equal(await entry(unrelated, job).count(), 0);
    assert.equal(await day(unrelated, date).locator("i[data-kind]").count(), 0);
    await calendar(unrelated).getByText("ไม่มีรายการในวันที่เลือก").waitFor();

    const editor = await open(programme);
    await selectDate(editor);
    assert.equal(await entry(editor, job).count(), 0);
    await checkLink(editor, lesson, { view: "schedule" });
    await editor.getByRole("button", { name: "แก้ร่าง", exact: true }).waitFor();

    await lead.cmd("internal.move", {
      id: job.id,
      state: "pending",
      next: "cancelled",
      result: "ย้ายจุดลงทะเบียน",
    });
    const refreshed = await open(rm);
    await selectDate(refreshed);
    assert.equal(await entry(refreshed, job).count(), 0);
    const subject = "โทรยืนยันวันส่งเอกสาร";
    await lead.cmd("task.assign", {
      source: "care",
      ref: "",
      subject,
      owners: [],
      ids: ["c1-e1"],
      due: at("09:40"),
      reason: "ตรวจเอกสารก่อนเข้าร่วม",
    });
    const task = (await rm.get()).tasks.find(
      (item) => item.subject === subject,
    );
    assert(task);
    await refreshed.getByRole("button", { name: "อัปเดตรายการ" }).click();
    await entry(refreshed, task).waitFor();
    assert.match(await entry(refreshed, task).innerText(), /09:40/);
    await checkLink(refreshed, task, { view: "tasks" });
    await refreshed.getByText("กำหนดล่าสุด", { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log(
      "PASS · Home calendar, Bangkok dates, draft lessons and events, team visibility, board and schedule links, compact week and month",
    );
  } finally {
    await browser.close();
  }
}, true);
