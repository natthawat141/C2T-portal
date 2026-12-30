import assert from "node:assert/strict";
import { readFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
import { address, memberAddress, sandbox } from "./sandbox.mjs";

const shots = process.env.SHOT_DIR;
const photo = await readFile(
  new URL("../../packages/brand/c2t-roundtable.webp", import.meta.url),
);
const avatar = await readFile(
  new URL("../../packages/brand/rm-demo.jpg", import.meta.url),
);
const picture = {
  name: "ห้องประชุม.webp",
  mimeType: "image/webp",
  buffer: photo,
};
const button = (p, name) => p.getByRole("button", { name, exact: true });
async function shot(page, name) {
  if (shots) {
    await mkdir(shots, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: join(shots, name + ".png"),
      animations: "disabled",
    });
  }
  for (const region of await page
    .locator(
      "html, .head:visible, .chat-toolbar, .talk-heading, .talk-stream, .club-log",
    )
    .all()) {
    assert(
      await region.evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      "overflow: " + name + " " + (await region.getAttribute("class")),
    );
  }
}
const download = (a, id, type = "files") =>
  a.client.get(a.path + "/" + type + "/" + id, { headers: a.headers });
const office = (as, view) => address + "?as=" + as + "&cohort=c1&view=" + view;

async function upload(
  actor,
  purpose,
  file = picture,
  status = 201,
  owner = actor.id,
) {
  const res = await actor.client.post(actor.path + "/media/" + purpose, {
    headers: {
      ...actor.headers,
      "x-c2t-actor": owner,
      "x-c2t-file-name": encodeURIComponent(file.name),
      "content-type": "application/octet-stream",
    },
    data: file.buffer,
  });
  assert.equal(
    res.status(),
    status,
    actor.id + " " + purpose + " " + (await res.text()),
  );
  return res.json();
}

async function videoFixture(page) {
  return Buffer.from(
    await page.evaluate(async () => {
      const surface = document.createElement("canvas");
      surface.width = 160;
      surface.height = 100;
      const context = surface.getContext("2d");
      const stream = surface.captureStream(10);
      const recorder = new MediaRecorder(stream, { mimeType: "video/webm" });
      const bytes = new Promise((resolve) => {
        recorder.ondataavailable = async (e) =>
          resolve(Array.from(new Uint8Array(await e.data.arrayBuffer())));
      });
      recorder.start();
      for (const fill of ["#f7cb76", "#3176a1"]) {
        context.fillStyle = fill;
        context.fillRect(0, 0, 160, 100);
        await new Promise((resolve) => setTimeout(resolve, 180));
      }
      recorder.stop();
      for (const track of stream.getTracks()) track.stop();
      return bytes;
    }),
  );
}

await sandbox(async (role) => {
  const [rm, bd, west, other, root, manager, member, peer, partner, second] =
    await Promise.all([
      ...[
        "rm",
        "bd",
        "rm2",
        "bd2",
        "root",
        "manager",
        "c1-e1",
        "c1-e5",
        "partner",
      ].map((id) => role(id)),
      role("rm", "c2"),
    ]);
  const direct = async () =>
    (await rm.get()).chat.threads.find((t) => t.person === member.id);
  const latest = async () => (await direct()).posts.at(-1)?.id ?? "";
  const person = member.id;
  const another = await upload(rm, "chat");
  await upload(member, "avatar", picture, 403);
  await upload(partner, "chat", picture, 403);
  await upload(rm, "chat", picture, 403, root.id);
  await upload(rm, "chat", { ...picture, name: "wrong.pdf" }, 400);
  await upload(rm, "chat", { ...picture, name: "wrong.exe" }, 400);
  await upload(
    rm,
    "avatar",
    { ...picture, buffer: Buffer.concat([photo, photo, photo]) },
    400,
  );
  await upload(
    rm,
    "avatar",
    { name: "a.pdf", buffer: Buffer.from("%PDF-1.4\n%%EOF") },
    400,
  );
  const askProfile = async (data, expected) => {
    const res = await rm.client.post(rm.path + "/staff-profile", {
      headers: rm.headers,
      data: {
        name: rm.ctx.name,
        expectedUser: rm.id,
        expectedName: rm.ctx.name,
        ...data,
      },
    });
    assert.equal(res.status(), expected, await res.text());
  };
  await askProfile(
    { expectedAvatar: null, avatarUploadId: another.uploadId },
    403,
  );
  const ava = await upload(rm, "avatar");
  await rm.cmd("chat.send", { person, last: await latest(), file: ava }, 403);
  await member.cmd(
    "chat.send",
    { person, last: await latest(), file: another },
    403,
  );
  await rm.cmd(
    "chat.send",
    { person, last: await latest(), stickerId: "unsupported" },
    400,
  );
  await rm.cmd(
    "chat.send",
    { person, last: await latest(), file: another, stickerId: "great" },
    400,
  );
  assert.equal((await download(rm, another.uploadId)).status(), 404);
  console.log(
    "PASS · temporary file bound to uploader, scope and purpose, type and sticker checks",
  );
  const errors = [];
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const open = async (url, width = 1380, height = 910) => {
    const page = await browser.newPage({ viewport: { width, height } });
    page.setDefaultTimeout(16000);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(url);
    return page;
  };
  const send = async (page) => page.locator(".chat-submit").click();
  const mediaInput = (page) =>
    page.locator(".chat-composer input[type=file]").first();
  const checkImage = async (p, selector, min = 100) => {
    const image = p.locator(selector).last();
    await image.waitFor();
    await image.evaluate((img) => img.decode());
    await image.scrollIntoViewIfNeeded();
    const rect = await image.boundingBox();
    assert(
      rect.width >= min && rect.height >= 50,
      "media preview size " + JSON.stringify(rect),
    );
    return image;
  };
  try {
    const staff = await open(office("rm", "chats&tab=direct&id=rm.c1-e1"));
    const phone = await open(
      memberAddress + "?as=c1-e1&room=rm.c1-e1",
      390,
      844,
    );
    const profile = async () => {
      await staff.getByTitle("เลือกบัญชีสาธิต").click();
      await staff.getByRole("menuitem", { name: "แก้ไขโปรไฟล์ของฉัน" }).click();
      return staff.getByRole("dialog", { name: "แก้ไขโปรไฟล์ของฉัน" });
    };
    const modal = await profile();
    await modal.locator("input[type=file]").setInputFiles({
      name: "portrait.jpg",
      mimeType: "image/jpeg",
      buffer: avatar,
    });
    await button(modal, "คืนค่าเดิม").waitFor();
    await modal
      .locator("img")
      .first()
      .evaluate((el) => el.decode());
    await shot(staff, "self-profile");
    await button(modal, "บันทึกโปรไฟล์").click();
    await modal.waitFor({ state: "hidden" });
    await staff.reload();
    await staff
      .getByTitle("เลือกบัญชีสาธิต")
      .locator("img")
      .evaluate((el) => el.decode());
    const pic = (await rm.get()).context.avatar;
    assert(pic);
    assert.equal((await second.get()).context.avatar, pic);
    const teammate = await root.get();
    assert(teammate.team.peers.some((p) => p.avatar === pic));
    const viewed = await download(root, pic, "staff-avatars");
    assert.equal(viewed.status(), 200);
    assert.equal(viewed.headers()["content-type"], "image/jpeg");
    for (const actor of [member, partner])
      assert.equal((await download(actor, pic, "staff-avatars")).status(), 403);
    await askProfile({ expectedAvatar: null, avatarUploadId: null }, 409);
    console.log(
      "PASS · staff profile upload, preview, private photo after reload, stale edit blocked",
    );

    await button(staff, "เลือกสติกเกอร์").click();
    await button(staff, "Welcome").click();
    await send(staff);
    await checkImage(staff, ".talk-stream .chat-sticker");
    await staff.locator(".chat-composer textarea").fill("พบกันที่ห้องนี้ครับ");
    await mediaInput(staff).setInputFiles(picture);
    await staff.locator(".chat-selection img").waitFor();
    await shot(staff, "rm-composer");
    await send(staff);
    await checkImage(staff, ".talk-stream .chat-image img");
    await button(staff, "ขยายรูป " + picture.name).click();
    await checkImage(staff, ".chat-viewer img");
    await staff.keyboard.press("Escape");
    await staff.locator(".chat-viewer").waitFor({ state: "hidden" });
    await shot(staff, "rm-media");
    const privateFile = (await direct()).posts.at(-1).file.id;
    assert.deepEqual(await (await download(member, privateFile)).body(), photo);
    for (const actor of [bd, peer, west])
      assert.equal((await download(actor, privateFile)).status(), 403);
    await phone.reload();
    await checkImage(phone, ".club-log .club-sticker", 60);
    const preview = await checkImage(phone, ".club-preview img");
    await preview.click();
    await checkImage(phone, "dialog.club-picture[open] img");
    await phone.keyboard.press("Escape");
    await shot(phone, "member-media");
    const privateText = "ข้อความส่วนตัวขอความช่วยเหลือเรื่องขนส่ง";
    await phone.locator(".chat-composer textarea").fill(privateText);
    await phone.locator(".chat-composer button[type=submit]").click();
    await phone.getByRole("log").getByText(privateText).waitFor();
    await staff.reload();
    await staff.getByRole("log").getByText(privateText).waitFor();
    const clip = {
      name: "ทางเข้าห้อง.webm",
      mimeType: "video/webm",
      buffer: await videoFixture(staff),
    };
    await mediaInput(phone).setInputFiles(clip);
    await phone.locator(".chat-composer button[type=submit]").click();
    await phone.getByRole("button", { name: new RegExp(clip.name) }).waitFor();
    await staff.reload();
    const teaser = staff
      .locator(".talk-preview[aria-current=true] small")
      .first();
    await teaser.getByText("วิดีโอ", { exact: true }).waitFor();
    assert(!(await teaser.innerText()).includes(clip.name));
    await staff
      .locator(".chat-document")
      .filter({ hasText: clip.name })
      .click();
    await staff.waitForFunction(
      () => document.querySelector(".chat-viewer video")?.readyState >= 1,
    );
    await staff.keyboard.press("Escape");
    await staff.locator(".chat-viewer").waitFor({ state: "hidden" });
    for (const width of [320, 390, 768, 973, 1440]) {
      await staff.setViewportSize({ width, height: 835 });
      await shot(staff, "direct-" + width);
    }
    await button(staff, "ตอบกลับข้อความนี้").last().click();
    await staff.locator(".talk-reply").filter({ hasText: "วิดีโอ" }).waitFor();
    await staff.locator(".chat-composer textarea").fill("เห็นทางเข้าแล้วครับ");
    await send(staff);
    await staff.locator(".talk-quote").filter({ hasText: "วิดีโอ" }).waitFor();
    await phone.reload();
    const quote = phone
      .locator(".club-log blockquote")
      .filter({ hasText: /วิดีโอ|Video|视频/ });
    await quote.waitFor();
    assert(!(await quote.innerText()).includes(clip.name));
    console.log(
      "PASS · RM to member photos, stickers, mobile video to RM, closed direct files",
    );
    const subject = "ขอคำปรึกษาขนส่งสินค้า";
    const { id } = await rm.cmd("need.create", {
      person,
      subject,
      description: "ภายในทีมเท่านั้น",
      callback: false,
    });
    const { id: ticket } = await rm.cmd("need.refer", {
      id,
      owner: bd.id,
      via: "call",
      confirmed: true,
      text: "ขอให้ช่วยวางแผนขนส่งสินค้า",
    });
    const deal = async (actor) =>
      (await actor.get()).deals.find((t) => t.id === ticket);
    const introduction = "ขอแนะนำทีม BD ที่จะช่วยเรื่องขนส่งครับ";
    const info = {
      deal: ticket,
      version: (await deal(rm)).version,
      text: introduction,
      owner: bd.id,
    };
    await rm.cmd("conversation.open", info, 403);
    const receiver = await open(office("bd", "team"), 1180);
    const bell = receiver.locator("header.head .work-bell");
    await bell.click();
    const alert = receiver.locator(".work-alert").filter({ hasText: subject });
    await alert.getByText(/รอคุณรับดีล/).waitFor();
    await shot(receiver, "bd-alerts");
    await alert.click();
    await receiver.waitForURL((url) => url.searchParams.get("id") === ticket);
    await bd.cmd("deal.accept", {
      id: ticket,
      version: (await deal(bd)).version,
    });
    await staff.goto(office("rm", "deals&id=" + ticket));
    await button(staff, "เปิดห้องร่วมกับสมาชิกและ BD").click();
    const dialog = staff.getByRole("dialog");
    await dialog.getByRole("textbox").fill(introduction);
    await button(dialog, "เปิดห้องและส่งข้อความ").click();
    await staff.getByRole("log").getByText(introduction).waitFor();
    await mediaInput(staff).setInputFiles(picture);
    await send(staff);
    await checkImage(staff, ".talk-stream .chat-image img");
    await shot(staff, "rm-joint-room");
    const chat = async (actor) =>
      (await actor.get()).dealChats?.find((r) => r.dealId === ticket);
    const group = await chat(bd);
    assert.equal(group.posts.length, 2);
    assert.equal(group.unread, 2);
    assert(!JSON.stringify(await bd.get()).includes(privateText));
    assert.equal((await chat(rm)).unread, 0);
    const room = group.id;
    const file = group.posts.at(-1).file.id;
    for (const actor of [root, manager, west, other, peer]) {
      assert(!(await chat(actor)));
      await actor.cmd("conversation.send", { room, text: "wrong actor" }, 403);
      assert.equal((await download(actor, file)).status(), 403);
    }
    await rm.cmd(
      "conversation.open",
      { ...info, version: (await deal(rm)).version },
      409,
    );
    await rm.cmd(
      "conversation.send",
      { room, quote: await latest(), text: "private quote" },
      403,
    );
    await receiver.reload();
    await bell.click();
    await receiver
      .locator(".work-alert")
      .filter({ hasText: "ห้องร่วมกับสมาชิก" })
      .filter({ hasText: subject })
      .click();
    await receiver.getByRole("log").getByText(introduction).waitFor();
    await receiver
      .locator(".chat-composer textarea")
      .fill("ขอทราบปลายทางที่จะขนส่งครับ");
    await send(receiver);
    await receiver
      .getByRole("log")
      .getByText("ขอทราบปลายทางที่จะขนส่งครับ")
      .waitFor();
    await phone.goto(memberAddress + "?as=c1-e1");
    await phone
      .locator('[data-room-kind="deal"]')
      .filter({ hasText: subject })
      .click();
    await phone.getByRole("log").getByText(introduction).waitFor();
    assert(!(await phone.getByRole("log").innerText()).includes(privateText));
    assert(!(await phone.getByRole("log").innerText()).includes(picture.name));
    await checkImage(phone, ".club-preview img");
    await phone
      .locator(".chat-composer textarea")
      .fill("ปลายทางอยู่ที่กรุงเทพฯ ครับ");
    await phone.locator(".chat-composer button[type=submit]").click();
    await phone.getByRole("log").getByText("ปลายทางอยู่ที่กรุงเทพฯ ครับ").waitFor();
    const shared = await chat(bd);
    assert.equal(shared.posts.at(-1).text, "ปลายทางอยู่ที่กรุงเทพฯ ครับ");
    assert.equal((await download(member, file)).status(), 200);
    await shot(phone, "member-joint-room");
    // Even reassigning the original RM must not revive a prior conversation.
    for (const next of [west, rm]) {
      await root.cmd("member.assign", {
        ids: [person],
        owner: next.ctx.grant,
        reason: "ทดสอบการเปลี่ยนผู้ดูแล",
      });
      for (const actor of [bd, rm, west, member]) {
        assert(!(await chat(actor)));
        assert(!(await actor.get()).chat?.threads.some((r) => r.id === room));
        assert.equal((await download(actor, file)).status(), 403);
      }
    }
    await rm.cmd("conversation.open", {
      ...info,
      text: "นัดใหม่หลังเปลี่ยนผู้ดูแล",
      version: (await deal(rm)).version,
    });
    const replacement = await chat(bd);
    assert.notEqual(replacement.id, room);
    assert.equal(replacement.posts.length, 1);
    await bd.cmd("conversation.send", {
      room: replacement.id,
      file: await upload(bd, "chat"),
    });
    const protectedFile = (await chat(rm)).posts.at(-1).file.id;
    assert.equal((await download(member, protectedFile)).status(), 200);
    await member.cmd("member.consent", { id, consent: false });
    for (const actor of [member, bd, rm]) {
      assert(!(await chat(actor)));
      assert(!(await actor.get()).chat?.threads.some((r) => r.id === room));
      await actor.cmd(
        "conversation.read",
        { room, last: shared.posts.at(-1).id },
        403,
      );
      await actor.cmd(
        "conversation.send",
        { room, text: "consent revoked" },
        403,
      );
      assert.equal((await download(actor, file)).status(), 403);
      assert.equal((await download(actor, protectedFile)).status(), 403);
      await actor.cmd(
        "conversation.send",
        { room: replacement.id, text: "revoked" },
        403,
      );
    }
    await staff.reload();
    await staff.locator("header .work-bell").waitFor();
    assert.equal(await staff.locator(".chat-composer").count(), 0);
    assert((await direct()).posts.some((p) => p.text === privateText));
    await button(await profile(), "ลบรูป").click();
    await button(staff, "บันทึกโปรไฟล์").click();
    await modal.waitFor({ state: "hidden" });
    assert.equal((await rm.get()).context.avatar, undefined);
    assert.equal((await download(root, pic, "staff-avatars")).status(), 403);
    assert.deepEqual(errors, []);
    console.log(
      "PASS · assignment bell → permissioned member/RM/BD room, no private history, revoke files and clear profile",
    );
  } catch (error) {
    if (shots)
      for (const [i, p] of browser
        .contexts()
        .flatMap((c) => c.pages())
        .entries())
        await p
          .screenshot({ path: join(shots, "failure-" + i + ".png") })
          .catch(() => {});
    throw error;
  } finally {
    await browser.close();
  }
}, true);
