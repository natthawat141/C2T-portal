import { signInOnLoopback } from "./portal-login.mjs";
import assert from "node:assert/strict";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { checkAppearance } from "./office/appearance.mjs";

export async function rehearse({ url, rootEmail }) {
  assert(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
  assert.equal(rootEmail, "root@c2t.test");
  const out = resolve(".local/day/shots");
  await mkdir(out, { recursive: true });
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [],
    writes = [],
    external = [];
  const show = async (p) => (await p.locator("body").innerText()).trim();
  const exact = (p, s) =>
    p.getByText(s, { exact: true }).filter({ visible: true });
  const B = (p, s) =>
    p.getByRole("button", { name: s, exact: typeof s === "string" });
  const btn = async (p, s) => B(p, s).first().click();
  const txt = async (p, s) => exact(p, s).first().click();
  const nav = async (p, s) => {
    const item = p.locator('[data-tour-nav="' + s + '"]').first();
    if (
      !(await item.isVisible()) &&
      (await p.locator('[aria-label="เปิดเมนู"]').first().isVisible())
    )
      await p.locator('[aria-label="เปิดเมนู"]').first().click();
    await item.click();
  };
  const dlg = (p) => p.getByRole("dialog").last();
  const shot = async (p, name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out + "/" + name + ".png" });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      name + " overflow",
    );
  };
  const login = async (contact, member = false, width = 1366) => {
    const context = await browser.newContext({
      viewport: { width, height: 850 },
      locale: "th-TH",
      timezoneId: "Asia/Bangkok",
      reducedMotion: "reduce",
    });
    const p = await context.newPage();
    p.setDefaultTimeout(20000);
    p.on("pageerror", (e) => errors.push(e.message));
    await context.route("**/*", (r) => {
      const dest = new URL(r.request().url());
      if (dest.origin === url || ["blob:", "data:"].includes(dest.protocol))
        return r.continue();
      external.push(dest.hostname);
      return r.abort();
    });
    p.on("response", (r) => {
      const s = new URL(r.url());
      if (s.pathname.includes("/actions/"))
        writes.push([contact, s.pathname.split("/").at(-1), r.status()]);
    });
    await p.goto(url + (member ? "/login" : "/admin/"));
    await signInOnLoopback(p, contact);
    if (member) await p.waitForURL("**/home");
    else {
      await p.locator(".work-home").waitFor();
      assert.equal(new URL(p.url()).searchParams.get("view"), "work");
    }
    return p;
  };
  let step = "Root setup";
  try {
    const root = await login(rootEmail);
    if (!process.env.C2T_PORTAL_PARTNER) await checkAppearance(root, shot);
    let m, rm, a, b;
    const input = (p, i) =>
      dlg(p).locator("input:visible,textarea:visible").nth(i);
    const fill = async (p, i, v) => input(p, i).fill(v);
    const pick = async (p, i, v) => {
      await input(p, i).click();
      await p
        .getByRole("option", { name: v, exact: typeof v === "string" })
        .first()
        .click();
    };
    const date = (offset = 0) =>
      new Date(Date.now() + 7 * 3600000 + offset * 86400000)
        .toISOString()
        .slice(0, 10);
    const setDate = async (p, i, v) => {
      await fill(p, i, v);
      await input(p, i).press("Tab");
    };
    const ok = async (p, s) => btn(dlg(p), s);
    const waitText = async (p, s) => exact(p, s).first().waitFor();
    const timeAt = (mins) =>
      new Date(Date.now() + 7 * 3600000 + mins * 60000)
        .toISOString()
        .slice(11, 16);
    const when = (mins) =>
      new Date(Date.now() + 7 * 3600000 + mins * 60000)
        .toISOString()
        .slice(0, 10);
    const planTime = async (p, i, mins) => {
      await setDate(p, i, when(mins));
      await fill(p, i + 1, timeAt(mins));
      await input(p, i + 1).press("Tab");
    };
    const lesson = "เปิดรุ่นการค้าไทยจีน";
    const visible = (p, i) =>
      p.locator("input:visible,textarea:visible").nth(i);
    const opt = async (p, label) =>
      p
        .getByRole("option", { name: label, exact: typeof label === "string" })
        .first()
        .click();
    const survey = "ความสนใจหลังเปิดรุ่น";
    const staff = async (name, email, role) => {
      await btn(root, "เพิ่มเจ้าหน้าที่");
      await fill(root, 0, name);
      await fill(root, 1, email);
      await pick(root, 2, role);
      await ok(root, "สร้างบัญชี");
      await dlg(root).waitFor({ state: "hidden" });
    };

    await txt(root, "ตั้งค่ารุ่นแรก");
    await btn(root, "แก้รุ่น");
    await fill(root, 1, "รุ่นนำร่อง");
    await pick(root, 2, "เปิดอยู่");
    await setDate(root, 3, date());
    await setDate(root, 4, date(112));
    await ok(root, "ตรวจรายการ");
    await ok(root, "ยืนยันแก้รุ่น");
    await dlg(root).waitFor({ state: "hidden" });
    await root.goto(url + "/admin/");
    if (process.env.C2T_PORTAL_PARTNER === "1") {
      step = "Partner Network";
      await nav(root, "staff");
      await staff("ออม RM", "rm@c2t.test", /RM · ดูแลสมาชิก/);
      const { checkPartner } = await import("./portal-partner.mjs");
      await checkPartner({ root, login, btn, dlg, nav, shot, opt, staff });
      assert.deepEqual(errors, []);
      assert.deepEqual(
        writes.filter((w) => w[2] >= 400),
        [],
      );
      assert(!external.some((host) => host.includes("openrouter")));
      console.log(
        "Partner Network · verified",
        writes.length,
        "operations on local PostgreSQL",
      );
      return;
    }
    await txt(root, "เพิ่มสมาชิกรุ่นนี้");
    await btn(root, "นำเข้ารายชื่อ");
    if (process.env.C2T_PORTAL_ROSTER === "1") {
      step = "100-person registration and page selection";
      const list = dlg(root).locator("textarea");
      const roster = Array.from({ length: 100 }, (_, i) => {
        const n = String(i + 1).padStart(3, "0");
        return [
          "สมาชิกทดสอบ " + n,
          "learner" + n + "@c2t.test",
          i === 0 ? "Thai Tea, Trading Co." : "บริษัท " + n,
          ["th", "en", "zh"][i % 3],
        ].join("\t");
      });
      await list.fill([...roster.slice(0, 2), roster[1]].join("\n"));
      await ok(root, "ตรวจรายการ");
      await dlg(root)
        .getByText(/แถว 3 .*ซ้ำกับแถว 2/)
        .last()
        .waitFor();
      await shot(root, "roster-warning");
      await list.fill(roster.join("\n"));
      await ok(root, "ตรวจรายการ");
      await waitText(root, "ตรวจ 100 คนก่อนนำเข้า");
      await dlg(root)
        .getByText(/Thai Tea, Trading Co/)
        .first()
        .waitFor({ state: "attached" });
      const start = performance.now();
      await ok(root, "เพิ่มเข้าคิวตรวจ");
      await dlg(root).waitFor({ state: "hidden" });
      const tally = async (text) =>
        root.getByText(text, { exact: false }).first().waitFor();
      await tally("จาก 100 รายการ");
      await root.reload();
      await tally("จาก 100 รายการ");
      await root.setViewportSize({ width: 973, height: 820 });
      const all = root.getByLabel("เลือกทั้งหน้านี้", { exact: true }).first();
      await all.click();
      await btn(root, "หน้าถัดไป");
      await all.click();
      await waitText(root, "อนุมัติที่เลือก 40 คน");
      await shot(root, "roster-pages");
      await btn(root, "เลือกทั้งหมด 100 ตามตัวกรอง");
      await btn(root, "อนุมัติที่เลือก 100 คน");
      await waitText(root, "ยืนยันอนุมัติ 100 คน");
      await shot(root, "roster-review");
      await ok(root, "ยืนยันอนุมัติ 100 คน");
      await dlg(root).waitFor({ state: "hidden" });
      console.log(
        "100 registrations approved via UI in",
        Math.round(performance.now() - start),
        "ms with navigation",
      );
      await root.goto(url + "/admin/?view=members&filter=approved");
      await tally("จาก 100 รายการ");
      await shot(root, "roster-done");
      await root.setViewportSize({ width: 390, height: 850 });
      await root.goto(url + "/admin/?view=members&tab=access&filter=new");
      await tally("จาก 100 รายการ");
      await shot(root, "outreach-mobile");
      await root.getByLabel("เลือกทุกรายการในหน้านี้", { exact: true }).click();
      await btn(root, "เลือกทั้งหมด 100 ตามตัวกรอง");
      await shot(root, "outreach-bulk-mobile");
      await btn(root, /บันทึกว่าแจ้งแล้ว .*100/);
      await input(root, 0).click();
      await root.getByRole("option", { name: "อีเมล", exact: true }).waitFor();
      await shot(root, "outreach-menu-mobile");
      await opt(root, "อีเมล");
      await ok(root, "ยืนยันว่าแจ้งแล้ว 100 คน");
      await dlg(root).waitFor({ state: "hidden" });
      await root.goto(url + "/admin/?view=members&tab=access&filter=notified");
      await tally("จาก 100 รายการ");
      step = "bulk RM assignment";
      await root.setViewportSize({ width: 1366, height: 850 });
      await root.locator('[data-tour-nav="staff"]').first().waitFor();
      await nav(root, "staff");
      await staff("ออม RM", "rm@c2t.test", /RM · ดูแลสมาชิก/);
      await root.goto(url + "/admin/?view=members&filter=approved");
      await tally("จาก 100 รายการ");
      await all.click();
      await btn(root, "เลือกทั้งหมด 100 ตามตัวกรอง");
      await btn(root, "มอบหมายผู้ดูแล");
      await ok(root, "ตรวจรายการ");
      await ok(root, "ยืนยันและแจ้งสมาชิก");
      await dlg(root).waitFor({ state: "hidden" });
      rm = await login("rm@c2t.test", false, 390);
      await rm.locator('[aria-label="เปิดเมนู"]').first().waitFor();
      await nav(rm, "members");
      await rm.getByText("จาก 100 รายการ", { exact: false }).first().waitFor();
      await shot(rm, "rm-roster");
      assert.deepEqual(errors, []);
      assert(!writes.some((w) => w[2] >= 400));
      return;
    }
    await dlg(root)
      .locator("textarea")
      .fill("มิน ทดสอบ,min@c2t.test,ชาไทย,th\nนิด ทดสอบ,nid@c2t.test,ชาเขียว,th");
    await ok(root, "ตรวจรายการ");
    await ok(root, "เพิ่มเข้าคิวตรวจ");
    await dlg(root).waitFor({ state: "hidden" });
    await root.getByLabel("เลือกทั้งหน้านี้", { exact: true }).click();
    await btn(root, "อนุมัติที่เลือก 2 คน");
    await waitText(root, "ยืนยันอนุมัติ 2 คน");
    await shot(root, "approve");
    await ok(root, "ยืนยันอนุมัติ 2 คน");
    await dlg(root).waitFor({ state: "hidden" });
    console.log("Root approved both selected registrations");
    step = "Record outreach separately from approval and first sign-in";
    await nav(root, "work");
    await waitText(root, "เพิ่มกิจกรรมแรก");
    await txt(root, "ยังไม่มีบันทึกการแจ้งเข้า Portal");
    await waitText(root, "คัดลอกลิงก์เข้า Portal");
    await root.getByLabel("เลือกทั้งหน้านี้", { exact: true }).click();
    await btn(root, /บันทึกว่าแจ้งแล้ว .*2/);
    await input(root, 0).click();
    await root.getByRole("option", { name: "แชต", exact: true }).waitFor();
    await shot(root, "access-channel");
    await root.keyboard.press("Escape");
    assert(await dlg(root).isVisible());
    await input(root, 0).click();
    await opt(root, "แชต");
    await ok(root, "ยืนยันว่าแจ้งแล้ว 2 คน");
    await dlg(root).waitFor({ state: "hidden" });
    await nav(root, "work");
    await waitText(root, "แจ้งแล้ว ยังไม่เข้า Portal");
    assert(!(await show(root)).includes("ยังไม่มีบันทึกการแจ้งเข้า Portal"));
    console.log("Manual outreach recorded, no spurious delivery or expiry");
    await nav(root, "schedule");
    await btn(root, "สร้างกิจกรรม");
    await fill(root, 0, lesson);
    await planTime(root, 3, 25);
    await planTime(root, 5, 85);
    await fill(root, 7, "ห้องปทุม ชั้น 3");
    const eventField = (name) =>
      dlg(root)
        .locator('[data-tour-field="' + name + '"] input:visible')
        .first();
    await eventField("material").fill("https://example.org/day01");
    await eventField("required").check();
    await shot(root, "event-after");
    await btn(root, /แผนที่ ที่นั่ง/);
    await eventField("hostGroup").click();
    await root.getByRole("option", { name: "ทีมหลักสูตร" }).waitFor();
    await root.keyboard.press("Escape");
    await btn(root, /แผนที่ ที่นั่ง/);
    await ok(root, "เก็บร่าง");
    await btn(root, "ตรวจและเผยแพร่");
    await root
      .getByText(/Root ดูแลอยู่/)
      .first()
      .waitFor();
    await shot(root, "invite");
    await btn(root, "ตรวจและส่ง 2 คน");
    await ok(root, "เผยแพร่และส่ง 2 คน");
    await dlg(root).waitFor({ state: "hidden" });
    m = await login("min@c2t.test", true, 390);
    await waitText(m, "ดูและยืนยัน");
    await shot(m, "member-home");
    await txt(m, "ดูและยืนยัน");
    await txt(m, "ยืนยันเข้าร่วม");
    const material = m.locator('a[href="https://example.org/day01"]:visible');
    await material.waitFor();
    assert.equal(
      await material.getAttribute("href"),
      "https://example.org/day01",
    );
    await txt(m, "แจ้งติดขัดกับ RM");
    await m
      .locator("textarea")
      .fill("สนใจส่งออกชาไปจีน ช่วยนัดโทรเรื่องผู้จัดจำหน่ายด้วยค่ะ");
    await m.locator("button[type=submit]").click();
    await waitText(m, "สนใจส่งออกชาไปจีน ช่วยนัดโทรเรื่องผู้จัดจำหน่ายด้วยค่ะ");
    await nav(root, "work");
    await waitText(root, "เปิดแชต");
    await shot(root, "work-after");
    console.log(
      "Class invitation, Thai mobile view, RSVP and RM request received",
    );
    await txt(root, "เปิดแชต");
    await txt(root, "มิน ทดสอบ");
    await root
      .locator("textarea:visible")
      .fill("รับเรื่องแล้วครับ ผมจะประสานผู้ดูแลให้ติดต่อกลับครับ");
    await btn(root, "ส่ง");
    await waitText(m, "รับเรื่องแล้วครับ ผมจะประสานผู้ดูแลให้ติดต่อกลับครับ");
    await btn(root, "ตัวเลือกข้อความ 1");
    await txt(root, "บันทึกความต้องการ");
    await fill(root, 0, "หาผู้จัดจำหน่ายชา");
    await fill(root, 1, "ชาจากไทย ต้องการหารือเรื่องการส่งออกไปจีน โทรช่วงเย็น");
    await input(root, 2).check();
    await planTime(root, 3, 120);
    const appointment = await input(root, 4).inputValue();
    await ok(root, "บันทึกเรื่อง");
    await dlg(root).waitFor({ state: "hidden" });
    await nav(root, "work");
    step = "Root follows up before any RM is assigned";
    await txt(root, "เปิดคิวโทร");
    await root
      .locator(".queue-item")
      .filter({ hasText: "นิด ทดสอบ" })
      .first()
      .click();
    await btn(root, "รับสาย");
    await btn(root, "เข้าร่วม");
    await shot(root, "root-call");
    // Hold the response until Root has switched views to exercise a slow save.
    const release = Promise.withResolvers();
    await root.route(
      "**/actions/call.log",
      async (route) => {
        const response = await route.fetch();
        await release.promise;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    const called = root.waitForResponse((r) =>
      r.url().endsWith("/actions/call.log"),
    );
    await btn(root, /^บันทึก(ผล$|และไปคนถัดไป)/);
    try {
      await root.locator(".office-main[aria-busy=true]").waitFor();
      await nav(root, "attendance");
      await root
        .locator('[data-tour-nav="attendance"][aria-current="page"]')
        .waitFor();
    } finally {
      release.resolve();
    }
    assert.ok((await called).ok());
    await root.locator(".office-main[aria-busy=false]").waitFor();
    assert.equal(new URL(root.url()).searchParams.get("view"), "attendance");
    await txt(root, lesson);
    await btn(root, "เปิดเช็กชื่อ");
    await ok(root, "เปิดรอบ");
    await dlg(root).waitFor({ state: "hidden" });
    await root
      .getByRole("row")
      .filter({ hasText: "มิน ทดสอบ" })
      .getByRole("button", { name: "มาเรียน", exact: true })
      .click();
    await root
      .getByRole("row")
      .filter({ hasText: "มิน ทดสอบ" })
      .getByText("เจ้าหน้าที่")
      .first()
      .waitFor();
    await btn(root, "ปิดรอบ");
    const missing = dlg(root).getByRole("checkbox");
    assert.equal(await missing.isChecked(), false);
    await missing.check();
    await shot(root, "attendance");
    await ok(root, "ปิดรอบ");
    await dlg(root).waitFor({ state: "hidden" });
    await root
      .getByRole("row")
      .filter({ hasText: "นิด ทดสอบ" })
      .getByText("ขาด", { exact: true })
      .first()
      .waitFor();
    await nav(root, "work");
    await root.locator(".work-home").waitFor();
    assert(!(await show(root)).includes("ถึงเวลาติดตามคำตอบ"));
    await nav(root, "surveys");
    console.log(
      "Present and absent recorded explicitly before closing attendance",
    );

    step = "Attendee survey and scores";
    await btn(root, "สร้างแบบสำรวจ");
    await visible(root, 1).fill(survey);
    await visible(root, 2).fill("เพื่อจัดกิจกรรมตามความสนใจและติดต่อเฉพาะผู้ร้องขอ");
    await root
      .getByLabel("คำถามข้อ 1", { exact: true })
      .fill("อยากให้ทีมจัดกิจกรรมเรื่องใด");
    await visible(root, 4).click();
    await opt(root, "ข้อความสั้น");
    await visible(root, 6).click();
    await opt(root, /เปิดรุ่นการค้าไทยจีน/);
    await visible(root, 7).click();
    await opt(root, "ผู้ที่มาจริง");
    await visible(root, 13).fill("1");
    await btn(root, "เก็บร่าง");
    await btn(root, "เปิดรับคำตอบ");
    await ok(root, "เปิดรับคำตอบ");
    await dlg(root).waitFor({ state: "hidden" });
    await btn(m, "กลับรายการแชต");
    await m.locator('a[href="/home"]:visible').first().click();
    await m
      .getByText(/ตอบแบบสำรวจ.*ความสนใจหลังเปิดรุ่น/)
      .first()
      .waitFor();
    await shot(m, "home-survey");
    assert.equal(await m.locator('a[href="/office/scores"]').count(), 0);
    await m
      .getByText(/ตอบแบบสำรวจ.*ความสนใจหลังเปิดรุ่น/)
      .first()
      .click();
    await visible(m, 0).fill("เจรจาค่าขนส่งข้ามแดน");
    await m.getByRole("checkbox").first().check();
    await m.locator("textarea:visible").fill("ต้องการปรึกษาจัดส่งทางรถไฟ");
    await m.locator("button[type=submit]").click();
    await m.getByText("เจรจาค่าขนส่งข้ามแดน", { exact: true }).first().waitFor();
    await root.reload();
    await waitText(root, survey);
    await root
      .getByText(/ตอบแล้ว 1 จาก 1/)
      .first()
      .waitFor();
    await btn(root, "ปิดรับ");
    await ok(root, "ปิดรับคำตอบ");
    await dlg(root).waitFor({ state: "hidden" });
    await nav(root, "scores");
    await txt(root, "คะแนนรายคาบ");
    await txt(root, "ผลสะสม");
    await btn(root, /เตรียมร่าง/);
    await ok(root, /เตรียมร่าง/);
    await dlg(root).waitFor({ state: "hidden" });
    await waitText(root, "ประกาศ 2 คน");
    await shot(root, "gradebook");
    await btn(root, "ประกาศ 2 คน");
    await ok(root, "ประกาศ 2 คน");
    await dlg(root).waitFor({ state: "hidden" });
    console.log("Survey callback, credit and assigned Root publication for 2");

    step = "Member score and staff-only summary";
    await m.goto(url + "/home");
    await waitText(m, "คะแนนของฉัน");
    assert(!(await show(m)).includes("ตอบแบบสำรวจ"));
    await m.locator('a[href="/programme/documents"]').first().waitFor();
    await shot(m, "home-released");
    await txt(m, "คะแนนของฉัน");
    await m.getByText("100 / 100", { exact: false }).first().waitFor();
    await shot(m, "member-score");
    assert(!(await show(m)).includes("นิด ทดสอบ"));
    await btn(root, "C2T AI");
    const prompt = root.getByLabel("ถามผู้ช่วย", { exact: true });
    await prompt.fill("สรุป CRM");
    await root.locator('button[aria-label="ถาม"]:enabled').waitFor();
    await prompt.press("Enter");
    await root
      .getByText(/จาก CRM.*2 เรื่อง/)
      .first()
      .waitFor();
    await shot(root, "root-summary");
    await btn(root, "ปิดผู้ช่วย");
    step = "RM handoff";
    await nav(root, "staff");
    await btn(root, "เพิ่มเจ้าหน้าที่");
    await fill(root, 0, "ออม RM");
    await fill(root, 1, "rm@c2t.test");
    await input(root, 2).click();
    await opt(root, /RM · ดูแลสมาชิก/);
    await ok(root, "สร้างบัญชี");
    await dlg(root).waitFor({ state: "hidden" });
    rm = await login("rm@c2t.test", false, 390);
    await nav(root, "work");
    const handoff = root.locator(".work-focus");
    await handoff
      .getByText("เลือก RM รับช่วงดูแลจาก Root", { exact: false })
      .waitFor();
    await B(handoff, "มอบหมาย RM").waitFor();
    await shot(root, "root-ready-to-delegate");
    await btn(handoff, "ดูทั้งหมด");
    await root.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "members" && q.get("filter") === "unassigned",
    );
    await root.getByLabel("เลือก มิน ทดสอบ", { exact: true }).click();
    await btn(root, "มอบหมายผู้ดูแล");
    assert((await input(root, 0).inputValue()).includes("ออม"));
    const reasonField = dlg(root).locator(
      '[data-tour-field="reason"] textarea:visible',
    );
    assert(await reasonField.isEditable());
    const firstReason = "มอบหมายผู้ดูแลครั้งแรกในรุ่นนี้";
    assert.equal(await reasonField.inputValue(), firstReason);
    await ok(root, "ตรวจรายการ");
    await dlg(root)
      .getByText(/Root ดูแลอยู่.*→.*ออม RM/)
      .first()
      .waitFor();
    await dlg(root).getByText(firstReason, { exact: true }).first().waitFor();
    await ok(root, "ยืนยันและแจ้งสมาชิก");
    await dlg(root).waitFor({ state: "hidden" });
    const callbacks = rm
      .locator(".work-item")
      .filter({ hasText: "สมาชิกขอให้ติดต่อกลับ" });
    await waitText(callbacks, "เปิดคำขอ");
    assert((await callbacks.innerText()).includes(appointment));
    await txt(callbacks, "เปิดคำขอ");
    await rm.waitForURL(
      ({ searchParams: q }) =>
        q.get("view") === "needs" && q.get("filter") === "callback",
    );
    await waitText(rm, "หาผู้จัดจำหน่ายชา");
    await shot(rm, "rm-queue");
    await txt(rm, "หาผู้จัดจำหน่ายชา");
    await rm
      .getByText(/รุ่นนี้ยังไม่มี BD/)
      .first()
      .waitFor();
    assert.equal(await B(rm, "ขอสมาชิกอนุญาตส่งให้ BD").count(), 0);
    await shot(rm, "rm-no-bd");
    console.log(
      "RM receives both requests including original callback, with no BD available yet",
    );
    await nav(root, "staff");
    step = "External BD assignments and appointment";
    await staff("บีดี เอ", "a@c2t.test", /BD ·/);
    await staff("บีดี บี", "b@c2t.test", /BD ·/);
    [a, b] = await Promise.all([
      login("a@c2t.test", false, 390),
      login("b@c2t.test"),
    ]);
    for (const page of [a, b]) {
      await shot(page, page === a ? "bd-home-mobile" : "bd-home-desktop");
      await nav(page, "deals");
      await page.waitForURL((u) => u.searchParams.get("view") === "deals");
      await waitText(page, "ยังไม่มีดีลในขอบเขตนี้");
    }
    await btn(rm, "ขอสมาชิกอนุญาตส่งให้ BD");
    await input(rm, 0).click();
    await rm.getByRole("option", { name: "บีดี เอ" }).waitFor();
    await shot(rm, "two-bd");
    await opt(rm, "บีดี เอ");
    await fill(rm, 1, "หาผู้แทนจำหน่ายชาไทยในจีน");
    await ok(rm, "ส่งให้สมาชิกตรวจ");
    await dlg(rm).waitFor({ state: "hidden" });
    await m.locator('a[href="/home"]:visible').first().click();
    await m
      .getByText(/ตรวจคำขอส่งต่อข้อมูล/)
      .first()
      .waitFor();
    await m
      .locator('button[aria-description="การแจ้งเตือนที่ยังไม่ได้อ่าน"]:visible')
      .first()
      .waitFor();
    await shot(m, "home-consent");
    await btn(m, "การแจ้งเตือน");
    await m
      .getByText(/ตรวจการอนุญาตส่งต่อให้ทีมธุรกิจ/)
      .filter({ visible: true })
      .first()
      .click();
    await waitText(m, "อนุญาตให้ส่งต่อ");
    await shot(m, "consent");
    await btn(m, "อนุญาตให้ส่งต่อ");
    await waitText(m, "ถอนการอนุญาต");
    await btn(rm, "ตรวจและส่งให้ BD");
    assert.equal(await input(rm, 1).inputValue(), appointment);
    await ok(rm, "ส่งต่อให้ BD");
    await dlg(rm).waitFor({ state: "hidden" });
    await txt(a, "หาผู้จัดจำหน่ายชา");
    assert((await show(a)).includes(appointment));
    assert(!(await show(b)).includes("หาผู้จัดจำหน่ายชา"));
    await shot(a, "bd-handoff");
    await btn(a, "อัปเดตดีล");
    assert.equal(await input(a, 4).inputValue(), appointment);
    await nav(rm, "needs");
    await txt(rm, survey);
    await btn(rm, "อนุญาตทางโทรศัพท์หรือแชตแล้ว");
    await pick(rm, 0, "บีดี บี");
    await input(rm, 1).click();
    await opt(rm, "โทรศัพท์");
    await input(rm, 2).check();
    await fill(rm, 3, "ขอใบเสนอราคาขนส่งทางรถไฟ");
    await ok(rm, "ยืนยันและส่งให้ BD");
    await dlg(rm).waitFor({ state: "hidden" });
    await waitText(b, survey);
    assert(!(await show(b)).includes("หาผู้จัดจำหน่ายชา"));
    assert(!(await show(a)).includes("ขอใบเสนอราคาขนส่งทางรถไฟ"));
    console.log(
      "Two BDs isolated for one member, active draft kept during other referral",
    );

    await input(a, 0).click();
    await opt(a, "ติดต่อแล้ว");
    await fill(a, 1, "โทรคุยแล้ว ส่งข้อเสนอวันนี้");
    await ok(a, "บันทึกขั้นตอนถัดไป");
    await dlg(a).waitFor({ state: "hidden" });
    step = "Deal result, receipt and withdrawal";
    await btn(a, "จัดการดีล");
    await txt(a, "ปิดดีลสำเร็จ");
    await fill(a, 0, "ตกลงสั่งสินค้าตามข้อเสนอ");
    await fill(a, 1, "1000000");
    await ok(a, "ปิดสำเร็จ");
    await dlg(a).waitFor({ state: "hidden" });
    await nav(root, "work");
    await root.getByText("ตรวจยอด", { exact: true }).first().waitFor();
    await txt(root, "ตรวจยอด");
    await btn(root, "ยืนยันรายรับ");
    await fill(root, 0, "25000");
    await fill(root, 1, "ใบรับเงินฝึกซ้อม DAY-001");
    await ok(root, "ยืนยันยอด");
    await dlg(root).waitFor({ state: "hidden" });
    await nav(root, "report");
    await txt(root, "ธุรกิจ");
    await waitText(root, "25,000");
    await waitText(root, "1,000,000");
    console.log("Root confirmed 25,000 separately from deal value 1,000,000");
    await shot(root, "business");
    assert.equal(await root.locator(".tutor-start:visible").count(), 0);
    assert(
      await exact(root, "25,000")
        .first()
        .evaluate((e) => e.getBoundingClientRect().bottom <= innerHeight),
    );
    assert.equal(await B(root, "รอยืนยันรายรับ").count(), 0);
    const estimate = B(root, "ยังไม่ประเมินมูลค่า");
    await estimate.focus();
    await root.keyboard.press("Enter");
    await root.waitForURL(/filter=business-estimate/);
    const match = root.locator("main tbody tr");
    await match.first().waitFor();
    assert.equal(await match.count(), 1);
    assert((await match.first().innerText()).includes(survey));
    await match.first().click();
    await root.waitForURL(/id=/);
    await root.locator(".crumb").click();
    await match.first().waitFor();
    assert.equal(await match.count(), 1);
    await root.locator(".crumb").click();
    await waitText(root, "25,000");
    await btn(root, /ดูรายละเอียดตามเดือน/);
    await txt(root, "ช่องทางที่มา");
    await root.getByRole("table", { name: "ผลคำขอ" }).waitFor();
    await btn(root, "ดูทุกขั้นตอน");
    assert.equal(
      await root
        .getByRole("table", { name: "ผลคำขอ" })
        .getByRole("columnheader")
        .count(),
      11,
    );
    await shot(root, "business-sources");
    console.log(
      "Business report opens the exact unpriced deal and preserves the report on return",
    );
    step = "BD asks for details and RM answers via Today";
    await txt(b, survey);
    await btn(b, "จัดการดีล");
    await txt(b, "ขอข้อมูลเพิ่มจาก RM");
    assert.equal(await dlg(b).locator('input[type="time"]').inputValue(), "");
    await fill(b, 0, "ต้องการขนส่งไปเมืองใด");
    await ok(b, "ขอข้อมูลจาก RM");
    await dlg(b).waitFor({ state: "hidden" });
    await nav(rm, "work");
    await waitText(rm, "BD ขอข้อมูลเพิ่ม");
    await shot(rm, "rm-reply");
    await txt(rm, "BD ขอข้อมูลเพิ่ม");
    await btn(rm, "ตอบคำถาม BD");
    assert.equal(await dlg(rm).locator('input[type="time"]').inputValue(), "");
    await fill(rm, 0, "ปลายทางเซี่ยงไฮ้");
    await ok(rm, "ตอบข้อมูลที่ BD ขอ");
    await dlg(rm).waitFor({ state: "hidden" });
    await nav(rm, "work");
    await rm.locator(".work-home").waitFor();
    assert(!(await show(rm)).includes("BD ขอข้อมูลเพิ่ม"));
    await b
      .getByText(/ปลายทางเซี่ยงไฮ้/)
      .first()
      .waitFor();
    console.log("BD question reached Today, RM response reached the same deal");
    await btn(b, "อัปเดตดีล");
    await pick(b, 0, "กำลังเจรจา");
    await fill(b, 1, "คุยค่าระวาง นัดติดตามอีกครั้งพรุ่งนี้");
    await ok(b, "บันทึกขั้นตอนถัดไป");
    await dlg(b).waitFor({ state: "hidden" });
    let afterWithdrawal;
    if (process.env.C2T_PORTAL_NETWORK === "1") {
      step = "BD network and introduction";
      const { checkNetwork } = await import("./portal-network.mjs");
      afterWithdrawal = await checkNetwork({
        root,
        rm,
        a,
        b,
        survey,
        btn,
        nav,
        dlg,
        txt,
        shot,
      });
      step = "Withdrawal after introduction";
    }
    await m.reload();
    await waitText(m, "ถอนการอนุญาต");
    assert.equal(await B(m, "ถอนการอนุญาต").count(), 1);
    assert((await show(m)).includes("บีดี บี"));
    await btn(b, "อัปเดตดีล");
    await fill(b, 1, "ร่างที่จะยกเลิก");
    await btn(m, "ถอนการอนุญาต");
    await B(m, "ถอนการอนุญาต").waitFor({ state: "hidden" });
    await ok(b, "บันทึกขั้นตอนถัดไป");
    await dlg(b).waitFor({ state: "hidden" });
    await b.reload();
    await waitText(b, "ยังไม่มีดีลในขอบเขตนี้");
    assert(!(await show(b)).includes("min@c2t.test"));
    assert.equal(writes.at(-1)[1], "deal.work");
    assert([403, 404, 409].includes(writes.at(-1)[2]));
    assert.deepEqual(
      writes.slice(0, -1).filter((w) => w[2] >= 400),
      [],
    );
    if (afterWithdrawal) {
      step = "Deal withdrawal and alumni network";
      const before = writes.length;
      await afterWithdrawal();
      assert(writes.slice(before).every((w) => w[2] < 400));
    }
    assert.deepEqual(errors, []);
    assert(!external.some((host) => host.includes("openrouter")));
    console.log(
      "Withdrawal blocked stale BD draft. Successful UI actions",
      writes.length - 1,
    );
  } catch (e) {
    console.log(
      "Last checkpoint",
      step,
      "Last writes",
      writes.slice(-3),
      errors.slice(-2),
    );
    for (const [index, context] of browser.contexts().entries()) {
      const page = context.pages()[0];
      if (!page) continue;
      await page
        .screenshot({ path: out + "/debug" + index + ".png" })
        .catch(() => {});
    }
    throw e;
  } finally {
    await browser.close();
  }
}
