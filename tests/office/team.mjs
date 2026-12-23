import { strict as assert } from "node:assert";
import { randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

await sandbox(async (role) => {
  const [root, root2, lead, manager, rm, rm2, student, other, bd] =
    await Promise.all([
      ...["root", "root2", "lead", "manager", "rm", "rm2", "c1-e1"].map((id) =>
        role(id),
      ),
      role("lead", "c2"),
      role("bd"),
    ]);
  const linked = {
    to: rm.ctx.grant,
    caseId: "c1-t0",
    text: "เตรียมแผนผังจุดรับส่ง",
  };
  const request = randomUUID();
  const message = await lead.cmd(
    "internal.send",
    linked,
    201,
    undefined,
    request,
  );
  const repeat = await lead.cmd(
    "internal.send",
    linked,
    201,
    undefined,
    request,
  );
  assert.equal(repeat.id, message.id);
  assert.equal(repeat.duplicate, true);
  const inbound = (await rm.get()).team;
  assert.equal(inbound.messages.length, 1);
  assert.equal(inbound.unread, 1);
  await rm2.cmd("internal.read", { ids: [message.id] }, 403);
  await rm.cmd("internal.read", { ids: [message.id] });
  assert((await lead.get()).team.messages[0].read);
  for (const actor of [other, student, root, bd, rm2]) {
    assert(!JSON.stringify(await actor.get()).includes(linked.text));
  }
  for (const blocked of [
    student,
    ...(await Promise.all(
      ["partner", "exec", "director", "judge", "tech"].map((id) => role(id)),
    )),
  ]) {
    assert.equal((await blocked.get()).team, undefined);
    await blocked.cmd("internal.send", linked, 403);
  }
  await other.cmd("internal.send", linked, 403);
  await lead.cmd("internal.send", { ...linked, to: student.ctx.grant }, 403);
  await lead.cmd("internal.send", { ...linked, to: rm2.ctx.grant }, 403);
  await manager.cmd("internal.send", { to: rm2.ctx.grant, text: "ผิดทีม" }, 403);
  await manager.cmd("internal.create", { to: bd.ctx.grant, text: "ผิดทีม" }, 403);
  await rm.cmd(
    "internal.create",
    { to: rm2.ctx.grant, text: "ไม่มีสิทธิ์มอบ" },
    403,
  );
  await root.cmd("internal.send", {
    to: rm.ctx.grant,
    text: "ข้อความส่วนตัวจากบัญชีแรก",
  });
  assert.equal((await root2.get()).team.messages.length, 0);
  const job = await lead.cmd("internal.create", linked);
  await lead.cmd("internal.create", linked, 409);
  const move = { id: job.id, state: "pending", next: "doing" };
  await root.cmd("internal.move", move, 403);
  await lead.cmd("internal.move", move, 403);
  await rm.cmd(
    "internal.move",
    { ...move, next: "done", result: "ลองข้ามขั้น" },
    400,
  );
  await rm.cmd("internal.move", move);
  await rm.cmd("internal.move", move, 409);
  await lead.cmd("internal.move", {
    ...move,
    state: "doing",
    next: "cancelled",
    result: "ปรับแผนแล้ว",
  });
  assert.equal((await rm.get()).team.jobs[0].state, "cancelled");
  assert.equal(
    (await lead.get()).cases.find((c) => c.id === linked.caseId).owner,
    rm.ctx.grant,
  );
  console.log(
    "OK · scoped DMs, duplicate retries, root identities, assignment and transition permissions",
  );
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  let current;
  async function open(id, query, width = 1366, height = 800) {
    const page = await browser.newPage({ viewport: { width, height } });
    current = page;
    page.setDefaultTimeout(8500);
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(address + "?as=" + id + "&cohort=c1&view=" + query);
    await page.locator("main").waitFor();
    return page;
  }
  async function shot(page, name) {
    current = page;
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: ".local/qa/team/" + name + ".png",
      animations: "disabled",
    });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
  }
  const click = (page, name) =>
    page.getByRole("button", { name, exact: true }).click();
  const mainText = "ตรวจผังจุดรับส่งและสรุปทางเข้าก่อนวันเรียน";
  const posted = "ขอให้ตรวจทางเข้าจุดรับส่งในเคสนี้ครับ";
  const outcome = "ตรวจทางเข้าหลักและจุดรับส่งแล้ว";
  try {
    const send = await open("lead", "cases&id=c1-t0");
    await click(send, "เครื่องมือเคส");
    await send.getByRole("menuitem", { name: "คุยกับทีมเรื่องนี้" }).click();
    await send.locator(".team-contact").filter({ hasText: "พิมพ์ชนก" }).click();
    await send.getByLabel("พิมพ์ข้อความภายใน").fill(posted);
    await send.setViewportSize({ width: 320, height: 680 });
    await shot(send, "phone-case");
    await send.setViewportSize({ width: 1366, height: 800 });
    await click(send, "ส่ง");
    await send.locator(".team-log").getByText(posted).waitFor();
    const composer = send.getByLabel("พิมพ์ข้อความภายใน");
    await composer.fill("ร่างที่ยังไม่ได้ส่ง");
    await send.getByRole("combobox", { name: "แนบเคสที่ทั้งคู่เปิดได้" }).click();
    const option = send.getByRole("option", { name: /HD-10078/ });
    await option.waitFor();
    await shot(send, "case-picker");
    await option.click();
    await send.locator(".team-contact").filter({ hasText: "วิภาวี" }).click();
    assert.equal(await composer.inputValue(), "");
    await send.locator(".team-contact").filter({ hasText: "พิมพ์ชนก" }).click();
    assert.equal(await composer.inputValue(), "ร่างที่ยังไม่ได้ส่ง");
    await click(send, "มอบงาน");
    const dialog = send.getByRole("dialog");
    await dialog.getByLabel("งานที่ต้องทำ").fill(mainText);
    await click(dialog, "มอบงาน");
    await send.getByRole("log").getByText(mainText).waitFor();
    await shot(send, "desktop-chat");
    const mobile = await open("rm", "team", 375, 760);
    await mobile.locator(".team-contact").filter({ hasText: "อรพรรณ" }).click();
    await mobile.getByRole("log").getByText(posted).waitFor();
    await mobile.getByRole("button", { name: "รับงาน", exact: true }).waitFor();
    await shot(mobile, "receiver");
    await mobile.locator('main[aria-busy="false"]').waitFor();
    const response = "รับทราบครับ ผมจะตรวจให้ก่อนเริ่มงาน";
    await mobile.getByLabel("พิมพ์ข้อความภายใน").fill(response);
    await click(mobile, "ส่ง");
    await send.getByRole("log").getByText(response).waitFor({ timeout: 15000 });
    assert.equal(await composer.inputValue(), "ร่างที่ยังไม่ได้ส่ง");
    await shot(send, "reply");
    await shot(mobile, "phone-chat");
    await mobile.getByRole("tab", { name: /บอร์ดงาน/ }).click();
    await click(mobile, "รับงาน");
    await mobile
      .locator("section[aria-label=กำลังทำ]")
      .getByText(mainText)
      .waitFor();
    await mobile.setViewportSize({ width: 320, height: 675 });
    await shot(mobile, "phone-board");
    await click(mobile, "แจ้งผลงาน");
    const closing = mobile.getByRole("dialog");
    await closing.getByLabel("ผลที่ได้").fill(outcome);
    await click(closing, "บันทึกผลและปิดงาน");
    await mobile
      .locator("section[aria-label=ปิดแล้ว]")
      .getByText(outcome, { exact: false })
      .waitFor();
    await send.reload();
    await send.getByRole("tab", { name: /บอร์ดงาน/ }).click();
    await send.getByText(outcome, { exact: false }).waitFor();
    await shot(send, "desktop-board");
    await send.setViewportSize({ width: 973, height: 720 });
    await shot(send, "tablet-board");
    await send
      .locator(".team-job")
      .filter({ hasText: mainText })
      .getByRole("button", { name: /เปิดเคส/ })
      .click();
    await send.waitForURL(/view=cases.*id=c1-t0/);
    assert.deepEqual(errors, []);
    console.log(
      "OK · linked case → DM + assignment → mobile acceptance → recorded result after reload, case link",
    );
  } catch (e) {
    await current?.screenshot({ path: ".local/qa/team/issue.png" });
    throw e;
  } finally {
    await browser.close();
  }
  await manager.cmd("case.claimLead", {
    id: linked.caseId,
    reason: "ตรวจสอบสิทธิ์ระหว่างรับช่วง",
  });
  for (const actor of [rm, lead]) {
    const snapshot = (await actor.get()).team;
    assert(!JSON.stringify(snapshot).includes(linked.text));
    assert(!JSON.stringify(snapshot).includes(mainText));
    assert(!JSON.stringify(snapshot).includes(posted));
  }
  await lead.cmd("internal.send", linked, 403);
  await root.cmd("grant.revoke", { id: rm.ctx.grant, reason: "หมดเวรดูแล" });
  const people = (await lead.get()).team.peers;
  assert(!people.some((p) => p.id === rm.ctx.grant));
  await lead.cmd(
    "internal.send",
    { to: rm.ctx.grant, text: "ห้ามส่งหลังถอนสิทธิ์" },
    403,
  );
  console.log(
    "OK · both sides lose linked items after transfer; revoked staff removed from directory",
  );
}, true);
