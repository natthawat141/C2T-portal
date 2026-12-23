// Run the real portal, Nest and migrations on loopback with a disposable database.
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { join } = require("node:path");
const { mkdtempSync, rmSync, mkdirSync } = require("node:fs");
const { tmpdir } = require("node:os");
const { chromium } = require("playwright");
const dir = mkdtempSync(join(tmpdir(), "c2t-connected-"));
const out = process.env.SHOT_DIR;
if (out) mkdirSync(out, { recursive: true });
Object.assign(process.env, {
  NODE_ENV: "development",
  DATABASE_URL: "file:" + join(dir, "test.db"),
  C2T_OTP_DELIVERY: "local",
});

async function capture(page, tag) {
  await page.evaluate(() => document.fonts.ready);
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
    tag + " overflow",
  );
  if (out) await page.screenshot({ path: join(out, tag + ".png") });
}
const button = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
async function check() {
  let app, server, browser;
  const errors = [],
    pages = [];
  try {
    const { migrateTestDatabase } =
      await import("../apps/api/dist/test/migrate.js");
    migrateTestDatabase();
    const { createApp } = await import("../apps/api/dist/src/application.js");
    const { Database } =
      await import("../apps/api/dist/src/database/database.module.js");
    const { sessionHash } =
      await import("../apps/api/dist/src/access/session.guard.js");
    app = await createApp();
    await app.listen(0, "127.0.0.1");
    const db = app.get(Database);
    const cohortId = "sim",
      expiresAt = new Date(Date.now() + 3600000);
    const sample = Array.from({ length: 100 }, (_, i) => i);
    await db.cohort.create({
      data: {
        id: cohortId,
        label: "Simulation",
        number: 1,
        lastStudentNumber: 100,
      },
    });
    await db.member.createMany({
      data: sample.map((i) => ({
        id: "m" + i,
        contact: "sim" + i + "@c2t.test",
        displayName: "Member " + (i + 1),
      })),
    });
    await db.enrollment.createMany({
      data: sample.map((i) => ({
        id: "p" + i,
        memberId: "m" + i,
        cohortId,
        status: "approved",
        completedAt: new Date(),
        studentNumber: i + 1,
      })),
    });
    await db.loginSession.createMany({
      data: sample.map((i) => ({
        enrollmentId: "p" + i,
        expiresAt,
        tokenHash: sessionHash("p" + i),
      })),
    });
    await db.programmeSession.create({
      data: {
        id: "past",
        cohortId,
        title: "Executive Roundtable",
        description: "QA",
        venue: "Bangkok",
        startsAt: new Date(Date.now() - 7200000),
        endsAt: new Date(Date.now() - 3600000),
        publishedAt: new Date(Date.now() - 86400000),
      },
    });
    for (const [id, roles] of [
      ["lead", ["L", "D"]],
      ["programme", ["P"]],
      ["judge", ["E"]],
      ["second", ["L"]],
      ["rm", ["R"]],
    ]) {
      await db.administrator.create({
        data: {
          id,
          contact: id + "@c2t.test",
          grants: {
            create: roles.map((role) => ({
              role,
              team: role === "R" ? "main" : null,
              taskId: role === "E" ? "past" : null,
              cohortId,
              state: "active",
              reason: "Simulation",
            })),
          },
          sessions: { create: { tokenHash: sessionHash(id), expiresAt } },
        },
      });
    }
    const { startWorkspace } = await import("../scripts/workspace.mjs");
    server = await startWorkspace({
      mode: "sqlite",
      api: await app.getUrl(),
      testDir: dir,
    });
    const base = server.memberUrl;
    browser = await chromium.launch({
      executablePath: process.env.CHROME_PATH,
    });
    const enrollments = new WeakMap();
    const headersFor = (page) => ({
      Origin: new URL(base).origin,
      ...(enrollments.has(page) && {
        "X-C2T-Enrollment": enrollments.get(page),
      }),
    });
    const pageFor = async (id, staff = true) => {
      const page = await browser.newPage({
        viewport: { width: staff ? 1360 : 390, height: 870 },
        reducedMotion: "reduce",
      });
      pages.push(page);
      if (!staff) enrollments.set(page, id);
      page.setDefaultTimeout(12000);
      page.on("pageerror", (e) => errors.push(e.message));
      await page.context().addCookies([
        {
          name: staff ? "c2t-admin-session" : "cuw-session",
          value: id,
          url: base,
        },
      ]);
      await page.addInitScript(() => {
        localStorage.setItem("cuw.lang", "th");
        localStorage.setItem("c2t.languageConfirmed", "th");
      });
      return page;
    };
    const lead = await pageFor("lead"),
      judge = await pageFor("judge"),
      student = await pageFor("p0", false);
    const readGroup = async () =>
      (await student.request.get(base + "api/v1/community/group")).json();
    // First use the standalone staff origin. The remaining journey uses legacy links.
    await lead.goto(server.adminUrl + "?view=members&cohort=sim");
    const registry = lead.getByRole("table", { name: "ทะเบียนสมาชิก" });
    await registry.waitFor();
    await lead.evaluate(() => document.fonts.ready);
    for (const width of [320, 390, 768, 900, 973, 995, 996, 1360]) {
      await lead.setViewportSize({ width, height: 870 });
      await lead.evaluate(
        () =>
          new Promise((resolve) =>
            requestAnimationFrame(() => requestAnimationFrame(resolve)),
          ),
      );
      const result = await registry.evaluate((table) => {
        const row = table.querySelector("tbody tr");
        const rect = (element) => element.getBoundingClientRect();
        const select = rect(row.querySelector('[role="combobox"]'));
        const actions = rect(row.querySelector(".reg-actions button"));
        const check = rect(row.querySelector("input[type=checkbox]"));
        const person = rect(row.querySelector(".reg-person button"));
        const tools = document.querySelector(".reg-tools");
        const controls = [...tools.querySelectorAll("input, button")].map(rect);
        const overlap = (a, b) =>
          Math.min(a.right, b.right) > Math.max(a.left, b.left) + 1 &&
          Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1;
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          stacked: rect(row).height > 90,
          collides:
            overlap(select, actions) ||
            check.right + 3 > person.left ||
            controls.some((a, i) =>
              controls.slice(i + 1).some((b) => overlap(a, b)),
            ),
        };
      });
      assert.equal(result.overflow, false, "Registry overflow at " + width);
      assert.equal(
        result.collides,
        false,
        "Registry controls overlap at " + width,
      );
      if (width >= 768)
        assert.equal(
          result.stacked,
          false,
          "Unexpected stacked row at " + width,
        );
      if ([390, 973].includes(width)) await capture(lead, "registry-" + width);
    }
    await registry.getByRole("combobox").first().click();
    await lead.getByRole("option", { name: "rm@c2t.test" }).waitFor();
    await lead.keyboard.press("Escape");
    await lead.getByRole("checkbox", { name: /เลือกทั้งหมด 100 คน/ }).check();
    await button(lead, "ตรวจและมอบหมาย");
    await lead
      .getByRole("dialog", { name: "ตรวจการมอบหมายผู้ดูแล" })
      .getByText(/เลือก 100 คน/)
      .waitFor();
    await lead.keyboard.press("Escape");
    await button(lead, "ล้างที่เลือก");
    await lead.goto(base + "admin?view=groups&cohort=sim");
    await button(lead, "สร้างกลุ่ม");
    const form = lead.getByRole("dialog", { name: "สร้างกลุ่ม" });
    await form.getByRole("combobox", { name: "จำนวนกลุ่ม" }).click();
    await form.page().locator('[role=option]:visible[value="10"]').click();
    await form.getByLabel("ชื่อที่ใช้ก่อนหมายเลขกลุ่ม").fill("Group");
    await button(form, "สร้างกลุ่ม");
    await lead.getByText("สร้างแล้ว 10 กลุ่ม").waitFor();
    await button(lead, "จัดกลุ่มอัตโนมัติ");
    await button(lead, "ยืนยันจัดกลุ่ม");
    await lead.getByText("จัดกลุ่มแล้ว 100 คน").waitFor();
    assert.equal(await readGroup(), null);
    await button(lead, "ตรวจและประกาศกลุ่ม");
    await button(lead, "ยืนยันประกาศกลุ่ม");
    await lead
      .getByRole("button", { name: "หยุดแสดงกลุ่ม", exact: true })
      .waitFor();
    const groups = await db.publishedGroup.findMany({ where: { cohortId } });
    assert.equal(groups.length, 10);
    for (const group of groups)
      assert.equal(JSON.parse(group.enrollmentIds).length, 10);
    await capture(lead, "hundred-groups");
    const marks = base + "admin?view=marks&cohort=sim&session=past";
    await judge.goto(marks);
    const scores = judge.locator('input[name^="team-"]');
    await scores.first().waitFor();
    assert.equal(await scores.count(), 10);
    for (let i = 0; i < 10; i++) await scores.nth(i).fill(String(96 - i));
    await judge.locator("textarea[name=reason]").fill("คะแนนจากกิจกรรมกลุ่ม");
    await capture(judge, "judge-team");
    await button(judge, "ส่งคะแนนให้ Director ตรวจ");
    await judge.getByText("ส่งให้ Director ตรวจแล้ว", { exact: true }).waitFor();
    assert.equal((await readGroup()).rankingStatus, "pending");
    await lead.goto(base + "admin?view=summary&cohort=sim");
    await lead
      .getByRole("link", { name: /รอตรวจคะแนนทีม.*Executive Roundtable/ })
      .click();
    assert.equal(new URL(lead.url()).searchParams.get("mode"), "team");
    await lead.locator("textarea[name=reason]").fill("ตรวจสอบครบทั้งสิบกลุ่ม");
    await capture(lead, "director-team");
    await button(lead, "อนุมัติและประกาศอันดับ");
    await lead.getByText("ประกาศอันดับให้ผู้เรียนแล้ว", { exact: true }).waitFor();
    const published = await readGroup();
    assert.equal(published.leaderboard.length, 10);
    assert.equal(published.leaderboard[0].score, 96);
    await student.goto(base + "group");
    await student.locator(".team-board").waitFor();
    await capture(student, "member-rank");
    await student.locator("#group-chat-message").fill("ขอบคุณสำหรับกิจกรรมวันนี้ครับ");
    await button(student, "ส่ง");
    await student.getByText("ขอบคุณสำหรับกิจกรรมวันนี้ครับ").waitFor();
    await student.locator("#group-chat-message").scrollIntoViewIfNeeded();
    await capture(student, "member-group-chat");
    const api = (await app.getUrl()) + "/api/v1/community/group";
    const results = await Promise.all(
      sample.map(async (i) => {
        const res = await fetch(api, {
          headers: { cookie: "cuw-session=p" + i },
        });
        assert.equal(res.status, 200);
        const data = await res.json();
        assert.equal(data.leaderboard.length, 10);
        assert.ok(
          groups.some(
            (g) =>
              g.groupId === data.id &&
              JSON.parse(g.enrollmentIds).includes("p" + i),
          ),
        );
        return data.id;
      }),
    );
    assert.equal(new Set(results).size, 10);
    const adminApi = base + "api/v1/admin/cohorts/sim/";
    const route = adminApi + "team-results/past";
    const post = async (page, url, data, status) => {
      const res = await page.request.post(url, {
        data,
        headers: headersFor(page),
      });
      assert.equal(res.status(), status, url + " " + (await res.text()));
    };
    const second = await pageFor("second");
    const attendance = adminApi + "classroom/attendance";
    const collisions = await Promise.all(
      [lead, second].map(async (page, i) =>
        (
          await page.request.post(attendance, {
            data: {
              sessionId: "past",
              rows: [
                {
                  enrollmentId: "p0",
                  status: i ? "present" : "late",
                  version: 0,
                },
              ],
            },
            headers: headersFor(page),
          })
        ).status(),
      ),
    );
    assert.deepEqual(collisions.sort(), [201, 409]);
    const initial = await db.classAttendance.findFirstOrThrow({
      where: { enrollmentId: "p0" },
    });
    const correction = {
      sessionId: "past",
      rows: [
        { enrollmentId: "p0", version: initial.version, status: "excused" },
      ],
    };
    await post(second, attendance, correction, 409);
    await post(
      second,
      attendance,
      { ...correction, reason: "ตรวจเอกสารการลาแล้ว" },
      201,
    );
    const rm = await db.staffGrant.findFirstOrThrow({
      where: { administratorId: "rm" },
    });
    const bulk = {
      grantId: rm.id,
      members: sample.map((i) => ({
        id: "p" + i,
        previousGrantId: null,
        openCases: 0,
      })),
    };
    await post(lead, adminApi + "members/rm/bulk", bulk, 201);
    await post(second, adminApi + "members/rm/bulk", bulk, 409);
    assert.equal(
      await db.enrollment.count({ where: { rmGrantId: rm.id } }),
      100,
    );
    await db.programmeSession.create({
      data: {
        id: "next",
        cohortId,
        title: "Next session",
        description: "QA",
        venue: "Bangkok",
        startsAt: new Date(Date.now() + 7200000),
        endsAt: new Date(Date.now() + 10800000),
        publishedAt: new Date(Date.now() - 3000),
      },
    });
    for (const sessionId of ["past", "next"])
      await post(
        lead,
        adminApi + "marks",
        {
          enrollmentId: "p2",
          sessionId,
          points: 80,
          version: 0,
          publish: false,
        },
        201,
      );
    await post(
      lead,
      adminApi + "calls",
      {
        sessionId: "next",
        enrollmentId: "p2",
        version: 0,
        outcome: "retry",
        nextAt: new Date(Date.now() + 6000).toISOString(),
      },
      201,
    );
    await lead.goto(base + "admin?view=summary&cohort=sim");
    const drafts = lead.getByRole("link", { name: /รอประกาศคะแนน/ });
    await drafts.first().waitFor();
    assert.equal(await drafts.count(), 2);
    const due = lead.getByRole("link", { name: /ถึงเวลาโทรซ้ำ.*Next session/ });
    assert.equal(await due.count(), 0);
    await due.waitFor({ timeout: 16000 });
    await capture(lead, "due-and-drafts");
    await due.click();
    assert.equal(new URL(lead.url()).searchParams.get("filter"), "due");
    await lead.getByText("Member 3", { exact: true }).first().waitFor();
    await lead.reload();
    await lead.getByText("Member 3", { exact: true }).first().waitFor();
    const change = async (page, action, extra = {}, status = 201) => {
      const current = await (await page.request.get(route)).json();
      await post(
        page,
        route,
        {
          action,
          reason: "ตรวจแก้ตามบันทึก",
          version: current.version,
          rosterVersion: current.rosterVersion,
          ...extra,
        },
        status,
      );
    };
    await change(judge, "reopen", {}, 403);
    await change(lead, "reopen");
    assert.equal((await readGroup()).leaderboard[0].score, 96);
    const updated = published.leaderboard.map(({ groupId, score }, i) => ({
      groupId,
      score: i === 0 ? 99 : score,
    }));
    await change(judge, "submit", { results: updated });
    await change(lead, "publish", { version: 1 }, 409);
    assert.equal((await readGroup()).leaderboard[0].score, 96);
    await change(lead, "publish");
    assert.equal((await readGroup()).leaderboard[0].score, 99);
    await db.enrollment.create({
      data: {
        id: "late",
        cohort: { connect: { id: cohortId } },
        member: { create: { displayName: "Late Member" } },
        status: "approved",
        completedAt: new Date(),
        studentNumber: 101,
      },
    });
    const present = await readGroup();
    await post(
      lead,
      adminApi + "marks",
      {
        sessionId: "past",
        enrollmentId: "late",
        points: 88,
        publish: true,
        version: 0,
      },
      403,
    );
    await post(
      lead,
      adminApi + "classroom/placements",
      { rows: [{ groupId: present.id, enrollmentId: "late", version: 0 }] },
      201,
    );
    assert.deepEqual(await readGroup(), present);
    const roster = await db.cohort.findUniqueOrThrow({
      where: { id: cohortId },
    });
    await post(
      lead,
      adminApi + "classroom/publication",
      { published: true, rosterVersion: roster.rosterVersion },
      201,
    );
    const saved = await db.publishedGroupMembership.count({
      where: { cohortId },
    });
    assert.equal(saved, 101);
    await require("./check-qr.cjs")({
      db,
      server,
      pageFor,
      headersFor,
      button,
      capture,
      post,
      lead,
    });
    assert.equal((await readGroup()).leaderboard[0].score, 99);
    for (const [src, dest] of [
      ["test.db", "snapshot.db"],
      ["snapshot.db", "restore.db"],
    ])
      execFileSync("python3", [
        "apps/api/scripts/sqlite-snapshot.py",
        join(dir, src),
        join(dir, dest),
      ]);
    execFileSync("python3", [
      "-c",
      "import sqlite3,sys; db=sqlite3.connect(sys.argv[1]); assert db.execute('select count(*) from PublishedGroupMembership').fetchone()[0]==101; assert db.execute('select count(*) from TeamResult where releasedAt is not null').fetchone()[0]==1",
      join(dir, "restore.db"),
    ]);
    assert.deepEqual(errors, []);
    console.log(
      "Verified competing attendance writes, bulk assignment, timed retry, two draft sessions, 100 simulated learners in 10 groups, two-person scoring, member ranking, group message, 100 concurrent group reads, score correction, late 101st placement and SQLite restoration.",
    );
  } catch (error) {
    for (const page of pages)
      console.error(
        page.url(),
        (
          await page
            .locator("body")
            .innerText()
            .catch(() => "")
        ).slice(0, 450),
      );
    throw error;
  } finally {
    await browser?.close();
    await server?.close();
    await app?.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
check().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
