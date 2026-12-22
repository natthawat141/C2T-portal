const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const { chromium } = require("playwright");
const base = new URL(process.env.PREVIEW_URL || "http://127.0.0.1:8775/");
assert.equal(base.hostname, "127.0.0.1");
const out = process.env.SHOT_DIR;
if (out) fs.mkdirSync(out, { recursive: true });

async function check() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH,
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      url.protocol.startsWith("http") &&
      (url.origin !== base.origin ||
        url.pathname.startsWith("/api/") ||
        r.method() !== "GET")
    )
      errors.push(r.method() + " " + url.pathname);
  });
  page.setDefaultTimeout(7000);
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const dlg = page.getByRole("dialog");
  const click = (name) => btn(name).click();
  const nav = (name) =>
    page.getByRole("navigation").getByText(name, { exact: true }).click();
  const row = (name) => page.locator(".op-row").filter({ hasText: name });
  const text = (name, source = page) =>
    source.getByText(name, { exact: true }).first().waitFor();
  const checkWidth = async () =>
    assert.ok(
      await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [
            ...document.querySelectorAll(
              ".op-main,.op-bar,.op-inspector,.op-detail,.op-queue,.op-sample",
            ),
          ].every((e) => e.scrollWidth <= e.clientWidth + 1),
      ),
      page.url() + " overflow",
    );
  async function shot(file) {
    await page.evaluate(async () => {
      await document.fonts.ready;
      await new Promise((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(resolve)),
      );
    });
    await checkWidth();
    if (out)
      await page.screenshot({
        path: path.join(out, file + ".png"),
        animations: "disabled",
        caret: "hide",
      });
  }
  const open = async () => {
    await page.goto(new URL("/admin/", base).href);
    await row("Roundtable").waitFor();
  };
  const publish = async () => {
    await click("ยืนยันเผยแพร่");
    await dlg.waitFor({ state: "hidden" });
  };
  try {
    await open();
    await shot("desktop");
    await click("มุมมองสมาชิก");
    await text("ยังไม่มีนัดหมายถัดไป", dlg);
    assert.doesNotMatch(await dlg.innerText(), /กลุ่มของฉัน|แบบประเมินประจำสัปดาห์/);
    await page.keyboard.press("Escape");
    await click("ดูตัวอย่างก่อนเผยแพร่");
    await text("Sino–Thai Executive Roundtable", dlg);
    assert.ok(await btn("ยืนยันเผยแพร่").isDisabled());
    await dlg.getByRole("checkbox").check();
    await shot("review");
    await publish();
    await text("รับเรื่องนี้");
    await page.reload();
    await click("มุมมองสมาชิก");
    await text("Sino–Thai Executive Roundtable", dlg);
    await page.keyboard.press("Escape");
    await click("รับเรื่องนี้");
    await click("เขียนคำตอบ");
    await dlg.getByLabel("คำตอบ", { exact: true }).fill("รอพบที่ทางเข้าฝั่งแม่น้ำครับ");
    await click("บันทึกคำตอบ");
    await text("ยังไม่มีกลุ่ม · 1");
    await click("มุมมองสมาชิก");
    await dlg.waitFor();
    assert.doesNotMatch(await dlg.innerText(), /ทางเข้าฝั่งแม่น้ำ/);
    await dlg.getByLabel("ดูในมุมของ").fill("Wang");
    await page.getByRole("option", { name: "Wang Li" }).click();
    await text("รอพบที่ทางเข้าฝั่งแม่น้ำครับ", dlg);
    await page.keyboard.press("Escape");
    assert.ok(await btn("ประกาศกลุ่ม").isDisabled());
    await page.getByRole("combobox", { name: "กลุ่มของ หลิน เหม่ย" }).click();
    await page.getByRole("option", { name: "Group C" }).click();
    await click("ประกาศกลุ่ม");
    await text("กลุ่มของฉัน · Group A", dlg);
    await publish();
    await click("เปิดแบบประเมิน");
    await text("แบบประเมินประจำสัปดาห์", dlg);
    await publish();
    await page.getByRole("checkbox").check();
    assert.ok(await btn("ยืนยันสิทธิ์").isDisabled());
    await page.getByRole("combobox", { name: "กลุ่มของผู้เรียน" }).click();
    await page.getByRole("option", { name: "Group B" }).click();
    await click("ยืนยันสิทธิ์");
    await text("กลุ่มของฉัน · Group B", dlg);
    await dlg.getByRole("button", { name: "ยืนยันสิทธิ์", exact: true }).click();
    await text("ไม่มีงานค้าง");
    await nav("ประวัติการทำงาน");
    await text("ประกาศกลุ่มแล้ว");
    await nav("ตารางเรียน");
    await click("เพิ่มนัดหมาย");
    await dlg.getByLabel("ชื่อนัดหมาย").fill("Executive dinner");
    await dlg.getByLabel("สถานที่").fill("C2T lounge");
    await dlg
      .getByLabel("รายละเอียดสำหรับผู้เรียน")
      .fill("รับประทานอาหารกับเพื่อนร่วมรุ่น");
    await dlg.getByLabel("เวลาเริ่ม").fill("13:00");
    await click("บันทึกร่าง");
    await text("เวลาเลิกต้องอยู่หลังเวลาเริ่ม");
    await dlg.getByLabel("เวลาสิ้นสุด").fill("16:00");
    await shot("edit");
    await click("บันทึกร่าง");
    await row("Executive dinner").waitFor();
    await click("เพิ่มนัดหมาย");
    await dlg.getByLabel("ชื่อนัดหมาย").fill("Conflicting event");
    await dlg.getByLabel("สถานที่").fill("Lounge");
    await dlg.getByLabel("รายละเอียดสำหรับผู้เรียน").fill("Overlap");
    await dlg.getByLabel("เวลาเริ่ม").fill("14:00");
    await dlg.getByLabel("เวลาสิ้นสุด").fill("16:30");
    await click("บันทึกร่าง");
    await text("ช่วงเวลานี้ซ้อนกับนัดอื่นในรุ่น กรุณาเปลี่ยนเวลา");
    await dlg.getByRole("button", { name: "ปิด", exact: true }).click();
    await click("ทิ้งการแก้ไข");
    await dlg.waitFor({ state: "hidden" });
    assert.equal(await row("Conflicting event").count(), 0);
    await click("แก้ไข");
    await dlg.getByLabel("ชื่อนัดหมาย").fill("Discard me");
    await page.keyboard.press("Escape");
    await click("ทิ้งการแก้ไข");
    await dlg.waitFor({ state: "hidden" });
    assert.equal(await row("Discard me").count(), 0);
    await click("ค้นหางานและผู้เรียน");
    await page.getByPlaceholder(/ค้นหาชื่อผู้เรียนหรืองาน/).fill("Wang Li");
    await page.keyboard.press("Enter");
    await page.getByRole("searchbox").waitFor();
    assert.equal(await page.getByRole("searchbox").inputValue(), "Wang Li");
    assert.equal(await page.locator(".op-detail").count(), 0);
    await click("เปลี่ยนรุ่น รุ่น 01");
    await page.getByRole("menuitem", { name: "รุ่น 02" }).click();
    await row("Welcome to C2T").waitFor();
    await nav("แบบประเมิน");
    await text("รุ่นนี้ยังไม่มีแบบประเมิน");
    await click("เปลี่ยนรุ่น รุ่น 02");
    await page.getByRole("menuitem", { name: "รุ่น 01" }).click();
    await row("Executive dinner").waitFor();
    await click("เริ่มเดโมใหม่");
    await click("เริ่มใหม่");
    await row("Roundtable").waitFor();
    await dlg.waitFor({ state: "hidden" });
    assert.equal(await row("Executive dinner").count(), 0);
    await page.reload();
    await row("Roundtable").waitFor();
    for (const width of [1024, 768, 390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      if (width < 768)
        await btn("ดูตัวอย่างก่อนเผยแพร่").waitFor({ state: "hidden" });
      await shot(width === 390 ? "phone" : "queue-" + width);
      if (width < 768) {
        await click("เปิดเมนู");
        await dlg.waitFor();
        await dlg.getByLabel("ปิดเมนู").click();
        await row("Roundtable").click();
        await btn("ดูตัวอย่างก่อนเผยแพร่").waitFor();
        await shot(width === 390 ? "detail" : "detail-" + width);
        await click("ดูตัวอย่างก่อนเผยแพร่");
        await text("ตรวจสอบก่อนยืนยัน");
        await shot(width === 390 ? "preview" : "preview-" + width);
        await page.keyboard.press("Escape");
        await click("กลับไปที่รายการ");
        await row("Roundtable").waitFor();
      }
    }
    assert.deepEqual(errors, []);
    console.log(
      "Admin passed: task queue, schedule, RM privacy, groups, survey, admission, roster, history, reset, isolated cohorts, 320–1440 px and no API calls.",
    );
  } catch (error) {
    if (out) await page.screenshot({ path: path.join(out, "failure.png") });
    console.error(errors.slice(0, 3));
    throw error;
  } finally {
    await browser.close();
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
