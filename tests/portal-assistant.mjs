import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

export async function checkAssistant({ url, rootEmail, root, db }) {
  assert.equal(new URL(url).hostname, "127.0.0.1");
  assert.equal(rootEmail, "root@c2t.test");
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const p = await browser.newPage({
    viewport: { width: 845, height: 850 },
    reducedMotion: "reduce",
  });
  p.setDefaultTimeout(5500);
  const out = ".local/ai";
  await mkdir(out, { recursive: true });
  const errors = [],
    writes = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (r.url().includes("/actions/")) writes.push(r.url().split("/").at(-1));
  });
  p.on("response", (r) => {
    if (
      r.status() >= 400 &&
      !(r.status() === 401 && r.url().endsWith("/session") && !writes.length)
    )
      errors.push(r.url().split("/").at(-1) + " " + r.status());
  });
  const button = (name) => p.getByRole("button", { name, exact: true }).first();
  const pane = p.locator(".helper-panel");
  const input = pane.getByLabel("ถามผู้ช่วย");
  const ask = async (text) => {
    await input.fill(text);
    await input.press("Enter");
    await p.waitForFunction(
      () => document.querySelector(".helper-ask textarea")?.value === "",
    );
  };
  const shot = async (name) => {
    await p.evaluate(() => document.fonts.ready);
    await p.screenshot({ path: out + "/" + name + ".png" });
    assert(
      await p.evaluate(() =>
        [
          document.documentElement,
          ...document.querySelectorAll(
            ".helper-scroll,.helper-ask,.proposal-form",
          ),
        ].every((x) => x.scrollWidth <= x.clientWidth + 1),
      ),
      name + " overflow",
    );
  };
  const count = async () =>
    Number(
      (
        await db.query(
          'SELECT count(*) as n FROM c2t."OfficeFact" WHERE kind=$1',
          ["privateWork"],
        )
      ).rows[0].n,
    );
  try {
    await p.goto(url + "/admin/");
    await p.locator("input[type=email]").fill(rootEmail);
    await p.locator("button[type=submit]").click();
    await p.locator("input[type=password]").waitFor();
    await p.locator("button[type=submit]").click();
    await p.locator(".office-main").waitFor();
    const open = async (width) => {
      await p.setViewportSize({ width, height: 850 });
      await p.goto(
        url +
          "/admin/?view=alumni&cohort=" +
          first.context.cohort +
          "&grant=" +
          encodeURIComponent(first.context.grant),
      );
      await p.locator(".office-main").waitFor();
      await button("C2T AI").click();
      await button("ทำอะไรได้บ้าง").waitFor();
      assert.equal(await button("สร้างร่าง").count(), 0);
    };
    const first = await root.load();
    assert.equal(first.cohort.state, "planning");
    await open(845);
    await p.keyboard.press("Escape");
    await pane.waitFor({ state: "hidden" });
    const trigger = await button("เปิดเมนู").boundingBox();
    assert(trigger && trigger.x >= 0 && trigger.x < 48);
    await shot("header");
    await button("เปิดเมนู").click();
    await button("ปิดเมนู").click({ trial: true });
    const drawer = await p
      .getByRole("dialog", { name: "เมนู", exact: true })
      .boundingBox();
    assert(drawer && Math.abs(drawer.x) < 1 && drawer.width < 845);
    await shot("menu");
    await button("เปลี่ยนเป็นโหมดกลางคืน").click();
    await button("ปิดเมนู").click();
    await button("C2T AI").click();
    await button("ทำอะไรได้บ้าง").waitFor();
    assert.equal(await button("สร้างร่าง").count(), 0);
    const exact = "สร้างหลักสูตร c2t รุ่นที่ 1 ให้หน่อย";
    const history = pane.locator(".ask-history");
    const turns = pane.locator(".helper-layout .ask-earlier");
    const thread = (title) => history.getByTitle(title, { exact: true });
    const checkHelp = async () => {
      const answer = pane.locator(".ask-answer");
      await answer.getByText(/ผมช่วย/).first().waitFor();
      assert.equal(await answer.getByRole("button").count(), 0);
      assert.equal(await pane.locator(".ask-work").count(), 0);
      assert.doesNotMatch(await answer.innerText(), /ทะเบียนรอตรวจ/);
    };
    const handle = pane.getByRole("separator", { name: "ปรับความกว้าง C2T AI" });
    await shot("start");
    await button("ประวัติแชต").click();
    await history.getByText("ยังไม่มีประวัติแชต").waitFor();
    await button("กลับไปแชต").click();
    assert.equal(
      await pane
        .locator(".lucide-sparkles,.ask-suggestion,.ask-starters")
        .count(),
      0,
    );
    assert.equal(await pane.getByText("เริ่มจากคำสั่งตัวอย่าง").count(), 0);
    await button("ทำอะไรได้บ้าง").click();
    await checkHelp();
    await shot("guide");
    assert.equal(await button("ดูข้อมูล").count(), 0);
    assert.equal(await button("สร้างร่าง").count(), 0);
    await ask("ร่าง ตั้งค่าหลักสูตรและรุ่น");
    await button("บันทึกร่าง").waitFor();
    assert.deepEqual(writes, []);
    await button("กลับไปถาม").click();
    await button("แชตใหม่").click();
    await ask(exact);
    await button("บันทึกร่าง").waitFor();
    assert.equal(
      (
        await pane.locator(".proposal-form input").first().inputValue()
      ).toUpperCase(),
      "C2T",
    );
    await shot("draft");
    await ask("เปลี่ยนชื่อรุ่นเป็น Executive Edition");
    await ask("เปลี่ยนเป็น 72 คน");
    await ask("เผยแพร่");
    const confirm = button("เผยแพร่และเปิดรุ่น 1");
    await confirm.waitFor();
    // Mantine's default filled button must use the same inverse colors as the rest of Workspace.
    const [surface, label] = await confirm.evaluate((el) => [
      getComputedStyle(el).backgroundColor,
      getComputedStyle(el).color,
    ]);
    assert.match(surface, /^rgb\(2\d{2},/);
    assert.match(label, /^rgb\(\d{1,2},/);
    await shot("publish");
    assert.deepEqual(writes, []);
    const startSize = (await pane.boundingBox()).width;
    await handle.focus();
    await handle.press("ArrowLeft");
    assert.equal(Math.round((await pane.boundingBox()).width), startSize + 32);
    const grip = await handle.boundingBox();
    await p.mouse.move(grip.x + 5, grip.y + 200);
    await p.mouse.down();
    await p.mouse.move(grip.x - 85, grip.y + 200, { steps: 5 });
    await p.mouse.up();
    const customWidth = Math.round((await pane.boundingBox()).width);
    assert(Math.abs(customWidth - startSize - 122) < 2);
    await confirm.waitFor();
    await button("ขยายเต็มจอ").click();
    await button("กลับไปแถบด้านข้าง").click();
    assert.equal((await pane.boundingBox()).width, customWidth);
    await button("ประวัติแชต").click();
    await thread(exact).click();
    await history.getByText("เปลี่ยนเป็น 72 คน").waitFor();
    assert.equal(await history.locator("article").count(), 4);
    assert.equal(
      await history.getByRole("button", { name: /เผยแพร่|ยืนยัน|ลบ|ทิ้ง/ }).count(),
      0,
    );
    assert(!(await history.innerText()).includes("T00:"));
    assert(
      (await history.locator("article").last().innerText()).includes(
        "รับ 72 คน",
      ),
    );
    await shot("history-detail");
    await button("กลับไปแชต").click();
    await confirm.waitFor();
    assert.equal(await count(), 0);
    assert.deepEqual((await root.load()).cohort, first.cohort);
    await pane.getByTitle("แก้ไขจำนวนรับ").click();
    await pane.locator('[data-ask-field="capacity"] input:focus').waitFor();
    await button("ตรวจร่าง").click();
    await confirm.waitFor();
    await button("แก้ไขร่าง").click();
    await button("บันทึกร่าง").click();
    await confirm.waitFor();
    assert.equal(await count(), 1);
    assert.deepEqual(writes, ["plan.save"]);
    assert.deepEqual((await root.load()).cohort, first.cohort);
    await open(390);
    assert.equal(await handle.count(), 0);
    await button("ประวัติแชต").click();
    await thread(exact).waitFor();
    await shot("history-phone");
    await button("กลับไปแชต").click();
    await ask("เผยแพร่");
    await confirm.waitFor();
    await shot("mobile");
    await button("ตัวเลือกร่าง").click();
    await p.getByRole("menuitem", { name: "ทิ้งร่าง" }).click();
    await button("เก็บไว้").click();
    await confirm.waitFor();
    await p.setViewportSize({ width: 320, height: 620 });
    await shot("small");
    const mobilePrimary = await confirm.boundingBox();
    assert(
      mobilePrimary &&
        mobilePrimary.y + mobilePrimary.height <= (await input.boundingBox()).y,
    );
    await p.setViewportSize({ width: 390, height: 850 });
    assert.deepEqual(writes, ["plan.save"]);
    await confirm.click();
    await pane.getByText("ยืนยันรายการแล้ว", { exact: true }).waitFor();
    const after = await root.load();
    assert.equal(after.courses.length, 1);
    assert.equal(after.cohort.state, "open");
    assert.equal(after.cohort.capacity, 72);
    assert.equal(after.cohort.label, "Executive Edition");
    assert.equal(await count(), 0);
    assert.deepEqual(writes, ["plan.save", "course.update"]);
    console.log(
      "Existing cohort prepared from alumni, private save, re-open on mobile and explicit publish verified",
    );
    await open(1280);
    assert.equal((await pane.boundingBox()).width, customWidth);
    await button("ประวัติแชต").click();
    await thread("เผยแพร่").click();
    await turns.getByText("ยืนยันรายการแล้ว").waitFor();
    await button("ประวัติแชต").click();
    await thread(exact).click();
    await turns.getByText(exact).waitFor();
    assert.equal(await turns.count(), 4);
    assert.equal(await pane.locator(".ask-work").count(), 0);
    await ask("ภาระงานของทีม");
    await pane.locator(".ask-counts").waitFor();
    assert.equal(await button("ร่างเพิ่มสมาชิก").count(), 0);
    assert.equal(await button("ร่างขอความคืบหน้างาน").count(), 0);
    await shot("next-actions");
    await ask("ร่าง เพิ่มสมาชิก");
    await button("บันทึกร่าง").waitFor();
    await button("กลับไปถาม").click();
    await button("ประวัติแชต").click();
    await thread(exact).click();
    await turns.getByText("ร่าง เพิ่มสมาชิก", { exact: true }).waitFor();
    assert.equal(await turns.count(), 6);
    assert.equal(await pane.locator(".ask-work").count(), 0);
    await button("แชตใหม่").click();
    await button("ทำอะไรได้บ้าง").waitFor();
    assert.equal(await button("สร้างร่าง").count(), 0);
    await shot("wide-start");
    await ask("คุณช่วยผมทำอะไรได้บ้างตอนนี้");
    await checkHelp();
    await ask("ร่าง เพิ่มสมาชิก");
    await button("บันทึกร่าง").waitFor();
    await button("กลับไปถาม").click();
    await button("แชตใหม่").click();
    await ask("สร้างหลักสูตร C2T รุ่นที่ 2 รับ 80 คน");
    await button("บันทึกร่าง").waitFor();
    await ask("เผยแพร่เลย");
    const next = button("เผยแพร่และเปิดรุ่น 2");
    await next.waitFor();
    assert.equal((await root.load()).courses.length, 1);
    await next.click();
    await pane.getByText("ยืนยันรายการแล้ว", { exact: true }).waitFor();
    const created = await root.load();
    assert.equal(created.courses.length, 2);
    assert.equal(created.courses.find((c) => c.number === 2).state, "open");
    assert.equal(created.cohort.capacity, 72);
    assert.equal(await count(), 0);
    console.log(
      "New course saved and confirmed on desktop without copying members",
    );
    await open(375);
    await ask("สวัสดี");
    await pane.locator(".ask-answer").getByText(/สวัสดี/).waitFor();
    await ask("วันนี้มีอะไร");
    await pane.locator(".ask-answer").getByText("ภาพรวมวันนี้").waitFor();
    await shot("commands");
    await ask("ร่างเพิ่มสมาชิก");
    await button("บันทึกร่าง").waitFor();
    await shot("member");
    await button("กลับไปถาม").click();
    const prior = writes.length;
    await ask("พิมพ์แชทตอบสมาชิกให้หน่อย");
    assert.equal(await button("บันทึกร่าง").count(), 0);
    assert.equal(writes.length, prior);
    await button("ประวัติแชต").click();
    await thread(exact).waitFor();
    await shot("history-list");
    const amount = async () =>
      Number(
        (await db.query('SELECT COUNT(*) AS n FROM c2t."AssistantTurn"'))
          .rows[0].n,
      );
    const n = await amount();
    assert(n >= 12);
    for (const cmd of [
      'DELETE FROM c2t."AssistantTurn"',
      'UPDATE c2t."AssistantTurn" SET entry=entry',
      'TRUNCATE c2t."AssistantTurn"',
    ]) {
      await assert.rejects(db.query(cmd), /append-only/);
    }
    assert.equal(await amount(), n);
    await button("กลับไปแชต").click();
    await button("แชตใหม่").click();
    await ask("ภาระงานของทีม");
    await pane.locator(".ask-counts").waitFor();
    await ask("แล้วที่เกินนัดล่ะ");
    await pane.locator(".ask-answer-title").getByText("ภาระงานของทีม").waitFor();
    await pane.getByText(/ทีมไม่มีงานเกินนัด/).waitFor();
    assert.equal(await button("ร่างเพิ่มสมาชิก").count(), 0);
    await shot("follow-up");
    assert.equal(writes.length, prior);
    console.log(
      "Assistant history persisted, continued, read-only on replay, DB update, delete and truncate blocked; pointer/keyboard sizing saved",
    );
    assert.deepEqual(errors, []);
    console.log("Compact left menu, feature list and chat exclusion verified");
  } catch (e) {
    console.error(
      errors,
      writes,
      (await pane.innerText({ timeout: 500 }).catch(() => "")).slice(-380),
    );
    await p.screenshot({ path: out + "/error.png" });
    throw e;
  } finally {
    await browser.close();
  }
}
