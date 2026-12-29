import assert from "node:assert/strict";
import { join } from "node:path";
import { statSync } from "node:fs";
import { folder, pending, read, review, update } from "./queue.mjs";
import { question, answer, title, body } from "./handoff.mjs";
const exact = (page, text) => page.getByText(text, { exact: true });
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const message = (page, text) => exact(page.getByRole("log"), text);

async function check(c, p) {
  switch (c.id) {
    case "Q01":
    case "Q03": {
      await p.locator('.home-care[href="/chats/rm.c1-e1"]').click();
      if (c.id === "Q01") {
        await p.locator(".chat-composer textarea").first().fill(question);
        await p.locator(".chat-composer button[type=submit]").click();
        await message(p, question).waitFor();
      }
      await p.reload();
      await message(p, question).waitFor();
      assert.equal(await message(p, question).count(), 1);
      if (c.id === "Q01") return "ส่งคำถามแล้ว โหลดห้องใหม่ยังพบข้อความเดียว";
      await message(p, answer).waitFor();
      assert.equal(await message(p, answer).count(), 1);
      return "หลังเปิดใหม่เห็นคำถามและคำตอบ ห้องบัว ชั้นสอง";
    }
    case "Q02": {
      const field = p.getByRole("textbox", { name: /^ส่งถึง / });
      await p.getByText("Chen Wei", { exact: false }).first().click();
      await message(p, question).waitFor();
      await field.fill(answer);
      await click(p, "ส่ง");
      await message(p, answer).waitFor();
      return "RM เห็นคำถามของ Chen Wei และตอบในห้องเดิม";
    }
    case "Q04": {
      await click(p, "สร้างประกาศ");
      const dialog = p.getByRole("dialog").last();
      await dialog.getByRole("combobox", { name: /^ผู้รับ/ }).click();
      await p.getByRole("option", { name: "เลือกรายคน" }).click();
      await dialog
        .locator("input")
        .and(dialog.getByLabel(/^รายชื่อ/))
        .click();
      await p.getByRole("option", { name: /Chen Wei/ }).click();
      await p.keyboard.press("Tab");
      await dialog.getByLabel("หัวเรื่อง").fill(title);
      await dialog.getByLabel("ข้อความ").fill(body);
      await click(dialog, "ตรวจรายการ");
      await exact(dialog, "ผู้รับ 1 คน").waitFor();
      await dialog.getByText(/Chen Wei/).waitFor();
      await click(dialog, "ยืนยันส่ง");
      await dialog.waitFor({ state: "hidden" });
      await p.getByPlaceholder("ค้นหา").first().fill("UAT-Q04");
      await exact(p, title).waitFor();
      return "ตรวจชื่อ Chen Wei และยอด 1 คนก่อนยืนยัน พบประกาศในรายการ";
    }
    case "Q05": {
      const row = p.locator("article").filter({ hasText: title });
      await exact(row, body).waitFor();
      await row
        .getByRole("button", {
          name: /ทำเครื่องหมายว่าอ่านแล้ว|Mark as read|标为已读/,
        })
        .click();
      await row.getByText(/^(อ่านแล้ว|Read|已读)$/).waitFor();
      await p.reload();
      await row.getByText(/^(อ่านแล้ว|Read|已读)$/).waitFor();
      return "เห็นห้องบัว เวลา 09.30 น. แล้วทำเครื่องหมายอ่านแล้ว สถานะยังอยู่หลังโหลดใหม่";
    }
    case "Q06":
      await p.locator("article time").first().waitFor();
      assert.equal(await p.getByText(/UAT-Q04/).count(), 0);
      return "รายการของ Zhang Lin มีประกาศของตนและไม่พบ UAT-Q04";
    case "Q07": {
      await p.getByPlaceholder("ค้นหา").first().fill("UAT-Q04");
      const row = p.getByRole("row").filter({ hasText: title });
      await row.waitFor();
      assert.equal(await row.count(), 1);
      assert.match(await row.innerText(), /Chen Wei/);
      assert.match(await row.innerText(), /อ่านแล้ว/);
      return "ในตารางเห็น Chen Wei อ่านแล้ว 1 แถว";
    }
    case "R14": {
      const row = p.getByRole("row").filter({ hasText: "เยี่ยมชมพื้นที่ธุรกิจ" });
      await row.waitFor();
      const info = await row.innerText();
      for (const part of [
        "Wang Lei",
        "รอติดต่อ",
        "แบบสำรวจ",
        "ขอให้ติดต่อ",
        "ยังไม่อนุญาต",
      ])
        assert(info.includes(part), part);
      return "คำขอของ Wang Lei มาจากแบบสำรวจ ขอให้ติดต่อ ยังไม่อนุญาตให้ส่งต่อ";
    }
    case "R15": {
      const search = p.getByPlaceholder("ค้นหาดีล", { exact: true });
      await search.fill("เยี่ยมชมพื้นที่ธุรกิจ");
      await exact(p, "ไม่พบรายการตามเงื่อนไข").waitFor();
      await search.fill("พันธมิตรนำเข้าสินค้า");
      await p.getByRole("row").filter({ hasText: "พันธมิตรนำเข้าสินค้า" }).waitFor();
      return "BD ไม่พบเรื่องเยี่ยมชมพื้นที่ธุรกิจ ค้นพบดีลพันธมิตรนำเข้าสินค้าที่โอนแล้ว";
    }
    case "P19": {
      await p
        .getByText(/หลังเรียน.*Opening Forum/)
        .first()
        .click();
      await exact(p, "71 จาก 84 คน").waitFor();
      assert.equal(
        await p.getByRole("button", { name: "เตือนผู้ที่ยังไม่ตอบ" }).count(),
        0,
      );
      await p.getByText("รายข้อ", { exact: false }).first().click();
      const result = p.locator(".survey-result").first();
      await result.waitFor();
      const detail = await result.locator(".survey-help").innerText();
      assert.match(detail, /ตอบ \d+/);
      return "Opening Forum ปิดรับแล้ว 71 จาก 84 คน ไม่มีปุ่มเตือน ข้อแรก " + detail;
    }
    default:
      throw Error(c.id);
  }
}
export async function pilot({ desk, app, r }) {
  const dir = folder(r.id);
  desk.setDefaultTimeout(6000);
  await desk.reload();
  await desk.locator("#actor").filter({ hasText: r.queue[0].id }).waitFor();
  await desk.screenshot({ path: join(dir, "desk.png") });
  for (const c of r.queue) {
    await desk.locator("#actor").filter({ hasText: c.id }).waitFor();
    await desk.locator("#open").click();
    await desk.locator("#open:enabled").waitFor({ timeout: 22000 });
    const p = app();
    assert(p);
    try {
      const text = await check(c, p);
      await p.evaluate(() => document.fonts.ready);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await desk.bringToFront();
      if (c.id === "Q01") {
        await desk.setViewportSize({ width: 390, height: 844 });
        await desk.screenshot({
          path: join(dir, "desk-mobile.png"),
          fullPage: true,
        });
        assert(
          await desk.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
        await desk.setViewportSize({ width: 1200, height: 820 });
      }
      await desk.locator("#note").fill(text);
      await desk.locator("input[value=observed]").check();
      await desk.locator("input[value=ไม่ได้ประเมิน]").check();
      await desk.locator("#send").click();
      await desk.locator("form").waitFor({ state: "hidden" });
      await exact(desk, "รอหัวหน้าตรวจ").waitFor();
      if (c.id === "Q01") {
        await desk.reload();
        await exact(desk, "รอหัวหน้าตรวจ").waitFor();
        await desk.screenshot({ path: join(dir, "waiting.png") });
      }
      const state = read(r.id);
      const proof = pending(state);
      assert.equal(proof?.id, c.id);
      assert.equal(proof.actorVerified, true);
      assert.equal(proof.note, text);
      assert.equal(proof.image, c.id + ".png");
      assert(statSync(join(dir, proof.image)).size > 0);
      assert.equal(await desk.locator("#open").isVisible(), false);
      const next = r.queue[state.entries.length]?.id ?? c.id;
      await assert.rejects(
        desk.evaluate((id) => window.openTask(id), next),
        /ยังไม่มีใบงาน/,
      );
      // Only scripted cases whose independent UI assertions above succeeded.
      update(r.id, (draft) =>
        review(draft, c.id, "pass", "ตรวจ DOM และบัญชีทดสอบแล้ว · " + text),
      );
    } catch (e) {
      console.error(c.id, await desk.locator("#warning").textContent());
      if (!p.isClosed()) await p.screenshot({ path: join(dir, "debug.png") });
      throw e;
    }
  }
  await exact(desk, "จบรอบทดลองแล้ว").waitFor();
  const done = read(r.id);
  assert.equal(done.entries.length, r.queue.length);
  assert(done.entries.every((e) => e.review?.verdict === "pass"));
  console.log("PASS · " + done.entries.length + " GUI tasks · " + r.id);
}
