import { strict as assert } from "node:assert";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const output = ".local/qa/connected";
mkdirSync(output, { recursive: true });
const roomName = "C2T Executive Dinner";
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
const visible = (page, text) =>
  page.getByRole("log").getByText(text, { exact: true }).first().waitFor();
async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: output + "/" + name + ".png",
    animations: "disabled",
  });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    name + " overflows",
  );
}
async function staffSend(page, text) {
  await page.getByRole("textbox", { name: /^ส่งถึง / }).fill(text);
  await click(page, "ส่ง");
  await visible(page, text);
}
async function memberSend(page, text) {
  const field = page.locator(".chat-composer textarea").first();
  await field.fill(text);
  await page.locator(".chat-composer button[type=submit]").click();
  await visible(page, text);
}
await sandbox(async (role) => {
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  // Same browser, separate tabs. Cookies share the loopback host across ports.
  const ctx = await browser.newContext({
    locale: "th-TH",
    reducedMotion: "reduce",
  });
  const problems = [];
  const open = async (url, width, height) => {
    const page = await ctx.newPage();
    await page.setViewportSize({ width, height });
    page.setDefaultTimeout(14000);
    page.on("pageerror", (e) => problems.push(e.message));
    page.on("response", (r) => {
      const path = new URL(r.url()).pathname;
      if (
        path.startsWith("/api/") &&
        (!path.startsWith("/api/v1/office/") || r.status() >= 400)
      )
        problems.push([path, r.status()]);
    });
    await page.goto(url);
    return page;
  };
  try {
    const guest = await role("c1-e1");
    const other = await role("c1-e5");
    const getChat = async (actor) => (await actor.get()).chat.threads;
    const previous = (await getChat(guest)).find((t) => t.kind === "class").id;
    const member = await open(
      new URL("/home?as=c1-e1", memberAddress).href,
      390,
      844,
    );
    await member.locator('.home-care[href="/chats/rm.c1-e1"]').waitFor();
    await shot(member, "home");
    const rm = await open(
      address + "?as=rm&cohort=c1&view=chats&id=rm.c1-e1",
      1366,
      850,
    );
    await rm.getByRole("textbox", { name: /^ส่งถึง / }).waitFor();
    await member.locator(".home-care").click();
    await member.waitForURL("**/chats/rm.c1-e1");
    const field = member.locator(".chat-composer textarea").first();
    const question = "ขอทราบจุดลงทะเบียนสำหรับงานค่ำนี้ครับ";
    await field.fill(question);
    await member.reload();
    await field.waitFor();
    assert.equal(await field.inputValue(), question);
    await memberSend(member, question);
    await visible(rm, question);
    const answer = "ลงทะเบียนที่ห้องบอลรูม ชั้นสองค่ะ";
    await staffSend(rm, answer);
    await visible(member, answer);
    await rm.reload();
    await visible(rm, question);
    await shot(member, "member-direct");
    await shot(rm, "rm-direct");
    await member.reload();
    await visible(member, answer);
    await member.locator(".club-back").click();
    await member.waitForURL("**/chats");
    await member.locator('.club-row[data-room-kind="class"]').first().waitFor();
    await shot(member, "member-inbox");
    console.log(
      "PASS · portal Home → RM, mobile draft recovery, two-way messages and reload in same browser",
    );

    // Official room membership follows published group placement only.
    const staff = await open(
      address + "?as=programme&cohort=c1&view=groups",
      1440,
      900,
    );
    await click(staff, "สร้างกลุ่ม");
    const dialog = staff.getByRole("dialog").last();
    await dialog.getByLabel("ชื่อกลุ่ม").fill(roomName);
    await click(dialog, "เก็บร่าง");
    await dialog.waitFor({ state: "hidden" });
    const group = staff.getByRole("combobox", {
      name: "กลุ่มของ Chen Wei",
      exact: true,
    });
    await group.click();
    const placed = staff.waitForResponse((r) =>
      r.url().endsWith("/actions/group.place"),
    );
    await staff.getByRole("option", { name: new RegExp(roomName) }).click();
    assert((await placed).ok());
    assert(!(await getChat(guest)).some((t) => t.name === roomName));
    await click(staff, "เผยแพร่กลุ่ม");
    await dialog.getByText(new RegExp(roomName)).first().waitFor();
    await shot(staff, "staff-group-preview");
    await click(dialog, "เผยแพร่และแจ้งสมาชิก");
    await dialog.waitFor({ state: "hidden" });
    const room = (await getChat(guest)).find((t) => t.name === roomName);
    assert(room && room.kind === "class");
    assert(!(await getChat(guest)).some((t) => t.id === previous));
    assert(!(await getChat(other)).some((t) => t.id === room.id));
    const row = member.locator(".club-row").filter({ hasText: roomName });
    await row.waitFor();
    await staff.goto(
      address +
        "?cohort=c1&view=chats&tab=groups&id=" +
        encodeURIComponent(room.id),
    );
    const welcome = "จุดนัดพบอยู่ที่โต๊ะหมายเลขห้าค่ะ";
    await staffSend(staff, welcome);
    await row.getByText(welcome, { exact: true }).waitFor();
    await row.click();
    await visible(member, welcome);
    assert.equal(await member.getByRole("log").getByText(question).count(), 0);
    const received = "รับทราบครับ ผมกำลังเดินไปที่โต๊ะ";
    await memberSend(member, received);
    await visible(staff, received);
    await shot(staff, "staff-group");
    await member.reload();
    await visible(member, received);
    await visible(member, welcome);
    await shot(member, "member-group");
    await member.setViewportSize({ width: 1280, height: 800 });
    await shot(member, "member-desktop");
    const direct = (await getChat(guest)).find((t) => t.kind === "direct");
    assert.equal(direct.posts.filter((p) => p.text === question).length, 1);
    assert.equal(direct.posts.filter((p) => p.text === answer).length, 1);
    assert(!direct.posts.some((p) => p.text === received));
    const handler = await role("rm");
    const { id: need } = await guest.cmd("member.feedback", {
      subject: "ขอให้ช่วยหาคู่ค้า",
      description: "ข้อความเฉพาะผู้ดูแล",
    });
    await handler.cmd("need.update", {
      id: need,
      status: "contacted",
      text: "ติดต่อสมาชิกแล้ว",
    });
    await handler.cmd("need.update", {
      id: need,
      status: "consent",
      owner: "bd",
      text: "แนะนำคู่ค้าจัดแสดงสินค้า",
    });
    await member.goto(new URL("/updates", memberAddress).href);
    const permission = member
      .locator("article")
      .filter({ hasText: "ขอให้ช่วยหาคู่ค้า" });
    await permission
      .getByRole("button", { name: "Allow referral", exact: true })
      .click();
    const withdraw = permission.getByRole("button", {
      name: "Withdraw permission",
      exact: true,
    });
    await withdraw.waitFor();
    assert.equal(
      (await guest.get()).needs.find((n) => n.id === need)?.consent,
      true,
    );
    await shot(member, "business-consent");
    await withdraw.click();
    await permission.waitFor({ state: "hidden" });
    assert.ok(
      !(await guest.get()).needs.some((n) => n.id === need && n.consent),
    );
    console.log(
      "PASS · member sees scoped referral, grants and withdraws permission in the member app",
    );
    assert.deepEqual(problems, []);
    console.log(
      "PASS · staff-created class room, member access only after publication, replies persisted and no cross-room leak",
    );
  } catch (error) {
    console.error("Page errors", problems);
    for (const [i, page] of ctx.pages().entries()) {
      console.error(
        i,
        page.url(),
        (await page.locator("body").innerText()).slice(-550),
      );
      await page.screenshot({ path: output + "/failed-" + i + ".png" });
    }
    throw error;
  } finally {
    await browser.close();
  }
}, true);
