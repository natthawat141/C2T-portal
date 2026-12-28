import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const base = new URL(memberAddress).origin;
const origin = "https://example.org/slides";
const title = "เวิร์กช็อปการลงทุน";
const name = "เอกสารประกอบการเรียน.pdf";
const pdf = Buffer.from("%PDF-1.4\n% C2T disposable test handout\n%%EOF");
const video = Buffer.concat([
  Buffer.from("000000186674797069736f6d0000020069736f6d69736f32", "hex"),
  Buffer.alloc(4 * 1024 * 1024),
]);
const photo = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64",
);
const upload = (actor, data, fileName = name) =>
  actor.client.post(actor.path + "/materials", {
    headers: {
      ...actor.headers,
      "content-type": "application/octet-stream",
      "x-c2t-file-name": encodeURIComponent(fileName),
    },
    data,
  });
const download = (actor, event, id) =>
  actor.client.get(actor.path + "/events/" + event + "/materials/" + id, {
    headers: actor.headers,
  });
const checkFile = async (actor, event, id, bytes) => {
  const response = await download(actor, event, id);
  assert.equal(response.status(), 200);
  assert.match(response.headers()["cache-control"], /no-store/);
  assert.match(response.headers()["content-disposition"], /^attachment/);
  assert.deepEqual(await response.body(), bytes);
};
const shot = async (page, name) => {
  await page.evaluate(() => document.fonts.ready);
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({
    path: ".local/qa/materials/" + name + ".png",
    animations: "disabled",
  });
};

await sandbox(async (role) => {
  const root = await role("root");
  const admin = await role("programme");
  const member = await role("c1-e1");
  const other = await role("c1-e5");
  const outside = await role("root", "c2");
  const get = async (actor, event) =>
    (await actor.get()).meetings.find((e) => e.id === event);
  assert.equal((await upload(member, pdf)).status(), 403);
  assert.equal((await upload(admin, Buffer.from("Not a PDF"))).status(), 400);
  assert.equal((await upload(admin, photo, "wrong.pdf")).status(), 400);
  const staged = await upload(admin, pdf);
  assert.equal(staged.status(), 201);
  const pending = await staged.json();
  assert.deepEqual(Object.keys(pending).sort(), ["id", "mime", "name", "size"]);
  const proposal = {
    title,
    type: "class",
    venue: "สำนักงาน",
    target: "all",
    starts: new Date(Date.now() + 3600000).toISOString(),
    ends: new Date(Date.now() + 7200000).toISOString(),
    materialIds: [pending.id],
  };
  await root.cmd("event.save", proposal, 403);
  await outside.cmd("event.save", proposal, 404);

  const sharedGuest = await role("c1-e91", "c2");
  const host = await admin.cmd("event.save", {
    ...proposal,
    title: "เอกสารกิจกรรมข้ามรุ่น",
  });
  const scopes = ["c1", "c2"];
  const list = await root.client.post(root.path + "/audience", {
    headers: root.headers,
    data: { event: host.id, cohorts: scopes },
  });
  const audience = await list.json();
  await root.cmd("event.publish", {
    event: host.id,
    cohorts: scopes,
    ids: [member.ctx.id, sharedGuest.ctx.id],
    fingerprint: audience.fingerprint,
  });
  const mirror = (await sharedGuest.get()).meetings.find(
    (m) => m.title === "เอกสารกิจกรรมข้ามรุ่น",
  );
  assert(mirror?.mirror);
  await checkFile(sharedGuest, mirror.id, pending.id, pdf);
  await root.cmd("event.materials", {
    event: host.id,
    version: (await get(root, host.id)).version,
    materialIds: [],
  });
  assert.equal(
    (await download(sharedGuest, mirror.id, pending.id)).status(),
    404,
  );

  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  const open = async (width) => {
    const page = await browser.newPage({
      viewport: { width, height: 840 },
      locale: "th-TH",
      reducedMotion: "reduce",
    });
    page.on("pageerror", (e) => errors.push(e.message));
    page.setDefaultTimeout(12000);
    return page;
  };
  try {
    const desk = await open(1366);
    await desk.goto(address + "?as=programme&cohort=c1&view=schedule");
    await desk.getByRole("button", { name: "สร้างกิจกรรม", exact: true }).click();
    const form = desk.getByRole("dialog").last();
    await form.getByLabel("ชื่อนัด").fill(title);
    await form.getByLabel("สถานที่และห้อง").fill("ห้องเรียน");
    await form.getByLabel("ลิงก์เอกสารประกอบ").fill(origin);
    await form.getByLabel("เลือกไฟล์ประกอบกิจกรรม").setInputFiles([
      { name, mimeType: "application/pdf", buffer: pdf },
      { name: "ตัวอย่าง.png", mimeType: "image/png", buffer: photo },
      { name: "บทเรียน.mp4", mimeType: "video/mp4", buffer: video },
    ]);
    await form.getByText(/บทเรียน.mp4/).scrollIntoViewIfNeeded();
    await shot(desk, "desk");
    await form.getByRole("button", { name: "เก็บร่าง" }).click();
    await desk.waitForURL((url) => url.searchParams.has("id"));
    const id = new URL(desk.url()).searchParams.get("id");
    const draft = await get(root, id);
    assert.equal(draft.state, "draft");
    assert.equal(draft.material, origin);
    assert.equal(draft.materialFiles.length, 3);
    const [file, image, clip] = draft.materialFiles;
    assert(!JSON.stringify(draft).includes("object:v1:"));
    assert.equal(await get(member, id), undefined);
    assert.equal((await download(member, id, file.id)).status(), 403);
    await checkFile(admin, id, file.id, pdf);
    await admin.cmd("event.save", { ...proposal, materialIds: [file.id] }, 403);
    const preview = await root.client.post(root.path + "/audience", {
      headers: root.headers,
      data: { event: id, cohorts: ["c1"] },
    });
    const { fingerprint } = await preview.json();
    await root.cmd("event.publish", {
      event: id,
      cohorts: ["c1"],
      ids: [member.ctx.id],
      fingerprint,
    });
    assert.equal((await download(other, id, file.id)).status(), 403);
    assert.equal((await download(outside, id, file.id)).status(), 404);
    await checkFile(member, id, file.id, pdf);
    await checkFile(member, id, image.id, photo);
    await checkFile(member, id, clip.id, video);
    const phone = await open(375);
    await phone.addInitScript(() => localStorage.setItem("cuw.lang", "th"));
    await phone.goto(base + "/events/" + id + "?as=c1-e1");
    await phone.getByText(name, { exact: true }).scrollIntoViewIfNeeded();
    await shot(phone, "event");
    await phone.goto(base + "/programme/documents");
    await phone.locator('a[href="https://example.org/slides"]').waitFor();
    const item = phone.getByRole("listitem").filter({ hasText: name });
    await item.waitFor();
    await shot(phone, "member");
    const [saved] = await Promise.all([
      phone.waitForEvent("download"),
      item.getByRole("button", { name: /ดาวน์โหลด/ }).click(),
    ]);
    assert.equal(saved.suggestedFilename(), name);
    assert.deepEqual(await readFile(await saved.path()), pdf);
    const current = await get(admin, id);
    const update = {
      event: id,
      version: current.version,
      materialIds: [image.id],
    };
    await member.cmd("event.materials", update, 403);
    await admin.cmd(
      "event.materials",
      { ...update, version: current.version - 1 },
      409,
    );
    await desk.setViewportSize({ width: 375, height: 840 });
    await desk.goto(
      address + "?cohort=c1&view=schedule&kind=material&id=" + id,
    );
    await desk
      .getByRole("button", { name: "จัดการเอกสารประกอบ", exact: true })
      .click();
    const edit = desk.getByRole("dialog").last();
    await edit.getByRole("button", { name: "เอา " + name + " ออก" }).click();
    await edit.getByRole("button", { name: "เอา บทเรียน.mp4 ออก" }).click();
    await edit.getByRole("button", { name: "ตรวจรายการ" }).click();
    await edit.getByRole("button", { name: "ยืนยันการเผยแพร่" }).waitFor();
    await shot(desk, "review");
    await edit.getByRole("button", { name: "ยืนยันการเผยแพร่" }).click();
    await edit.waitFor({ state: "hidden" });
    assert.equal((await download(member, id, file.id)).status(), 404);
    await checkFile(member, id, image.id, photo);
    await phone.reload();
    await phone.getByText("ตัวอย่าง.png", { exact: true }).waitFor();
    assert.equal(await phone.getByText(name, { exact: true }).count(), 0);
    await admin.cmd("event.change", {
      event: id,
      cancel: true,
      reason: "ทดสอบสิทธิ์",
    });
    assert.equal((await download(member, id, image.id)).status(), 403);
    assert.deepEqual(errors, []);
    console.log(
      "OK · private PDF, PNG and 4 MiB MP4 via event, draft isolation, upload ownership, roster, member download, removal and cancellation",
    );
  } catch (error) {
    for (const [index, context] of browser.contexts().entries()) {
      await context
        .pages()[0]
        ?.screenshot({ path: ".local/qa/materials/failure" + index + ".png" });
    }
    throw error;
  } finally {
    await browser.close();
  }
}, true);
