// Use the same production bundles, disposable SQLite server and browser as
// check-built-connected. Never connect to an existing member database.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";

const subject = "ประสานงานโรงงาน";
const detail = "รายละเอียดส่วนตัวของรุ่น A";
const create = "/api/v1/support/requests";
const send = (p) =>
  p.locator('form:has(#support-subject) button[type="submit"]').click();
async function compose(p, title = subject) {
  await p.getByRole("button", { name: /ส่งคำขอใหม่/ }).click();
  await p.locator("#support-subject").fill(title);
  await p.locator("#support-description").fill(detail);
}
async function capture(page, name) {
  if (!process.env.SHOT_DIR) return;
  await mkdir(process.env.SHOT_DIR, { recursive: true });
  await page.screenshot({ path: join(process.env.SHOT_DIR, name + ".png") });
}
export async function checkService({
  browser,
  portal,
  office,
  target,
  db,
  signIn,
}) {
  const failures = [];
  const issues = [];
  async function check(label, fn) {
    try {
      await fn();
      console.log("PASS", label);
    } catch (e) {
      failures.push(label);
      console.error("FAIL", label, e.stack);
    } finally {
      for (const ctx of browser.contexts()) await ctx.close();
    }
  }
  async function page(width, contact, staff = false) {
    const context = await browser.newContext({
      viewport: { width, height: 860 },
      locale: "th-TH",
      serviceWorkers: "block",
    });
    const p = await context.newPage();
    context.setDefaultTimeout(9500);
    await p.context().addInitScript(() => {
      if (location.hostname !== "127.0.0.1") return;
      localStorage.setItem("cuw.lang", "th");
      localStorage.setItem("c2t.languageConfirmed", "th");
    });
    await p
      .context()
      .route("**/*", (route) =>
        new URL(route.request().url()).hostname === "127.0.0.1"
          ? route.continue()
          : route.abort(),
      );
    p.context().on("weberror", (error) => issues.push(error.error().message));
    await signIn(p, target, contact, staff);
    return p;
  }
  const cohort = async (number) =>
    (await db.cohort.create({ data: { label: "Cohort " + number, number } }))
      .id;
  const a = await cohort(11),
    b = await cohort(12);
  const at = target + "/api/v1/admin/cohorts/" + a;
  const screen = (view, extra = "") =>
    office + "/admin/?view=" + view + "&cohort=" + a + extra;
  async function staff(name, roles, team = "main") {
    return db.administrator.create({
      data: {
        contact: name + "@c2t.test",
        grants: {
          create: roles.map((role) => ({
            cohortId: a,
            role,
            reason: "test",
            state: "active",
            ...(["H", "R"].includes(role) && { team }),
          })),
        },
      },
      include: { grants: true },
    });
  }
  const rm = await staff("owner", ["R"]);
  const next = await staff("successor", ["R"]);
  const head = await staff("head", ["H"]);
  const bd = await staff("lead-bd", ["L", "B"]);
  const contact = "multi@c2t.test";
  const learner = await db.member.create({
    data: {
      contact,
      displayName: "Multi Member",
      registeredName: "Multi Member",
    },
  });
  async function enroll(cohortId, number, memberId, status = "approved") {
    return db.enrollment.create({
      data: {
        memberId,
        studentNumber: number,
        status,
        cohortId,
        completedAt: new Date(),
        createdAt: new Date(Date.now() - (cohortId === a ? 0 : 86400000)),
        ...(cohortId === a && { rmGrantId: rm.grants[0].id }),
      },
    });
  }
  const first = await enroll(a, 1, learner.id);
  const second = await enroll(b, 1, learner.id);
  const selected = async (p) =>
    (await (await p.request.get(target + "/api/v1/session")).json()).profile
      .enrollmentId;
  await check("a draft belongs to the enrollment on the screen", async () => {
    const p = await page(390, contact);
    assert.equal(await selected(p), first.id);
    await p.goto(portal + "/support");
    await compose(p);
    const chat = await p.context().newPage();
    await chat.goto(portal + "/chats/rm-concierge");
    const composer = chat.locator(".chat-composer");
    await composer.locator("textarea").fill("Only for the first RM");
    const tab = await p.context().newPage();
    await tab.goto(portal + "/account");
    await tab
      .getByRole("combobox", { name: "รุ่นเรียน" })
      .selectOption({ label: "Cohort 12" });
    await tab.waitForURL("**/home");
    assert.equal(await selected(p), second.id);
    const [response] = await Promise.all([
      p.waitForResponse(
        (r) => r.url().endsWith(create) && r.request().method() === "POST",
      ),
      send(p),
    ]);
    const rows = await db.supportRequest.findMany({ where: { subject } });
    console.log(
      "two tabs",
      response.status(),
      "A writes",
      rows.filter((r) => r.enrollmentId === first.id).length,
      "B writes",
      rows.filter((r) => r.enrollmentId === second.id).length,
    );
    if (response.status() === 409)
      await p.locator("#support-description").waitFor();
    assert.equal(response.status(), 409);
    assert.equal(rows.length, 0);
    assert.equal((await response.json()).code, "ENROLLMENT_CHANGED");
    assert.equal(await p.locator("#support-description").inputValue(), detail);
    await p
      .getByText(/เปลี่ยนรุ่น|เปลี่ยนไป|สลับรุ่น/)
      .first()
      .waitFor();
    await p
      .locator("form:has(#support-subject) [role=alert]")
      .filter({ hasText: "Cohort 11" })
      .waitFor();
    await capture(p, "stale");
    const [staleChat] = await Promise.all([
      chat.waitForResponse(
        (r) => r.url().endsWith("/messages") && r.request().method() === "POST",
      ),
      composer.locator('button[type="submit"]').click(),
    ]);
    assert.equal(staleChat.status(), 409);
    assert.equal(
      await db.careMessage.count({ where: { text: "Only for the first RM" } }),
      0,
    );
    await chat
      .getByText("Only for the first RM", { exact: true })
      .first()
      .waitFor();
    await tab.goto(portal + "/account");
    await tab
      .getByRole("combobox", { name: "รุ่นเรียน" })
      .selectOption({ label: "Cohort 11" });
    await tab.waitForURL("**/home");
    assert.equal(await selected(p), first.id);
    await send(p);
    await p.locator("[role=status] strong").waitFor();
    const stored = await db.supportRequest.findMany({ where: { subject } });
    assert.deepEqual(
      stored.map((t) => t.enrollmentId),
      [first.id],
    );
    const desk = await page(1280, head.contact, true);
    const requests = (await (await desk.request.get(at)).json()).requests;
    assert.deepEqual(
      requests.map((r) => r.reference),
      [stored[0].reference],
    );
    await p.context().close();
  });
  await check("lost response after database commit and retry", async () => {
    const p = await page(390, contact);
    const title = "ตรวจเลขคำขอ";
    await p.goto(portal + "/support");
    await compose(p, title);
    let postCount = 0;
    await p.route("**" + create, async (route) => {
      if (route.request().method() !== "POST" || ++postCount > 1)
        return route.continue();
      const committed = await route.fetch();
      assert.equal(committed.status(), 201);
      assert.equal(
        await db.supportRequest.count({ where: { subject: title } }),
        1,
      );
      return route.abort("connectionfailed");
    });
    const failed = p.waitForEvent(
      "requestfailed",
      (r) => r.method() === "POST" && r.url().endsWith(create),
    );
    await send(p);
    await failed;
    const original = await db.supportRequest.findFirstOrThrow({
      where: { subject: title },
    });
    p.on("dialog", (dialog) => dialog.accept());
    await p.reload();
    await p.locator("#support-history").waitFor();
    const receipt = p
      .locator("[role=status] strong")
      .filter({ hasText: original.reference });
    if (!(await receipt.isVisible())) {
      if (!(await p.locator("#support-subject").isVisible()))
        await compose(p, title);
      await send(p);
    }
    await p.locator("[role=status] strong").first().waitFor();
    await capture(p, "receipt");
    const records = await db.supportRequest.findMany({
      where: { subject: title },
    });
    console.log(
      "post-commit loss",
      postCount,
      "POSTs",
      records.length,
      "tickets",
    );
    assert.equal(records.length, 1);
    assert.equal(records[0].id, original.id);
    assert.equal(await receipt.textContent(), original.reference);
    await p.context().close();
  });
  await check(
    "five outstanding commitments survive revocation and transfer",
    async () => {
      for (let i = 0; i < 5; i++)
        await db.careMessage.create({
          data: {
            author: "staff",
            authorName: "Owner",
            authorGrantId: rm.grants[0].id,
            enrollmentId: first.id,
            text: "sensitive-chat-" + i,
            commitment: {
              create: {
                promisedBy: rm.grants[0].id,
                subject: "sensitive-note-" + i,
                dueAt: new Date(Date.now() + (i - 2) * 3600000 + 600000),
              },
            },
          },
        });
      await db.staffGrant.update({
        where: { id: rm.grants[0].id },
        data: { state: "revoked" },
      });
      const p = await page(1280, head.contact, true);
      const rooms = async (tab) =>
        (await (await tab.request.get(at + "/care/rooms")).json()).find(
          (r) => r.id === first.id,
        );
      await p.goto(screen("conversations", "&queue=follow"));
      await p.getByLabel("คิวแชต").first().waitFor();
      const row = await rooms(p);
      console.log(
        "handoff",
        await db.careCommitment.count({ where: { completedAt: null } }),
        "open, lead sees",
        row.followUpDueDates?.length ?? row.followUps?.length ?? 0,
      );
      await capture(p, "follow");
      assert.equal(row.owner, null);
      assert.equal(row.followUps, undefined);
      assert.doesNotMatch(JSON.stringify(row), /sensitive-/);
      assert.equal(row.followUpDueDates?.length, 5);
      assert.equal(
        (
          await p.request.get(at + "/care/rooms/" + first.id + "/messages")
        ).status(),
        403,
      );
      await p.getByText("Multi Member", { exact: true }).first().waitFor();
      await p.getByLabel("คิวแชต").first().click();
      await p.getByRole("option", { name: /นัดที่ไม่มีผู้ดูแล.*5/ }).click();
      await p
        .getByText(/เกินกำหนด 2/)
        .first()
        .waitFor();
      await p
        .getByRole("button", { name: /Multi Member/ })
        .first()
        .click();
      await capture(p, "unassigned");
      assert.doesNotMatch(await p.locator("body").innerText(), /sensitive-/);
      assert.equal(
        (
          await p.request.patch(at + "/members/" + first.id + "/rm", {
            data: { grantId: next.grants[0].id },
          })
        ).ok(),
        true,
      );
      const recipient = await page(390, next.contact, true);
      assert.equal((await rooms(recipient)).followUps.length, 5);
      await recipient.goto(
        screen("conversations", "&queue=follow&room=" + first.id),
      );
      await recipient
        .getByText("sensitive-note-4", { exact: false })
        .first()
        .waitFor();
      await capture(recipient, "assigned");
      assert.equal((await rooms(p)).owner, next.contact);
      await p.context().close();
      await recipient.context().close();
    },
  );
  await check("deal metrics and filtered lists agree", async () => {
    const held = await enroll(
      a,
      2,
      (await db.member.create({ data: { displayName: "Paused" } })).id,
      "suspended",
    );
    for (let i = 0; i < 13; i++)
      await db.businessDeal.create({
        data: {
          officeManaged: false,
          enrollmentId: i === 10 ? held.id : first.id,
          stage: i === 11 ? "lost" : i === 12 ? "won" : "new",
          topic: "Test deal " + i,
          ...(i >= 9 && {
            ownerId: bd.id,
            nextAt: new Date(Date.now() - 3600000),
          }),
        },
      });
    const p = await page(1280, bd.contact, true);
    for (const [filter, label, n] of [
      ["new", "ดีลที่รอติดต่อ", 10],
      ["paused", "ดีลพักติดตาม", 1],
      ["closed", "ดีลปิดแล้ว", 2],
      ["due", "ดีลถึงนัดติดตาม", 1],
    ]) {
      await p.goto(screen("summary"));
      const link = p.getByRole("link", { name: new RegExp(label) }).first();
      await link.waitFor();
      const count = Number(await link.locator("b").innerText());
      console.log("deal", filter, "dashboard", count, "expected", n);
      if (filter === "new") await capture(p, "board");
      assert.equal(count, n);
      await link.click();
      await p.waitForURL("**&filter=" + filter);
      const rows = p
        .getByRole("table", { name: "รายการดีล" })
        .locator("tbody tr");
      await rows.first().waitFor();
      assert.equal(await rows.count(), n);
      if (filter === "new") await capture(p, "deals");
    }
    await p.context().close();
  });
  assert.deepEqual(issues, []);
  assert.deepEqual(failures, []);
}
