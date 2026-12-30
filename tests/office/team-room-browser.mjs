import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { address } from "./sandbox.mjs";

const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const select = (page, name) =>
  page.locator(".team-contact").filter({ hasText: name }).click();
const ready = (page) => page.locator('main[aria-busy="false"]').waitFor();
const log = (page) => page.getByRole("log", { name: "ข้อความภายใน" });
const shot = async (page, name) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: ".local/qa/team/" + name + ".png",
    animations: "disabled",
  });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "unexpected horizontal scroll in " + name,
  );
  for (const el of await page
    .locator(
      ".team-log, .chat-toolbar, .team-thread, .team-target, .team-roster",
    )
    .all()) {
    assert(
      await el.evaluate((node) => node.scrollWidth <= node.clientWidth + 1),
      "overflow in " + name,
    );
  }
};

export async function teamRoomBrowser(event) {
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  const open = async (id, width = 1420, height = 900) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(8800);
    page.on("pageerror", (error) => errors.push(error.message));
    await page.goto(address + "?as=" + id + "&cohort=c1&view=team");
    await page.locator(".team-contact").first().waitFor();
    return page;
  };
  const room = "ทีมประสานงานวันเปิดรุ่น";
  let root, receiver;
  try {
    root = await open("root");
    await select(root, "เจ้าหน้าที่ทั้งรุ่น");
    await log(root).getByText(event.title).waitFor();
    await root.getByRole("button", { name: "เปิดร่างกำหนดการ" }).waitFor();
    await ready(root);
    await shot(root, "staff-draft");
    await click(root, "สร้างกลุ่ม");
    const dialog = root.getByRole("dialog");
    await dialog.getByLabel("ชื่อกลุ่ม").fill(room);
    await dialog.getByPlaceholder("ค้นหาชื่อหรือบทบาท").click();
    const candidate = root.getByRole("option", { name: /พิมพ์ชนก/ });
    await candidate.waitFor();
    await root.keyboard.press("Escape");
    await candidate.waitFor({ state: "hidden" });
    assert(
      await dialog.isVisible(),
      "first Escape must close only the staff picker",
    );
    await dialog.getByPlaceholder("ค้นหาชื่อหรือบทบาท").click();
    await candidate.click();
    await shot(root, "room-picker");
    await root.getByRole("option", { name: /วิภาวี/ }).click();
    await root.keyboard.press("Escape");
    await candidate.waitFor({ state: "hidden" });
    await click(dialog, "สร้างกลุ่ม");
    await root.locator(".team-target").getByText(room).waitFor();
    await click(root, "ดูผู้ร่วมแชต");
    await dialog.getByText(/วิภาวี/).waitFor();
    await dialog.getByText(/พิมพ์ชนก/).waitFor();
    await click(dialog, "ปิดรายชื่อ");
    await dialog.waitFor({ state: "hidden" });
    const composer = root.getByLabel("พิมพ์ข้อความภายใน");
    await click(root, "เลือกสติกเกอร์");
    await root.getByRole("button", { name: "Thanks" }).waitFor();
    await shot(root, "room-stickers");
    await root.keyboard.press("Escape");
    await root
      .getByRole("button", { name: "Thanks" })
      .waitFor({ state: "hidden" });
    await root.waitForFunction(
      () =>
        document.activeElement?.getAttribute("aria-label") === "เลือกสติกเกอร์",
      undefined,
      { timeout: 3000 },
    );
    await click(root, "เลือกสติกเกอร์");
    await click(root, "Thanks");
    await click(root, "ส่ง");
    await log(root).getByAltText("สติกเกอร์ Thanks").waitFor();
    const filename = "ห้องรับรอง.webp";
    await root.getByLabel("เลือกรูปหรือวิดีโอ").setInputFiles({
      name: filename,
      mimeType: "image/webp",
      buffer: await readFile("packages/brand/c2t-roundtable.webp"),
    });
    await root.getByAltText("ตัวอย่างรูปก่อนส่ง").waitFor();
    await composer.fill("ขอให้ทุกคนมาถึงก่อนเปิดห้อง 30 นาที");
    await click(root, "ส่ง");
    await log(root).getByAltText(filename).waitFor();
    const documentName = "จุดรับลงทะเบียน.pdf";
    await root.getByLabel("เลือกไฟล์แนบ").setInputFiles({
      name: documentName,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
    });
    await click(root, "ส่ง");
    await log(root).getByText(documentName).waitFor();
    await root
      .locator("[data-sonner-toast]")
      .first()
      .waitFor({ state: "hidden" });
    await shot(root, "room-media");
    receiver = await open("bd", 390, 844);
    await select(receiver, "เจ้าหน้าที่ทั้งรุ่น");
    await log(receiver).getByText(event.title).waitFor();
    assert.equal(
      await receiver.getByRole("button", { name: "เปิดร่างกำหนดการ" }).count(),
      0,
    );
    await ready(receiver);
    await click(receiver, "รายชื่อเจ้าหน้าที่");
    await shot(receiver, "room-directory");
    const bell = receiver.getByRole("button", { name: /แจ้งเตือนของฉัน/ });
    await bell.click();
    const notices = receiver.getByRole("dialog");
    const roomAlert = notices.getByRole("button").filter({ hasText: room });
    await roomAlert.getByText("3 ข้อความใหม่").waitFor();
    await shot(receiver, "room-bell");
    await roomAlert.click();
    await notices.waitFor({ state: "hidden" });
    await log(receiver).getByText(documentName).waitFor();
    const image = log(receiver).getByAltText(filename);
    await image.waitFor();
    assert(
      await image.evaluate((el) => el.decode().then(() => el.naturalWidth > 0)),
    );
    await log(receiver).getByAltText("สติกเกอร์ Thanks").waitFor();
    await ready(receiver);
    await receiver.waitForFunction(() => {
      const node = document.querySelector(".team-log");
      return node && node.scrollHeight - node.scrollTop - node.clientHeight < 2;
    });
    await shot(receiver, "room-received");
    await image.click();
    await receiver.getByRole("dialog").getByAltText(filename).waitFor();
    await shot(receiver, "room-expanded");
    await receiver.keyboard.press("Escape");
    await receiver.getByRole("dialog").waitFor({ state: "hidden" });
    const download = receiver.waitForEvent("download");
    await log(receiver).getByText(documentName).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), documentName);
    assert.equal(await file.failure(), null);
    await receiver.setViewportSize({ width: 320, height: 680 });
    await receiver.getByLabel("พิมพ์ข้อความภายใน").fill("รับทราบครับ");
    await click(receiver, "ส่ง");
    await log(receiver).getByText("รับทราบครับ").waitFor();
    await shot(receiver, "room-small");
    await log(root).getByText("รับทราบครับ").waitFor({ timeout: 15000 });
    assert.equal(
      await log(root)
        .getByText(/อ่านแล้ว 1\/2/)
        .count(),
      3,
    );
    await click(root, "เปลี่ยนเป็นโหมดกลางคืน");
    await root.locator('html[data-mantine-color-scheme="dark"]').waitFor();
    await shot(root, "room-dark");
    await root.setViewportSize({ width: 768, height: 720 });
    await shot(root, "room-tablet");
    await root.setViewportSize({ width: 1420, height: 900 });
    await click(root, "เปลี่ยนเป็นโหมดกลางวัน");
    const task = "เตรียมจุดลงทะเบียนพาร์ตเนอร์";
    const result = "ตรวจจุดลงทะเบียนเรียบร้อย";
    await select(root, "วิภาวี โจว");
    await click(root, "มอบงาน");
    await dialog.getByRole("combobox", { name: "ผู้รับงาน" }).click();
    const bdOption = root.getByRole("option", { name: /วิภาวี/ });
    await bdOption.waitFor();
    await shot(root, "bd-picker");
    await root.keyboard.press("Escape");
    await bdOption.waitFor({ state: "hidden" });
    assert(await dialog.isVisible());
    await dialog.getByLabel("งานที่ต้องทำ").fill(task);
    await click(dialog, "มอบงาน");
    await log(root).getByText(task).waitFor();
    await receiver.reload();
    await bell.click();
    const workAlert = notices.getByRole("button").filter({ hasText: task });
    await workAlert.waitFor();
    assert.equal(
      await roomAlert.count(),
      0,
      "opening the room clears the received messages from the bell",
    );
    await shot(receiver, "bd-assignment-alert");
    await workAlert.click();
    await notices.waitFor({ state: "hidden" });
    const card = receiver
      .locator('.team-job[data-selected="true"]')
      .filter({ hasText: task });
    await click(card, "คุยกับผู้มอบ");
    await log(receiver).getByText(task).waitFor();
    await click(receiver, "รับงาน");
    await click(receiver, "แจ้งผลงาน");
    const close = receiver.getByRole("dialog");
    await close.getByLabel("ผลที่ได้").fill(result);
    await click(close, "บันทึกผลและปิดงาน");
    await log(receiver).getByText(result, { exact: false }).waitFor();
    await root.reload();
    await log(root).getByText(result, { exact: false }).waitFor();
    await shot(root, "bd-accepted-work");
    assert.deepEqual(errors, []);
    console.log(
      "OK · Root creates a private room, BD receives sticker, photo and PDF, replies on mobile, accepts and closes a DM assignment",
    );
  } catch (error) {
    await root?.screenshot({ path: ".local/qa/team/room-issue-admin.png" });
    await receiver?.screenshot({
      path: ".local/qa/team/room-issue-receiver.png",
    });
    throw error;
  } finally {
    await browser.close();
  }
}
