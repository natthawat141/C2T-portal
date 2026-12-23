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
  async function verifyInbox(desk, reference, screenshot) {
    await desk.goto(screen("tickets"));
    const queue = desk.getByRole("group", { name: "รายการคำขอ", exact: true });
    const ticket = queue.getByRole("button", { name: new RegExp(reference) });
    await ticket.first().waitFor();
    assert.equal(await ticket.count(), 1);
    await ticket.click();
    await desk
      .getByRole("region", { name: "รายละเอียด " + reference, exact: true })
      .waitFor();
    assert.doesNotMatch(
      await desk.locator("body").innerText(),
      /รายละเอียดส่วนตัวของรุ่น A/,
    );
    await capture(desk, screenshot);
  }
  async function staff(name, roles, team = "main") {
    return db.administrator.create({
      data: {
        displayName: name,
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
    await verifyInbox(desk, stored[0].reference, "cohort-inbox");
    await p.context().close();
  });
  await check("a cohort change is not a survey version conflict", async () => {
    const meeting = await db.programmeSession.create({
      data: {
        cohortId: a,
        title: "Check",
        description: "QA",
        venue: "Bangkok",
        startsAt: new Date(Date.now() - 7200000),
        endsAt: new Date(Date.now() - 3600000),
        publishedAt: new Date(Date.now() - 9200000),
        round: {
          create: {
            eligibleIds: JSON.stringify([first.id]),
            closesAt: new Date(Date.now() + 86400000),
          },
        },
      },
    });
    const p = await page(390, contact);
    await p.goto(portal + "/programme/reflection?session=" + meeting.id);
    await p.getByText("เขียนความคิดเห็นเพิ่มเติม").click();
    const field = p.locator("#reflection-learning");
    const draft = "ความคิดเห็นของรุ่น 11";
    await field.fill(draft);
    const submit = p.getByRole("button", { name: "ส่งแบบประเมิน", exact: true });
    const profile = await p.context().newPage();
    await profile.goto(portal + "/account/edit");
    const name = profile.locator("#profile-displayName");
    await name.fill("Edited Member");
    await profile.locator("#contact-phone").fill("0810000001");
    const tab = await p.context().newPage();
    const choose = async (label) => {
      await tab.goto(portal + "/account");
      await tab
        .getByRole("combobox", { name: "รุ่นเรียน" })
        .selectOption({ label });
      await tab.waitForURL("**/home");
    };
    await choose("Cohort 12");
    async function rejectStale(web, suffix, action) {
      const [rejected] = await Promise.all([
        web.waitForResponse(
          (r) => r.url().endsWith(suffix) && r.request().method() === "PUT",
        ),
        action.click(),
      ]);
      assert.equal(rejected.status(), 409);
      assert.equal((await rejected.json()).code, "ENROLLMENT_CHANGED");
    }
    await rejectStale(
      profile,
      "/community/profile",
      profile.locator("button[type=submit]").first(),
    );
    assert.equal(await name.inputValue(), "Edited Member");
    assert.equal(
      (await db.member.findUniqueOrThrow({ where: { id: learner.id } }))
        .displayName,
      "Multi Member",
    );
    await rejectStale(p, "/reflection", submit);
    assert.equal(
      await db.reflectionReply.count({ where: { sessionId: meeting.id } }),
      0,
    );
    assert.equal(await field.inputValue(), draft);
    await capture(p, "stale-survey");
    assert.ok(await field.isEditable(), "must be able to resume this draft");
    await choose("Cohort 11");
    await submit.click();
    await p.getByText("ส่งแบบประเมินแล้ว").waitFor();
    assert.deepEqual(
      (
        await db.reflectionReply.findMany({ where: { sessionId: meeting.id } })
      ).map((x) => x.enrollmentId),
      [first.id],
    );
  });
  await check(
    "changing cohorts in the same tab keeps drafts isolated and recoverable",
    async () => {
      const p = await page(390, contact);
      p.on("dialog", (d) => d.accept());
      const field = p.locator(".chat-composer textarea");
      async function switchTo(label) {
        await p.goto(portal + "/account");
        await p
          .getByRole("combobox", { name: "รุ่นเรียน" })
          .selectOption({ label });
        await p.waitForURL("**/home");
        await p.goto(portal + "/chats/rm-concierge");
        await field.waitFor();
      }
      await p.goto(portal + "/chats/rm-concierge");
      await field.fill("Draft for 11");
      await switchTo("Cohort 12");
      assert.equal(await field.inputValue(), "");
      await field.fill("Draft for 12");
      await switchTo("Cohort 11");
      assert.equal(await field.inputValue(), "Draft for 11");
      await switchTo("Cohort 12");
      assert.equal(await field.inputValue(), "Draft for 12");
      assert.equal(
        await db.careMessage.count({
          where: { text: { startsWith: "Draft for " } },
        }),
        0,
      );
    },
  );
  await check("lost response after database commit and retry", async () => {
    const p = await page(390, contact);
    const title = "ตรวจเลขคำขอ";
    await p.goto(portal + "/support");
    await compose(p, title);
    let postCount = 0;
    let sent;
    let hold = false;
    const wait = Promise.withResolvers();
    await p.route("**" + create, async (route) => {
      if (hold && route.request().method() === "GET") await wait.promise;
      if (route.request().method() !== "POST" || ++postCount > 1)
        return route.continue();
      sent = route.request().postDataJSON();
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
    hold = true;
    await p.reload();
    try {
      await p.getByText(/กำลังตรวจสอบผลการส่ง/).waitFor();
      await capture(p, "checking");
    } finally {
      wait.resolve();
    }

    await p.locator("#support-history").waitFor();
    const receipt = p
      .locator("[role=status] strong")
      .filter({ hasText: original.reference });
    await receipt.waitFor();
    assert.equal(postCount, 1);
    assert.equal(sent.clientRequestId, original.clientRequestId);
    const replay = await p.request.post(target + create, {
      data: sent,
      headers: { "X-C2T-Enrollment": first.id },
    });
    assert.equal(replay.status(), 201);
    assert.equal((await replay.json()).reference, original.reference);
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
    const desk = await page(1280, head.contact, true);
    const list = (await (await desk.request.get(at)).json()).requests;
    assert.equal(
      list.filter((r) => r.reference === original.reference).length,
      1,
    );
    await verifyInbox(desk, original.reference, "recovered-inbox");
    const msgPath = create + "/" + original.id + "/messages";
    await p
      .getByRole("button", { name: new RegExp(original.reference) })
      .click();
    const text = "ขอเพิ่มรายละเอียดในรายการเดิม";
    await p.getByRole("textbox", { name: "ข้อความติดตามเรื่อง" }).fill(text);
    await p.route("**" + msgPath, async (route) => {
      assert.equal((await route.fetch()).status(), 201);
      return route.abort("connectionfailed");
    });
    await Promise.all([
      p.waitForEvent("requestfailed", (r) => r.url().endsWith(msgPath)),
      p.getByRole("button", { name: "ส่งข้อความเพิ่มเติม" }).click(),
    ]);
    await p.reload();
    await p
      .getByRole("button", { name: new RegExp(original.reference) })
      .click();
    await p.getByText(text, { exact: true }).first().waitFor();
    assert.equal(
      await p.getByRole("textbox", { name: "ข้อความติดตามเรื่อง" }).inputValue(),
      "",
    );
    assert.equal(
      await db.supportMessage.count({
        where: { requestId: original.id, text },
      }),
      1,
    );
    assert.equal(
      await p.evaluate(
        () =>
          Object.keys(sessionStorage).filter((k) =>
            k.startsWith("c2t.support.pending."),
          ).length,
      ),
      0,
    );
    await p.context().close();
  });
  await check(
    "lost request before commit restores draft, checks server, reuses id",
    async () => {
      const p = await page(390, contact);
      const title = "คำขอที่ส่งไม่ถึงทีม";
      await p.goto(portal + "/support");
      await compose(p, title);
      const ids = [];
      let recheck = false;
      let retry = false;
      await p.route("**" + create, (route) => {
        if (route.request().method() === "POST") {
          ids.push(route.request().postDataJSON().clientRequestId);
          if (ids.length === 1) return route.abort("connectionfailed");
        } else if (retry) recheck = true;
        return route.continue();
      });
      await send(p);
      await p.locator("form:has(#support-subject) [role=alert]").waitFor();
      p.on("dialog", (d) => d.accept());
      await p.reload();
      await p.locator("#support-subject").waitFor();
      assert.equal(await p.locator("#support-subject").inputValue(), title);
      assert.equal(
        await p.locator("#support-description").inputValue(),
        detail,
      );
      assert.equal(ids.length, 1);
      retry = true;
      await send(p);
      await p.locator("[role=status] strong").waitFor();
      assert.ok(recheck);
      assert.ok(ids[0]);
      assert.deepEqual(ids, [ids[0], ids[0]]);
      assert.equal(
        await db.supportRequest.count({ where: { subject: title } }),
        1,
      );
      await p.context().close();
    },
  );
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
      await p.locator("time[datetime]").first().waitFor();
      await capture(p, "unassigned");
      assert.doesNotMatch(await p.locator("body").innerText(), /sensitive-/);
      assert.equal(await p.locator("time[datetime]").count(), 5);
      await p.getByLabel("ผู้ดูแลหลักคนใหม่").first().click();
      await p.getByRole("option", { name: next.contact }).click();
      const [transfer] = await Promise.all([
        p.waitForResponse(
          (r) =>
            new URL(r.url()).pathname ===
              new URL(at).pathname + "/members/" + first.id + "/rm" &&
            r.request().method() === "PATCH",
        ),
        p.getByRole("button", { name: "มอบหมายและแจ้งสมาชิก" }).click(),
      ]);
      assert.equal(transfer.status(), 200);
      await p.getByText("ไม่มีห้องในคิวนี้").waitFor();
      assert.equal(
        await db.careCommitment.count({ where: { completedAt: null } }),
        5,
      );
      const memberPage = await page(390, contact);
      await memberPage.goto(portal + "/chats/rm-concierge");
      await memberPage
        .getByText("successor เป็นผู้ดูแลของคุณแล้ว", { exact: true })
        .filter({ visible: true })
        .first()
        .waitFor();
      assert.doesNotMatch(
        await memberPage.locator("body").innerText(),
        /sensitive-note/,
      );
      await capture(memberPage, "member-handoff");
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
      assert.equal((await rooms(p)).owner, next.displayName);
      assert.equal(
        await recipient
          .getByRole("button", { name: "บันทึกผล", exact: true })
          .count(),
        5,
      );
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
      if (filter === "new") {
        const section = p.locator("section").filter({
          has: p.getByRole("heading", { name: "งานของคุณ", exact: true }),
        });
        const sizes = await section
          .locator("a.wb-line:not(.wb-follow a) b")
          .allTextContents();
        const uniqueCount = sizes.reduce((sum, n) => sum + Number(n), 0) - 1;
        await section
          .getByText(new RegExp("คิว · " + uniqueCount + " รายการ"))
          .waitFor();
        await section.getByText(/ดีลรอติดต่อ 1 รายการถึงนัดแล้ว/).waitFor();
        await capture(p, "board");
      }
      assert.equal(count, n);
      await link.click();
      await p.waitForURL("**&filter=" + filter);
      const rows = p
        .getByRole("table", { name: "รายการดีล" })
        .locator("tbody tr");
      await rows.first().waitFor();
      assert.equal(await rows.count(), n);
      const topics = await rows.locator(".bd-topic").allTextContents();
      if (filter === "paused") {
        assert.match(topics[0], /พักการติดตาม/);
        assert.doesNotMatch(await rows.innerText(), /Test deal|multi@c2t/);
      } else {
        const expected =
          filter === "new"
            ? Array.from({ length: 10 }, (_, i) => i)
            : filter === "closed"
              ? [11, 12]
              : [9];
        assert.deepEqual(
          topics.sort(),
          expected.map((i) => "Test deal " + i).sort(),
        );
      }
      if (filter === "new") await capture(p, "deals");
      await p.locator(".bd-toolbar label").filter({ hasText: "บอร์ด" }).click();
      await p.locator(".bd-card").first().waitFor();
      assert.equal(await p.locator(".bd-card").count(), n);
      assert.deepEqual(
        (await p.locator(".bd-card strong").allTextContents()).sort(),
        topics.sort(),
      );
      if (filter === "closed") await capture(p, "closed");
      if (filter === "paused") {
        await p.setViewportSize({ width: 390, height: 844 });
        await capture(p, "paused");
        assert.ok(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        );
        await p.setViewportSize({ width: 1280, height: 860 });
      }
    }
    await p.context().close();
  });
  assert.deepEqual(issues, []);
  assert.deepEqual(failures, []);
}
