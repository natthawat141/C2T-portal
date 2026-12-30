import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { join } from "node:path";
import { chromium } from "playwright";
import { address, sandbox } from "./sandbox.mjs";

const button = (scope, name) =>
  scope.getByRole("button", { name, exact: true });
const reason = (dialog) =>
  dialog.locator('[data-tour-field="reason"] textarea:visible');
const owner = (dialog) =>
  dialog.locator('[data-tour-field="owner"] input:visible');
const alerts = (page) => page.getByRole("dialog", { name: "แจ้งเตือนของฉัน" });
const url = (id, view = "work") =>
  address + "?as=" + id + "&cohort=c1&view=" + view;
async function shot(page, file) {
  await page.evaluate(() => document.fonts.ready);
  if (process.env.SHOT_DIR)
    await page.screenshot({
      path: process.env.SHOT_DIR + "/" + file + ".png",
      animations: "disabled",
    });
  for (const el of await page
    .locator(
      "html,.head:visible,.work-focus:visible,.member-onboarding:visible,[role=dialog]:visible",
    )
    .all())
    assert(
      await el.evaluate((e) => e.clientWidth + 1 >= e.scrollWidth),
      file + " overflows " + (await el.getAttribute("class")),
    );
}
await sandbox(async (role, dir) => {
  const [root, h, rm, rm2, bd, other] = await Promise.all([
    role("root"),
    role("manager"),
    role("rm", "c1", "R"),
    role("rm2", "c1", "R"),
    role("bd"),
    role("rm", "c2"),
  ]);
  // Move the unassigned slot to a learner the review sign-in exposes.
  const id = "c1-e5";
  const fixture = new DatabaseSync(join(dir, ".local/office-review.db"));
  try {
    fixture
      .prepare("UPDATE Enrollment SET rmGrantId=? WHERE id=?")
      .run(rm.ctx.grant, "c1-e20");
    fixture
      .prepare("UPDATE Enrollment SET rmGrantId=NULL, team=? WHERE id=?")
      .run(h.ctx.team, id);
  } finally {
    fixture.close();
  }
  const member = await role(id);
  const person = async (a) => (await a.get()).people.find((p) => p.id === id);
  const initial = await person(root);
  assert(initial.activated && !initial.owner);
  const note = "ขอ RM ที่สะดวกคุยหลังเลิกงาน กลับมาบอกก่อนเริ่มเรียน";
  const post = { ids: [id], owner: h.ctx.grant, reason: note };
  const primary = { ...post, owner: rm.ctx.grant };
  for (const actor of [h, rm, bd, member])
    await actor.cmd("member.dispatch", post, 403);
  for (const target of [rm, bd, other])
    await root.cmd(
      "member.dispatch",
      { ...post, owner: target.ctx.grant },
      404,
    );
  const before = await root.get();
  const browser = await chromium.launch({
    channel: process.env.C2T_CHROME || "chrome",
  });
  const errors = [];
  try {
    const make = async (who, width, view = "work") => {
      const p = await browser.newPage({
        locale: "th-TH",
        reducedMotion: "reduce",
        viewport: { width, height: 900 },
      });
      p.setDefaultTimeout(16000);
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto(url(who, view));
      await p.locator(".work-bell").waitFor();
      return p;
    };
    const manager = await make("manager", 390, "members");
    await manager.locator(".work-bell").click();
    const incoming = manager
      .locator(".work-alert")
      .filter({ hasText: "ส่งให้คุณจัด RM" });
    assert.equal(await incoming.count(), 0);
    const sender = await make("root", 1440);
    const focus = sender.locator(".work-focus");
    await button(focus, "ส่งให้หัวหน้า RM").waitFor();
    await shot(sender, "root-start");
    await button(focus, "ส่งให้หัวหน้า RM").click();
    const route = sender.getByRole("dialog", { name: "ส่งให้หัวหน้า RM" });
    await owner(route).click();
    const selected = sender.getByRole("option", { name: h.ctx.name });
    await selected.waitFor();
    await shot(sender, "root-picker");
    await selected.click();
    await reason(route).fill(note);
    await button(route, "ตรวจรายการ").click();
    await route.getByText(new RegExp(initial.name)).first().waitFor();
    await button(route, "ยืนยันส่งให้หัวหน้า").click();
    await route.waitFor({ state: "hidden" });
    await manager.bringToFront();
    await incoming.waitFor();
    assert((await incoming.innerText()).includes(initial.name));
    await shot(manager, "manager-alert");
    await incoming.click();
    await manager
      .locator(".member-onboarding")
      .getByText(note, { exact: false })
      .waitFor();
    await shot(manager, "manager-member");
    assert.equal((await person(h)).rmHandoff.manager, h.ctx.grant);
    assert.equal((await person(root)).owner, "");
    assert(!JSON.stringify(await member.get()).includes(note));
    assert(!JSON.stringify(await bd.get()).includes(note));
    assert(!(await person(rm)));
    await root.cmd("member.dispatch", post, 409);
    await root.cmd("member.assign", primary, 409, before.version);
    await h.cmd("member.assign", { ...primary, owner: rm2.ctx.grant }, 403);
    await sender.reload();
    await sender.locator(".work-home").waitFor();
    assert.equal(await button(focus, "ส่งให้หัวหน้า RM").count(), 0);
    await sender.goto(url("root", "members&filter=dispatched"));
    await sender.getByText(initial.name, { exact: true }).first().waitFor();
    console.log(
      "PASS · Root to manager scoped dispatch, live bell on Members, handoff monitor, privacy, stale writes and cross-team blocks",
    );
    const moveRM = (team) => {
      const db = new DatabaseSync(join(dir, ".local/office-review.db"));
      try {
        assert.equal(
          db
            .prepare("UPDATE StaffGrant SET team=? WHERE id=?")
            .run(team, rm.ctx.grant).changes,
          1,
        );
      } finally {
        db.close();
      }
    };
    moveRM("empty-team-fixture");
    try {
      assert((await person(root)).rmHandoff.unstaffed);
      await manager.goto(url("manager"));
      await button(manager.locator(".work-focus"), "แชตกับผู้ส่ง").waitFor();
      await shot(manager, "manager-no-rm");
      await sender.reload();
      await sender.locator(".work-bell").click();
      await alerts(sender).getByText("หัวหน้าทีมยังไม่มี RM ที่รับงานได้").waitFor();
      await button(manager.locator(".work-focus"), "แชตกับผู้ส่ง").click();
      await manager.waitForURL((u) => u.searchParams.get("view") === "team");
      assert.equal(
        new URL(manager.url()).searchParams.get("owner"),
        (await person(h)).rmHandoff.sender,
      );
      console.log(
        "PASS · Manager without RM can reach the actual sender, supervisor is alerted",
      );
    } finally {
      moveRM(h.ctx.team);
    }
    await manager.goto(url("manager"));
    await manager.setViewportSize({ width: 320, height: 880 });
    const pick = manager.locator(".work-focus");
    await pick.getByText(note, { exact: false }).waitFor();
    await shot(manager, "manager-focus");
    await button(pick, "มอบหมาย RM").click();
    const assignment = manager.getByRole("dialog", { name: "มอบหมายผู้ดูแลหลัก" });
    await owner(assignment).click();
    await manager.getByRole("option", { name: rm.ctx.name }).click();
    await reason(assignment).fill("เริ่มแนะนำตัวและตรวจความพร้อม");
    await button(assignment, "ตรวจรายการ").click();
    await button(assignment, "ยืนยันและแจ้งสมาชิก").click();
    await assignment.waitFor({ state: "hidden" });
    await manager.locator(".work-bell").click();
    await alerts(manager).waitFor();
    assert.equal(await incoming.count(), 0);
    const assigned = await person(rm);
    assert.equal(assigned.owner, rm.ctx.grant);
    assert.equal(assigned.introduction.by, h.ctx.name);
    assert(!assigned.rmHandoff && !assigned.introduction.sentAt);
    await root.cmd("member.dispatch", post, 409);
    const agent = await make("rm", 973);
    await agent
      .locator(".rm-introduction")
      .getByText(new RegExp(initial.name))
      .waitFor();
    await agent.locator(".work-bell").click();
    const hello = agent
      .locator(".work-alert")
      .filter({ hasText: "แนะนำตัวกับสมาชิก" })
      .filter({ hasText: initial.name });
    await hello.waitFor();
    await shot(agent, "rm-intro-bell");
    await hello.click();
    await agent.waitForURL((u) => u.searchParams.get("id") === "rm." + id);
    const composer = agent.locator(".chat-composer textarea");
    await composer.waitFor();
    await agent.locator(".work-bell").click();
    await hello.waitFor();
    await agent.keyboard.press("Escape");
    await alerts(agent).waitFor({ state: "hidden" });
    await button(agent, "ใช้ข้อความแนะนำตัว").click();
    assert((await composer.inputValue()).includes(rm.ctx.name));
    assert(!(await person(root)).introduction.sentAt);
    const greeting = "สวัสดีครับ ผมเป็น RM ของคุณในรุ่นนี้ มีอะไรให้ช่วยแจ้งที่นี่ได้เลยครับ";
    await composer.fill(greeting);
    await agent.locator(".chat-submit").click();
    await agent.locator(".talk-stream").getByText(greeting).waitFor();
    assert((await person(root)).introduction.sentAt);
    assert(!JSON.stringify(await member.get()).includes(note));
    assert(
      (await member.get()).chat.threads
        .find((t) => t.id === "rm." + id)
        .posts.some((m) => m.text === greeting),
    );
    await agent.locator(".work-bell").click();
    await alerts(agent).waitFor();
    assert.equal(await hello.count(), 0);
    const returning = (await root.get()).people.find(
      (p) => p.owner === rm.ctx.grant && p.id === "c1-e1",
    );
    assert(returning?.contact);
    const root2 = await role("root", "c2");
    const enrollment = await root2.cmd("member.add", {
      people: [
        {
          name: returning.name,
          contact: returning.contact,
          language: returning.language,
        },
      ],
    });
    await root2.cmd("member.review", { id: enrollment.id, status: "approved" });
    const enrolled = (await root2.get()).people.find(
      (p) => p.id === enrollment.id,
    );
    assert.equal(enrolled.memberId, returning.memberId);
    assert.equal(enrolled.owner, other.ctx.grant);
    assert.equal(enrolled.introduction?.owner, other.ctx.grant);
    console.log(
      "PASS · Single approval preserves RM continuity in the new cohort and sets an introductory task",
    );
    assert.deepEqual(errors, []);
    console.log(
      "PASS · Named manager receives and assigns, RM first text clears greeting on active learner, member sees no manager note",
    );
  } finally {
    await browser.close();
  }
}, true);
