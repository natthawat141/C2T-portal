import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";
import { handoffAlerts, reviewQueue } from "@c2t/types/office-work";
const shots = process.env.SHOT_DIR;
const image = await readFile(
  new URL("../../packages/brand/c2t-roundtable.webp", import.meta.url),
);
const picture = { name: "แผนงาน.webp", mimeType: "image/webp", buffer: image };
const person = "c1-e1";
const getNeed = async (actor, id) =>
  (await actor.get()).needs.find((n) => n.id === id);
const work = async (actor, id) =>
  handoffAlerts(await actor.get()).some((item) => item.to.id === id);
const download = (actor, id) =>
  actor.client.get(actor.path + "/files/" + id, { headers: actor.headers });
async function upload(actor, purpose = "review", status = 201) {
  const response = await actor.client.post(actor.path + "/media/" + purpose, {
    headers: {
      ...actor.headers,
      "x-c2t-actor": actor.ctx.id,
      "x-c2t-file-name": encodeURIComponent(picture.name),
      "content-type": "application/octet-stream",
    },
    data: image,
  });
  assert.equal(response.status(), status);
  return (await response.json()).uploadId;
}
const button = (target, name) =>
  target.getByRole("button", { name, exact: true });
async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready);
  if (shots) {
    await mkdir(shots, { recursive: true });
    await page.screenshot({
      path: join(shots, name + ".png"),
      animations: "disabled",
    });
  }
  for (const part of await page
    .locator(
      "html, .talk-heading:visible, .edit-scroll:visible, .rm-brief:visible",
    )
    .all()) {
    assert(
      await part.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
      name + " overflow",
    );
  }
}
await sandbox(async (role) => {
  const [rm, manager, root, lead, west, member, bd, other] = await Promise.all([
    ...["rm", "manager", "root", "lead", "rm2", person, "bd"].map((key) =>
      role(key),
    ),
    role("rm", "c2"),
  ]);
  const plain = "งานส่วนตัวของ RM เท่านั้น";
  const payload = { person, text: plain, followUp: true };
  const { id: mine } = await rm.cmd("need.create", payload);
  assert.equal((await getNeed(rm, mine)).description, plain);
  for (const actor of [manager, root, lead, member, west, bd]) {
    const d = await actor.get();
    assert(!d.needs.some((n) => n.id === mine));
    assert(!JSON.stringify(d).includes(plain));
  }
  const { id: scheduled } = await rm.cmd("need.create", {
    ...payload,
    due: new Date(Date.now() + 3600000).toISOString(),
  });
  assert((await getNeed(rm, scheduled)).due);
  await rm.cmd("need.update", {
    id: scheduled,
    status: "closed",
    text: "ติดตามแล้ว",
  });
  await rm.cmd("need.review", {
    id: mine,
    action: "submit",
    text: "ขอให้หัวหน้าช่วยดู",
  });
  assert.equal((await getNeed(manager, mine)).description, "");
  assert(!JSON.stringify(await manager.get()).includes(plain));
  assert(await work(manager, mine));
  console.log(
    "PASS · optional follow-up and intentional escalation without publishing RM notes",
  );
  const text = "เทียบค่าขนส่งทางเรือ\nต้องการติดต่อผู้เชี่ยวชาญ\nส่งตัวอย่างประกอบ";
  const draft = { person, text, handoff: true };
  await upload(member, "review", 403);
  await upload(bd, "review", 403);
  await rm.cmd(
    "need.create",
    { ...draft, uploadId: await upload(rm, "chat") },
    403,
  );
  const uploadId = await upload(rm);
  const before = reviewQueue(await manager.get()).length;
  await rm.cmd("need.create", { ...draft, uploadId, text: "" }, 400);
  assert.equal(reviewQueue(await manager.get()).length, before);
  await west.cmd("need.create", { ...draft, uploadId }, 403);
  const { id } = await rm.cmd("need.create", { ...draft, uploadId });
  const file = (await getNeed(rm, id)).review.messages[0].file;
  for (const actor of [manager, root, lead, rm]) {
    const n = await getNeed(actor, id);
    assert.equal(n.review.internalTitle, text.split("\n")[0]);
    assert.equal(n.review.waitingFor, "manager");
    assert.equal(n.review.messages[0].text, text);
    assert((await download(actor, file.id)).ok());
    if (actor !== rm) assert(await work(actor, id));
  }
  for (const actor of [west, member, bd, other]) {
    const view = JSON.stringify(await actor.get());
    assert(!view.includes("เทียบค่าขนส่งทางเรือ") && !view.includes(file.id));
    assert(!(await download(actor, file.id)).ok());
  }
  await rm.cmd("need.create", { ...draft, uploadId }, 404);
  console.log(
    "PASS · one transaction notifies authorized reviewers, private image checks, no leaked titles or reused file",
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  const open = async (as, view, width) => {
    const p = await browser.newPage({ viewport: { width, height: 858 } });
    p.setDefaultTimeout(10000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(address + "?as=" + as + "&cohort=c1&view=" + view);
    return p;
  };
  const page = await open("rm", "chats&tab=direct&id=rm." + person, 1366);
  try {
    const help = "ขอให้หัวหน้าช่วย";
    await button(page, help).waitFor();
    await shot(page, "chat-1366");
    const dialog = page.getByRole("dialog");
    const memo = "สิ่งที่ต้องตามต่อ";
    await button(page, "เก็บไว้ตามต่อ").click();
    const field = dialog.getByRole("textbox", { name: memo });
    await field.waitFor();
    assert((await field.innerText()).trim());
    await field.fill("รอตรวจราคาเอง ไม่มีเวลานัด");
    await button(dialog, "เก็บไว้ตามต่อ").click();
    await dialog.waitFor({ state: "hidden" });
    assert(
      (await rm.get()).needs.some(
        (n) =>
          n.followUp && n.description === "รอตรวจราคาเอง ไม่มีเวลานัด" && !n.due,
      ),
    );
    const title = "ขอผู้ประสานงานในเซี่ยงไฮ้";
    await button(page, help).click();
    const editor = dialog.getByRole("textbox", { name: "สรุปถึงหัวหน้า" });
    await editor.fill(title);
    await editor.press("Enter");
    await page.keyboard.insertText("• ขอเทียบต้นทุนส่งทางเรือ");
    await dialog.locator("input[type=file]").setInputFiles(picture);
    await dialog.getByAltText("รูปแนบก่อนส่ง").waitFor();
    await shot(page, "editor-1366");
    await page.keyboard.press("Escape");
    await dialog.waitFor({ state: "hidden" });
    await button(page, help).click();
    await editor.waitFor();
    assert((await editor.innerText()).includes(title));
    await dialog.getByAltText("รูปแนบก่อนส่ง").waitFor();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, "editor-390");
    await button(dialog, "ส่งให้หัวหน้า").click();
    await dialog.waitFor({ state: "hidden" });
    const received = (await manager.get()).needs.find(
      (n) => n.review?.internalTitle === title,
    );
    assert(received?.review.messages[0].file);
    assert(await work(manager, received.id));
    await page.goto(address + "?cohort=c1&view=members&id=" + person);
    await button(page, help).waitFor();
    for (const width of [320, 390, 973, 1366]) {
      await page.setViewportSize({ width, height: 800 });
      await shot(page, "profile-" + width);
    }
    const beforeCases = (await rm.get()).cases.length;
    await page.goto(
      address + "?cohort=c1&view=chats&tab=direct&id=rm." + person,
    );
    await page
      .getByRole("button", { name: /ตัวเลือกข้อความ/ })
      .last()
      .click();
    await page.getByRole("menuitem", { name: "เปิดเคสจากข้อความ" }).click();
    await dialog.getByText(/สมาชิกจะได้รับแจ้ง/).waitFor();
    assert((await dialog.locator("textarea").first().inputValue()).trim());
    assert.equal((await rm.get()).cases.length, beforeCases);
    await button(dialog, "เปิดเคส").click();
    const back = button(page, "กลับไปคุยในแชต");
    await back.waitFor();
    const id = new URL(page.url()).searchParams.get("id");
    const find = async (actor, id) =>
      (await actor.get()).cases.find((t) => t.id === id);
    assert.equal((await find(rm, id)).source, "chat");
    assert.equal((await find(member, id)).source, undefined);
    assert.equal((await find(west, id))?.source, undefined);
    await shot(page, "case-chat");
    await back.click();
    await button(page, help).waitFor();
    assert.equal(new URL(page.url()).searchParams.get("id"), "rm." + person);
    const caseBody = { type: "private", subject: "บัตรหาย", text: "ขอทำบัตรใหม่" };
    const requested = await member.cmd("member.ask", caseBody);
    assert.equal((await find(rm, requested.id)).source, "member");
    const opened = await rm.cmd("case.create", { person, ...caseBody });
    assert.equal((await find(rm, opened.id)).source, "staff");
    console.log(
      "PASS · explicit service case only, staff/member/chat evidence, return to source thread",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · RM chat saves with no time, sends document and photo once, edit survives Escape, member profile 320/390/973/1366",
    );
  } catch (e) {
    if (shots) await page.screenshot({ path: join(shots, "issue.png") });
    throw e;
  } finally {
    await browser.close();
  }
  const memo = "ตรวจราคาเส้นทางใหม่ก่อนแจ้งผลสมาชิก";
  const { id: active } = await rm.cmd("need.create", {
    person,
    text: memo,
    followUp: true,
  });
  assert.equal((await getNeed(rm, active)).description, memo);
  assert.equal(await getNeed(west, active), undefined);
  await root.cmd("member.assign", {
    ids: [person],
    owner: west.ctx.grant,
    reason: "เปลี่ยนผู้ดูแลเพื่อรับช่วงงานติดตาม",
  });
  const transferred = await getNeed(west, active);
  assert.equal(transferred.owner, west.ctx.grant);
  assert.equal(transferred.followUp, true);
  assert.equal(transferred.status, "pending");
  assert.equal(transferred.description, memo);
  assert.equal(await getNeed(west, scheduled), undefined);
  for (const actor of [rm, manager, lead, root, member, bd, other]) {
    const d = await actor.get();
    assert(!d.needs.some((n) => n.id === active));
    assert(!JSON.stringify(d).includes(memo));
  }
  console.log(
    "PASS · active follow-up moves only to the new RM, closed memo stays out",
  );
}, true);
