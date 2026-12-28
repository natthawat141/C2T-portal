// Local API integration only. All writes go to an isolated, freshly migrated database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm as removeDirectory } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

test("blank C2T workspace to first two-way RM chat", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "c2t-first-"));
  let app;
  t.after(async () => {
    await app?.close();
    await removeDirectory(dir, { recursive: true, force: true });
  });
  Object.assign(process.env, {
    NODE_ENV: "development",
    C2T_OTP_DELIVERY: "local",
    DATABASE_URL: "file:" + join(dir, "portal-clean.db"),
  });
  const { migrateTestDatabase } =
    await import("../apps/api/dist/test/migrate.js");
  const { createApp } = await import("../apps/api/dist/src/application.js");
  const { Database } =
    await import("../apps/api/dist/src/database/database.module.js");
  const { installLocalSetup } = await import("../scripts/local-setup.mjs");
  process.env.C2T_POSTGRES_URL = "must-not-be-used";
  assert.throws(() => installLocalSetup({}, {}), /dedicated local workspace/);
  migrateTestDatabase();
  assert.equal(process.env.C2T_POSTGRES_URL, "");
  let origin, db;
  async function start(withSetup = true) {
    app = await createApp();
    db = app.get(Database);
    if (withSetup) installLocalSetup(app, db);
    await app.listen(0, "127.0.0.1");
    origin = await app.getUrl();
  }
  function actor() {
    let cookie = "",
      enrollment;
    async function call(path, method = "GET", body, expected = 200) {
      const response = await fetch(origin + "/api/v1" + path, {
        method,
        redirect: "error",
        headers: {
          origin,
          cookie,
          "Content-Type": "application/json",
          ...(enrollment && { "X-C2T-Enrollment": enrollment }),
        },
        body: JSON.stringify(body),
      });
      assert.equal(
        response.status,
        expected,
        method +
          " " +
          path +
          " returned " +
          response.status +
          " (expected " +
          expected +
          ")",
      );
      if (!response.ok || expected === 204) return;
      const data = await response.json();
      if (path.endsWith("/otp/verify")) {
        cookie = response.headers.getSetCookie().at(-1)?.split(";")[0];
        assert.ok(cookie);
      }
      if (data?.profile?.enrollmentId) enrollment = data.profile.enrollmentId;
      return data;
    }
    async function login(contact, staff = true) {
      const path = (staff ? "/admin" : "") + "/auth/otp/";
      const { localCode } = await call(path + "request", "POST", { contact });
      return call(path + "verify", "POST", { contact, code: localCode });
    }
    return { call, login };
  }
  const director = actor(),
    lead = actor(),
    tech = actor(),
    rm = actor(),
    member = actor();
  const setup = "/admin/local-setup";
  const contact = "director@c2t.test",
    support = "lead@c2t.test",
    system = "super@c2t.test";
  const team = { number: 1, label: "Founding Edition", support, tech: system };
  await start(false);
  await director.call(setup, "GET", undefined, 404);
  await director.call(setup, "POST", { contact }, 404);
  await app.close();
  await start();
  const noOrigin = await fetch(origin + "/api/v1" + setup, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ contact }),
  });
  assert.equal(noOrigin.status, 403);
  assert.equal((await director.call(setup)).step, "account");
  assert.equal(await db.administrator.count(), 0);
  assert.equal(await db.cohort.count(), 0);
  assert.equal(await db.member.count(), 0);
  await director.call(setup, "POST", { contact: "invalid@example.com" }, 422);
  await director.call(setup, "POST", { contact, role: "S" }, 422);
  assert.equal(
    (await director.call(setup, "POST", { contact })).step,
    "cohort",
  );
  assert.equal(await db.staffGrant.count(), 0);
  await director.call(setup, "POST", team, 401);
  await app.close();
  await start();
  assert.equal((await director.call(setup)).step, "cohort");
  assert.deepEqual((await director.login(contact)).grants, []);
  await director.call(setup, "POST", { ...team, tech: support }, 422);
  assert.equal(await db.cohort.count(), 0);
  assert.equal((await director.call(setup, "POST", team)).step, "ready");
  await director.call(setup, "POST", team, 409);
  assert.equal(await db.administrator.count(), 3);
  const [cohort] = await director.call("/admin/cohorts");
  assert.equal(cohort.label, team.label);
  assert.equal((await lead.login(support)).grants[0].role, "L");
  assert.equal((await tech.login(system)).grants[0].role, "S");
  console.log(
    "1 · Created director, confirmed local OTP, created cohort 1 with separate Support Lead and Tech Admin",
  );
  const scope = "/admin/cohorts/" + cohort.id;
  const learner = "mali@c2t.test",
    name = "มะลิ ทดสอบ";
  const entry = await lead.call(
    scope + "/members",
    "POST",
    { contact: learner, name },
    201,
  );
  assert.equal(entry.status, "pending");
  assert.equal((await member.login(learner, false)).status, "pending");
  await member.call("/chat/threads", "GET", undefined, 403);
  const person = scope + "/members/" + entry.id;
  await lead.call(person, "PATCH", { status: "approved" });
  const approved = await member.call("/auth/access-status");
  assert.ok(approved.profile);
  console.log(
    "2 · Enrolled and approved one learner. Pending accounts cannot open chat",
  );
  const access = "/admin/access";
  const advisor = "rm@c2t.test";
  await tech.call(access + "/accounts", "POST", { contact: advisor }, 201);
  const { id } = await lead.call(
    access + "/requests",
    "POST",
    {
      contact: advisor,
      cohortId: cohort.id,
      role: "R",
      team: "main",
      reason: "ดูแลผู้เรียนรุ่นแรก",
      endsAt: new Date(Date.now() + 86400000).toISOString(),
    },
    201,
  );
  const request = access + "/requests/" + id;
  await lead.call(request + "/review", "POST", { approve: true }, 403);
  await director.call(request + "/review", "POST", { approve: true }, 201);
  await lead.call(
    person + "/rm",
    "PATCH",
    { grantId: id, previousGrantId: null },
    403,
  );
  await tech.call(request + "/apply", "POST", {}, 201);
  assert.equal((await rm.login(advisor)).grants[0].role, "R");
  await lead.call(person + "/rm", "PATCH", {
    grantId: id,
    previousGrantId: null,
  });
  console.log(
    "3 · Created RM, requested, independently approved, activated and assigned. Self-approval and premature assignment denied",
  );
  await member.call("/onboarding/complete", "POST", {
    step: "review",
    displayName: name,
    gender: "unspecified",
    genderSelfText: "",
    location: "Bangkok",
    preferredLanguage: "th",
    career: "other",
    organization: "",
    position: "",
    industry: "",
    interestsTopics: "",
    networkingGoals: "",
    profileBio: "",
    visibility: "hidden",
    birthDate: "1980-01-01",
    updatedAt: new Date().toISOString(),
  });
  const path = "/chat/threads/rm-concierge/messages";
  const rooms = scope + "/care/rooms";
  const thread = rooms + "/" + entry.id + "/messages";
  const text = "สวัสดีค่ะ ขอทราบวิธีเปิดบัตรผู้เรียนค่ะ";
  const reply = "สวัสดีครับ เปิดหน้าหลักแล้วเลือกบัตรผู้เรียนได้เลยครับ";
  const sent = await member.call(
    path,
    "POST",
    { text, language: "th", clientMessageId: randomUUID() },
    201,
  );
  await tech.call(thread, "GET", undefined, 403);
  const inbox = await rm.call(rooms);
  assert.ok(inbox.some((row) => row.mine && row.preview === text));
  const latest = (await rm.call(thread)).items.at(-1);
  assert.equal(latest.id, sent.id);
  assert.equal(latest.text, text);
  console.log("4 · สมาชิก", latest.text);
  const returned = await rm.call(
    thread,
    "POST",
    { text: reply, expectedLatest: latest.id, clientMessageId: randomUUID() },
    201,
  );
  const received = (await member.call(path)).items.at(-1);
  assert.equal(received.sender, "team");
  assert.equal(received.id, returned.id);
  assert.equal(received.text, reply);
  console.log("5 · RM", received.text);
  await app.close();
  await start();
  assert.equal((await director.call(setup)).step, "ready");
  await director.call(setup, "POST", { contact }, 409);
  assert.equal((await member.call(path)).items.at(-1).text, reply);
  assert.equal((await rm.call(thread)).items.at(-1).id, returned.id);
  assert.equal(await db.supportRequest.count(), 0);
  assert.equal(await db.member.count(), 1);
  assert.equal(await db.cohort.count(), 1);
  assert.equal(await db.administrator.count(), 4);
  console.log(
    "6 · Both actors read the same reply after restart. One cohort, one member, four staff, no ticket",
  );
});
