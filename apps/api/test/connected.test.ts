import { migrateTestDatabase } from "./migrate.js";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { createApp } from "../src/application.js";
import { Database } from "../src/database/database.module.js";

const folder = mkdtempSync(join(tmpdir(), "c2t-nest-access-"));
process.env.DATABASE_URL = "file:" + join(folder, "test.db");
process.env.NODE_ENV = "development";
process.env.C2T_OTP_DELIVERY = "local";
let app: INestApplication;
let api: string;
let staff: string;
let db: Database;
import { roleCards, catalog } from "../src/admin/catalog.js";
import type { StaffRole } from "../src/generated/prisma/client.js";
let director: string;
let directorId: string;
let staffId: string;
const staffEmail = "office@c2t.test";
const root = "/admin/cohorts";
const otp = "/auth/otp/";
const card = "/community/membership-card";

const tabEnrollments = new Map<string, string>();
async function call(
  cookie: string,
  path: string,
  method = "GET",
  body?: unknown,
  status = 200,
) {
  const enrollment = tabEnrollments.get(cookie);
  const response = await fetch(api + path, {
    method,
    headers: {
      cookie,
      "content-type": "application/json",
      ...(enrollment && { "X-C2T-Enrollment": enrollment }),
    },
    body: JSON.stringify(body),
  });
  assert.equal(
    response.status,
    status,
    method + " " + path + " status " + response.status,
  );
  if (
    response.ok &&
    (path.endsWith("/select") || path === "/auth/access-status")
  ) {
    const selected = await response.clone().json();
    if (selected.profile)
      tabEnrollments.set(cookie, selected.profile.enrollmentId);
  }
  return response;
}
async function login(contact: string, prefix = "", status = 200) {
  const path = prefix + otp;
  const challenge = await (
    await call("", path + "request", "POST", { contact })
  ).json();
  const result = await call(
    "",
    path + "verify",
    "POST",
    { contact, code: challenge.localCode },
    status,
  );
  const cookie = result.headers.getSetCookie().at(-1) ?? "";
  if (status === 200 && cookie) {
    assert.ok(
      cookie.includes("HttpOnly") && cookie.includes("SameSite=Strict"),
    );
  }
  const body = await result.json();
  const session = cookie.split(";")[0]!;
  if (session && !prefix && body.profile)
    tabEnrollments.set(session, body.profile.enrollmentId);
  return { cookie: session, body };
}
async function grant(
  administratorId: string,
  role: StaffRole,
  cohortId: string | null,
  scope: {
    team?: string;
    queue?: string;
    taskId?: string;
    endsAt?: Date;
    startsAt?: Date;
  } = {},
) {
  return db.staffGrant.create({
    data: {
      administratorId,
      role,
      cohortId,
      state: "active",
      reason: "test",
      ...scope,
    },
  });
}
async function actor(name: string) {
  const contact = name + "@c2t.test";
  const user = await db.administrator.create({ data: { contact } });
  return { ...user, cookie: (await login(contact, "/admin")).cookie };
}
async function change(cohort: string, kind: string, entityId: string) {
  const path = root + "/" + cohort + "/reviews";
  const row = await (
    await call(
      staff,
      path,
      "POST",
      { kind, entityId, reason: "test review" },
      201,
    )
  ).json();
  const target = path + "/" + row.id;
  await call(staff, target, "PATCH", { decision: "approve" }, 403);
  await call(director, target, "PATCH", { decision: "approve" });
  if (kind !== "unpublish")
    await call(staff, target, "PATCH", { decision: "apply" });
  await call(director, target, "PATCH", { decision: "approve" }, 409);
}
async function createCohort(number: number) {
  const { id } = await (
    await call(staff, root, "POST", { number, label: "Cohort " + number }, 201)
  ).json();
  await grant(staffId, "P", id);
  await grant(staffId, "C", id, { team: "main", queue: "th" });
  await grant(directorId, "D", id);
  return id as string;
}
async function enroll(cohort: string, contact: string, status = "approved") {
  const { id } = await (
    await call(
      staff,
      root + "/" + cohort + "/members",
      "POST",
      { contact, status, name: "Test Member" },
      201,
    )
  ).json();
  return id as string;
}
function draft(displayName: string) {
  return {
    step: "review",
    displayName,
    gender: "unspecified",
    genderSelfText: "",
    location: "Bangkok",
    preferredLanguage: "th",
    career: "other",
    organization: "Company",
    position: "Founder",
    industry: "",
    interestsTopics: "",
    networkingGoals: "",
    profileBio: "Internal",
    visibility: "members_only",
    birthDate: "1980-01-01",
    updatedAt: new Date().toISOString(),
  };
}
before(async () => {
  migrateTestDatabase();
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  api = (await app.getUrl()) + "/api/v1";
  db = app.get(Database);
  staffId = (await db.administrator.create({ data: { contact: staffEmail } }))
    .id;
  const d = await actor("director");
  director = d.cookie;
  directorId = d.id;
  const base = await db.cohort.create({ data: { number: 999, label: "Base" } });
  await grant(staffId, "D", base.id);
  staff = (await login(staffEmail, "/admin")).cookie;
});
after(async () => {
  await app?.close();
  rmSync(folder, { recursive: true, force: true });
});

test("Local OTP delivery is opt-in and rejects cross-site mutations", async () => {
  delete process.env.C2T_OTP_DELIVERY;
  try {
    await call("", otp + "request", "POST", { contact: "test@c2t.test" }, 503);
  } finally {
    process.env.C2T_OTP_DELIVERY = "local";
  }
  const response = await fetch(api + root, {
    method: "POST",
    headers: { origin: "https://unrelated.test", cookie: staff },
  });
  assert.equal(response.status, 403);
  await call("", otp + "request", "POST", { contact: "test" }, 422);
  await call(
    "",
    otp + "request",
    "POST",
    { contact: "test@c2t.test", role: "admin" },
    422,
  );
});
test("One-time challenge enforces cooldown, expiry, attempt limit and replay prevention", async () => {
  const contact = "unknown@c2t.test";
  const ask = async (email: string) =>
    (await call("", otp + "request", "POST", { contact: email })).json();
  const verify = async (email: string, code: string) =>
    (await call("", otp + "verify", "POST", { contact: email, code })).json();
  const { localCode } = await ask(contact);
  const again = await call(
    "",
    otp + "request",
    "POST",
    { contact: contact.toUpperCase() },
    429,
  );
  assert.ok(again.headers.has("retry-after"));
  assert.equal((await verify(contact, localCode)).status, "not_invited");
  assert.equal((await verify(contact, localCode)).ok, false);
  const second = "0812345678";
  const next = await ask(second);
  const wrong = next.localCode === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i++)
    assert.equal((await verify(second, wrong)).ok, false);
  assert.equal((await verify(second, next.localCode)).ok, false);
  const third = "expired@c2t.test";
  const expired = await ask(third);
  await db.otpChallenge.update({
    where: { key: "member:" + third },
    data: { expiresAt: new Date(0) },
  });
  assert.equal((await verify(third, expired.localCode)).ok, false);
});
test("Admin approval enables the pending session and suspension revokes it", async () => {
  const email = "pending@c2t.test";
  const a = await createCohort(1);
  const b = await createCohort(2);
  const id = await enroll(a, email, "pending");
  await call(staff, root, "POST", { number: 1, label: "Duplicate" }, 409);
  await call(
    staff,
    root + "/" + a + "/members",
    "POST",
    { name: "Test Member", contact: email.toUpperCase() },
    409,
  );
  await call(
    staff,
    root + "/" + b + "/members",
    "POST",
    { name: "Wrong member", contact: email },
    409,
  );
  const { cookie, body } = await login(email);
  assert.equal(body.status, "pending");
  await call(cookie, root, "GET", undefined, 401);
  await call(staff, "/community/profile", "GET", undefined, 401);
  await call(cookie, card, "GET", undefined, 403);
  await login(email, "/admin", 403);
  await call(
    staff,
    root + "/" + b + "/members/" + id,
    "PATCH",
    { status: "approved" },
    404,
  );
  const url = root + "/" + a + "/members/" + id;
  await call(staff, url, "PATCH", { status: "approved" });
  assert.equal(
    (await (await call(cookie, "/auth/access-status")).json()).status,
    "approved",
  );
  await call(cookie, "/cohorts/" + b + "/select", "POST", {}, 404);
  await call(staff, url, "PATCH", { status: "suspended" }, 403);
  await change(a, "suspend", id);
  await call(staff, url, "PATCH", { status: "approved" }, 403);
  await call(cookie, "/session", "GET", undefined, 401);
  assert.equal((await login(email)).body.status, "suspended");
  assert.equal(await db.staffAction.count({ where: { entityId: id } }), 3);
});
test("Separate cohort cards, private fields and idempotent completion", async () => {
  const a = await createCohort(3);
  const b = await createCohort(4);
  const email = "person@c2t.test";
  const other = "peer@c2t.test";
  await enroll(a, email);
  await enroll(a, other);
  const owner = (await login(email)).cookie;
  const peer = (await login(other)).cookie;
  const form = draft("Alex");
  assert.equal(await (await call(owner, "/onboarding/draft")).json(), null);
  await call(owner, "/onboarding/draft", "PUT", form, 204);
  assert.deepEqual(await (await call(owner, "/onboarding/draft")).json(), form);
  const complete = "/onboarding/complete";
  await call(owner, complete, "POST", { ...form, studentId: "00-1001" }, 422);
  await call(owner, complete, "POST", form);
  await call(owner, complete, "POST", draft("Do not overwrite"));
  await call(owner, "/onboarding/draft", "PUT", form, 409);
  await call(peer, complete, "POST", draft("Another"));
  const own = await (await call(owner, card)).json();
  assert.equal(own.studentId, "03-0001");
  assert.equal(own.displayName, "Alex");
  assert.notEqual(own.studentId, own.cardNumber);
  assert.equal((await (await call(peer, card)).json()).studentId, "03-0002");
  const directory = "/community/members";
  const records = await (await call(peer, directory)).json();
  assert.equal(records.length, 1);
  // New profiles share work and location with members of the same cohort.
  assert.equal(records[0].location, form.location);
  assert.equal(records[0].profileBio, form.profileBio);
  assert.equal(records[0].organization, form.organization);
  const privateFields = [
    "contact",
    "contactDetails",
    "birthDate",
    "studentId",
    "registeredName",
    "socialLinks",
  ];
  for (const key of privateFields) assert.equal(key in records[0], false, key);

  const { step, updatedAt, ...profile } = form;
  assert.ok(step && updatedAt);
  await call(owner, "/community/profile", "PUT", {
    ...profile,
    locationAudience: "hidden",
    bioAudience: "friends",
  });
  const restricted = await (await call(peer, directory)).json();
  assert.equal(restricted.length, 1);
  assert.equal(restricted[0].id, records[0].id);
  const detail = await (
    await call(peer, directory + "/" + records[0].id)
  ).json();
  for (const record of [restricted[0], detail]) {
    for (const key of [
      ...privateFields,
      "location",
      "profileBio",
      "organization",
    ])
      assert.equal(key in record, false, key);
  }
  await call(owner, "/community/profile", "PUT", {
    ...profile,
    visibility: "hidden",
  });
  await call(peer, directory + "/" + records[0].id, "GET", undefined, 404);
  await enroll(b, email);
  const switched = await (
    await call(owner, "/cohorts/" + b + "/select", "POST", {})
  ).json();
  assert.equal(switched.existingDraft.displayName, "Alex");
  assert.equal(switched.existingDraft.visibility, "hidden");
  await call(owner, complete, "POST", switched.existingDraft);
  assert.equal((await (await call(owner, card)).json()).studentId, "04-0001");
  const saved = await (await call(owner, "/community/profile")).json();
  assert.equal(saved.bioAudience, "friends");
  assert.equal(saved.locationAudience, "hidden");
  await call(owner, "/session", "DELETE", undefined, 204);
  await call(owner, "/community/profile", "GET", undefined, 401);
});
test("Role catalogue and least privilege across two cohorts, teams, owners and languages", async () => {
  assert.equal(Object.keys(catalog).length, 111);
  assert.deepEqual(
    roleCards.map((g) => [g.role, g.rights.length]),
    [
      ["L", 34],
      ["B", 2],
      ["S", 6],
      ["D", 38],
      ["P", 55],
      ["H", 34],
      ["C", 20],
      ["R", 33],
      ["E", 10],
      ["V", 6],
    ],
  );
  const a = await createCohort(11),
    b = await createCohort(12);
  const at = root + "/" + a;
  const detail = async (cookie: string) => (await call(cookie, at)).json();
  const nobody = await actor("none");
  assert.deepEqual(await (await call(nobody.cookie, root)).json(), []);
  await call(nobody.cookie, at, "GET", undefined, 403);
  await grant(nobody.id, "P", a, { endsAt: new Date(0) });
  await grant(nobody.id, "D", a, { startsAt: new Date(Date.now() + 60000) });
  await call(nobody.cookie, at, "GET", undefined, 403);
  const pupil = await enroll(a, "care@c2t.test");
  const other = await enroll(a, "othercare@c2t.test");
  await db.enrollment.update({ where: { id: other }, data: { team: "other" } });
  const h = await actor("head"),
    c = await actor("queue"),
    r = await actor("rm"),
    v = await actor("summary"),
    e = await actor("judge");
  const t = { team: "main" };
  await grant(h.id, "H", a, t);
  await grant(c.id, "C", a, { ...t, queue: "zh" });
  const rm = await grant(r.id, "R", a, t);
  await grant(v.id, "V", a);
  await grant(c.id, "P", b);
  await call(
    c.cookie,
    at + "/members",
    "POST",
    { name: "Anon", contact: "fail@c2t.test" },
    403,
  );
  await call(r.cookie, root + "/" + b, "GET", undefined, 403);
  await call(r.cookie, "/admin/access", "GET", undefined, 403);
  const totals = await detail(v.cookie);
  assert.equal(totals.summary.learners, 2);
  assert.deepEqual(totals.members, []);
  assert.deepEqual(totals.history, []);
  assert.equal((await detail(h.cookie)).members.length, 1);
  assert.ok(!(await detail(director)).members[0].contact);
  assert.deepEqual((await detail(r.cookie)).members, []);
  const assign = (id: string) => at + "/members/" + id + "/rm";
  await call(h.cookie, assign(other), "PATCH", { grantId: rm.id }, 403);
  await call(
    r.cookie,
    at + "/members/rm/bulk",
    "POST",
    {
      grantId: rm.id,
      members: [{ id: pupil, previousGrantId: null, openCases: 0 }],
    },
    403,
  );
  await call(
    h.cookie,
    at + "/members/rm/bulk",
    "POST",
    {
      grantId: rm.id,
      members: [{ id: pupil, previousGrantId: null, openCases: 1 }],
    },
    409,
  );
  await call(
    h.cookie,
    at + "/members/rm/bulk",
    "POST",
    {
      grantId: rm.id,
      members: [{ id: pupil, previousGrantId: null, openCases: 0 }],
    },
    201,
  );
  await call(
    h.cookie,
    at + "/members/rm/bulk",
    "POST",
    {
      grantId: rm.id,
      members: [{ id: pupil, previousGrantId: null, openCases: 0 }],
    },
    409,
  );
  await call(h.cookie, assign(pupil), "PATCH", { grantId: rm.id });
  assert.equal((await detail(r.cookie)).members[0].contact, "care@c2t.test");
  const me = await login("care@c2t.test");
  for (const language of ["th", "zh"])
    await call(
      me.cookie,
      "/support/requests",
      "POST",
      {
        language,
        subject: "private",
        description: "secret",
        category: "programme",
      },
      201,
    );
  const queue = await detail(c.cookie);
  assert.deepEqual(queue.members, []);
  assert.equal(queue.requests.length, 1);
  assert.equal(queue.requests[0].language, "zh");
  assert.ok(!JSON.stringify(queue).includes("private"));
  const path = at + "/requests/" + queue.requests[0].id;
  const lead = await detail(h.cookie);
  await call(
    c.cookie,
    at + "/requests/" + lead.requests[0].id,
    "PATCH",
    { status: "in_progress" },
    403,
  );
  await call(c.cookie, path, "PATCH", { status: "in_progress" });
  await call(h.cookie, path, "PATCH", { status: "in_progress" }, 409);
  assert.equal((await detail(c.cookie)).requests[0].description, "secret");
  assert.ok(!JSON.stringify(await detail(h.cookie)).includes("secret"));
  const staleOwner = (await detail(h.cookie)).requests.find(
    (item: { id: string }) => item.id === queue.requests[0].id,
  ).expectedOwner;
  const handoff = {
    status: "transfer",
    target: "rm",
    expectedOwner: staleOwner,
    reason: "follow up",
  };
  await call(h.cookie, path, "PATCH", handoff);
  await call(h.cookie, path, "PATCH", handoff, 409);
  assert.deepEqual((await detail(c.cookie)).requests, []);
  assert.equal(
    (await detail(r.cookie)).requests.find(
      (entry: { id: string }) => entry.id === queue.requests[0].id,
    ).description,
    "secret",
  );
  await call(
    c.cookie,
    path,
    "PATCH",
    { status: "resolved", answer: "no", reason: "test" },
    403,
  );
  await call(
    h.cookie,
    assign(pupil),
    "PATCH",
    { grantId: null, previousGrantId: null },
    409,
  );
  const reassigned = await (
    await call(h.cookie, assign(pupil), "PATCH", {
      grantId: null,
      previousGrantId: rm.id,
    })
  ).json();
  assert.deepEqual(reassigned.handoffs, [queue.requests[0].reference]);
  assert.deepEqual((await detail(r.cookie)).requests, []);
  const session = {
    cohortId: a,
    venue: "Room",
    description: "Description",
    startsAt: new Date(),
    endsAt: new Date(),
    publishedAt: new Date(),
  };
  const task = await db.programmeSession.create({
    data: { ...session, title: "A" },
  });
  await db.programmeSession.create({ data: { ...session, title: "B" } });
  await grant(e.id, "E", a, { taskId: task.id });
  assert.deepEqual(
    (await detail(e.cookie)).sessions.map((s: { id: string }) => s.id),
    [task.id],
  );
  assert.deepEqual((await detail(e.cookie)).members, []);
});

test("Operations isolate assigned support, referrals and published class results", async () => {
  const a = await createCohort(76),
    other = await createCohort(77);
  const lead = await actor("central"),
    front = await actor("assigned"),
    bd = await actor("bd"),
    partner = await actor("bd2"),
    tech = await actor("it");
  await grant(lead.id, "L", a);
  const assignment = await grant(front.id, "R", a, { team: "main" });
  await grant(bd.id, "B", a);
  await grant(partner.id, "B", a);
  await grant(tech.id, "S", null);
  const at = root + "/" + a;
  const read = async (cookie: string) => (await call(cookie, at)).json();
  const u = await enroll(a, "followup@c2t.test"),
    v = await enroll(a, "outsider@c2t.test");
  const makeEvent = (cohortId: string) =>
    db.programmeSession.create({
      data: {
        cohortId,
        title: "Class",
        venue: "HQ",
        description: "",
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 86400000),
        publishedAt: new Date(),
      },
    });
  const event = await makeEvent(a),
    foreign = await makeEvent(other);
  const changeOwner = (cookie: string, grantId: string | null, status = 200) =>
    call(cookie, at + "/members/" + u + "/rm", "PATCH", { grantId }, status);
  await changeOwner(front.cookie, assignment.id, 403);
  await changeOwner(lead.cookie, assignment.id);
  assert.equal((await read(front.cookie)).members.length, 1);
  assert.equal((await read(lead.cookie)).members.length, 2);
  const values = { enrollmentId: u, sessionId: event.id, version: 0 };
  const answer = { ...values, outcome: "confirmed" };
  await call(
    front.cookie,
    at + "/calls",
    "POST",
    { ...answer, enrollmentId: v },
    403,
  );
  await call(
    front.cookie,
    at + "/calls",
    "POST",
    { ...answer, sessionId: foreign.id },
    403,
  );
  await call(front.cookie, at + "/calls", "POST", answer, 201);
  await call(lead.cookie, at + "/calls", "POST", answer, 409);
  assert.equal((await read(lead.cookie)).calls[0].outcome, "confirmed");
  const deal = {
    enrollmentId: u,
    topic: "Intro to exporter",
    agreed: true,
    agreedVia: "call",
  };
  await call(
    front.cookie,
    at + "/deals",
    "POST",
    { ...deal, agreed: false },
    422,
  );
  await call(
    front.cookie,
    at + "/deals",
    "POST",
    { ...deal, agreedVia: undefined },
    422,
  );
  const referral = await (
    await call(front.cookie, at + "/deals", "POST", deal, 201)
  ).json();
  const receipt = await db.staffAction.findFirstOrThrow({
    where: { action: "deal.referred", entityId: referral.id },
  });
  assert.equal(receipt.administratorId, front.id);
  assert.equal(JSON.parse(receipt.reason!).via, "call");
  assert.ok(!receipt.reason!.includes(deal.topic));
  const duplicate = await (
    await call(front.cookie, at + "/deals", "POST", deal, 409)
  ).json();
  assert.equal(duplicate.code, "DEAL_EXISTS");
  assert.equal(duplicate.detail, referral.id);
  const limitedReferral = (await read(front.cookie)).referrals.find(
    (r: { id: string }) => r.id === referral.id,
  );
  assert.equal(limitedReferral.stage, "new");
  assert.ok(!("topic" in limitedReferral));
  assert.ok(!("nextStep" in limitedReferral));
  const work = await read(bd.cookie);
  assert.equal(work.deals.length, 1);
  assert.equal(work.deals[0].contact, "");
  assert.equal(work.deals[0].canEdit, true);
  assert.equal(work.deals[0].topic, deal.topic);
  for (const k of ["members", "requests", "sessions", "calls", "marks"])
    assert.deepEqual(work[k], []);
  const progress = {
    version: 1,
    stage: "new",
    nextStep: "Next meeting",
    nextAt: new Date(Date.now() + 600000).toISOString(),
  };
  await call(
    bd.cookie,
    at + "/deals/" + referral.id,
    "PATCH",
    { ...progress, stage: "contacted" },
    409,
  );
  await call(bd.cookie, at + "/deals/" + referral.id, "PATCH", progress);
  assert.equal(
    (await read(front.cookie)).referrals.find(
      (r: { id: string }) => r.id === referral.id,
    ).nextAt,
    progress.nextAt,
  );
  await call(
    partner.cookie,
    at + "/deals/" + referral.id,
    "PATCH",
    { ...progress, version: 2 },
    409,
  );
  const transfer = { version: 2, stage: "transfer", ownerId: partner.id };
  const one = at + "/deals/" + referral.id;
  await call(partner.cookie, one, "PATCH", transfer, 403);
  await call(bd.cookie, one, "PATCH", { ...transfer, ownerId: front.id }, 403);
  await call(bd.cookie, one, "PATCH", transfer);
  const released = (await read(bd.cookie)).deals[0];
  assert.equal(released.contact, "");
  assert.equal(released.nextStep, null);
  assert.equal(released.nextAt, null);
  assert.deepEqual(released.history, []);
  assert.equal(released.canEdit, false);
  const board = await read(partner.cookie);
  assert.equal(board.deals[0].contact, "followup@c2t.test");
  assert.equal(board.deals[0].nextStep, progress.nextStep);
  assert.equal(board.deals[0].mine, true);
  assert.equal(board.deals[0].history[0].action, "deal.transferred");
  assert.equal(board.dealOwners.length, 2);
  assert.deepEqual((await read(front.cookie)).dealOwners, []);
  await call(bd.cookie, one, "PATCH", { ...progress, version: 3 }, 409);
  await call(partner.cookie, one, "PATCH", {
    ...progress,
    version: 3,
    stage: "won",
  });
  await call(
    partner.cookie,
    one,
    "PATCH",
    { ...transfer, version: 4, ownerId: bd.id },
    409,
  );
  const fresh = await (
    await call(
      front.cookie,
      at + "/deals",
      "POST",
      { ...deal, topic: "Another request" },
      201,
    )
  ).json();
  const claim = { ...progress, stage: "new" };
  await call(partner.cookie, at + "/deals/" + fresh.id, "PATCH", claim);
  await call(
    bd.cookie,
    at + "/deals/" + fresh.id,
    "PATCH",
    { ...claim, version: 2 },
    409,
  );
  await db.staffGrant.updateMany({
    where: { role: "B", administratorId: partner.id },
    data: { state: "revoked" },
  });
  await call(bd.cookie, at + "/deals/" + fresh.id, "PATCH", {
    ...transfer,
    ownerId: bd.id,
  });
  assert.equal(
    (await read(bd.cookie)).deals.find((d: { id: string }) => d.id === fresh.id)
      .mine,
    true,
  );
  const another = at + "/deals/" + fresh.id;
  const latest = async () =>
    (await read(bd.cookie)).deals.find(
      (d: { id: string }) => d.id === fresh.id,
    );
  const details = {
    company: "Market Lab",
    budget: "45000000000",
    currency: "CNY",
  };
  await call(
    bd.cookie,
    another,
    "PATCH",
    { ...claim, version: 3, brief: { budget: "30" } },
    422,
  );
  await call(bd.cookie, another, "PATCH", {
    ...claim,
    version: 3,
    brief: details,
  });
  const moved = await latest();
  assert.equal(moved.stage, "new");
  assert.equal(moved.version, 4);
  assert.equal(moved.brief.budget, details.budget);
  assert.equal(moved.history[0].action, "deal.updated");
  assert.equal(moved.history[1].action, "deal.transferred");
  assert.ok(moved.history[1].previousOwner);
  await db.enrollment.update({
    where: { id: u },
    data: { status: "suspended" },
  });
  try {
    const paused = await latest();
    assert.equal(paused.paused, true);
    assert.equal(paused.contact, "");
    assert.equal(paused.brief, undefined);
    assert.deepEqual(paused.history, []);
    await call(bd.cookie, another, "PATCH", { ...claim, version: 4 }, 409);
  } finally {
    await db.enrollment.update({
      where: { id: u },
      data: { status: "approved" },
    });
  }
  assert.equal((await latest()).brief.company, details.company);
  await call(bd.cookie, another, "PATCH", {
    ...claim,
    version: 4,
    stage: "contacted",
  });
  assert.equal((await latest()).stage, "contacted");
  const isolated = await db.businessDeal.create({
    data: { enrollmentId: u, topic: "Office only" },
  });
  assert(
    !(await read(bd.cookie)).deals.some(
      (d: { id: string }) => d.id === isolated.id,
    ),
  );
  await call(bd.cookie, at + "/deals/" + isolated.id, "PATCH", claim, 409);
  await call(tech.cookie, at, "GET", undefined, 403);
  const mark = { ...values, points: 0, publish: false };
  await call(front.cookie, at + "/marks", "POST", mark, 403);
  await call(director, at + "/marks", "POST", { ...mark, points: 101 }, 422);
  await call(director, at + "/marks", "POST", mark, 201);
  const learner = await login("followup@c2t.test"),
    outsider = await login("outsider@c2t.test");
  const score = async (cookie: string) =>
    (await (await call(cookie, "/programme/sessions/" + event.id)).json())
      .points;
  assert.equal(await score(learner.cookie), undefined);
  await call(
    director,
    at + "/marks",
    "POST",
    { ...mark, version: 1, publish: true },
    409,
  );
  await db.programmeSession.update({
    where: { id: event.id },
    data: {
      startsAt: new Date(Date.now() - 120000),
      endsAt: new Date(Date.now() - 1000),
    },
  });
  await call(
    director,
    at + "/marks",
    "POST",
    { ...mark, version: 1, publish: true },
    201,
  );
  assert.equal(await score(learner.cookie), 0);
  assert.equal(await score(outsider.cookie), undefined);
  assert.deepEqual((await read(lead.cookie)).marks, []);
  await changeOwner(lead.cookie, null);
  assert.deepEqual((await read(front.cookie)).calls, []);
  await call(
    front.cookie,
    at + "/calls",
    "POST",
    { ...answer, version: 1 },
    403,
  );
});

test("Access requests separate requester, beneficiary, reviewer and operator, including elevated access", async () => {
  const path = "/admin/access";
  const cohortId = await createCohort(13);
  const url = root + "/" + cohortId;
  const s = await actor("super"),
    s2 = await actor("super2");
  await grant(s.id, "S", null);
  await grant(s2.id, "S", null);
  await call(s.cookie, url, "GET", undefined, 403);
  assert.deepEqual(await (await call(s.cookie, root)).json(), []);
  const contact = "new@c2t.test";
  const user = await (
    await call(s.cookie, path + "/accounts", "POST", { contact }, 201)
  ).json();
  const target = (await login(contact, "/admin")).cookie;
  const send = {
    contact,
    cohortId,
    endsAt: new Date(Date.now() + 3600000),
    role: "V",
    reason: "Report",
  };
  const post = (cookie: string, route: string, body: unknown, status = 201) =>
    call(cookie, path + route, "POST", body, status);
  await post(staff, "/requests", { ...send, contact: staffEmail }, 403);
  const rejected = await db.staffAction.findFirstOrThrow({
    where: { administratorId: staffId, action: "staff.denied" },
    orderBy: { occurredAt: "desc" },
  });
  assert.match(rejected.reason!, /POST .*admin\/access\/requests/);
  assert.ok(!JSON.stringify(rejected).includes(staffEmail));
  await post(staff, "/requests", { ...send, role: "C" }, 422);
  await post(staff, "/requests", { ...send, role: "E", taskId: "other" }, 422);
  const { id } = await (await post(staff, "/requests", send)).json();
  const route = "/requests/" + id;
  await post(staff, route + "/review", { approve: true }, 403);
  await post(target, route + "/review", { approve: true }, 403);
  await post(s.cookie, route + "/apply", {}, 409);
  await post(director, route + "/review", { approve: true });
  await call(target, url, "GET", undefined, 403);
  await post(s.cookie, route + "/apply", {});
  await call(target, url);
  await post(s.cookie, "/grants/" + id + "/revoke", { reason: "done" });
  await call(target, url, "GET", undefined, 403);
  const high = await (
    await post(staff, "/requests", { ...send, role: "D" })
  ).json();
  const op = "/requests/" + high.id;
  await post(director, op + "/review", { approve: true }, 403);
  await post(s.cookie, op + "/review", { approve: true }, 422);
  await post(s.cookie, op + "/review", {
    approve: true,
    evidence: "owner 001",
  });
  await post(s.cookie, op + "/apply", {}, 403);
  await post(s2.cookie, op + "/apply", {});
  await call(target, url);
  await post(s.cookie, "/accounts/" + user.id + "/disable", {
    reason: "end of duties",
  });
  await call(target, url, "GET", undefined, 401);
  assert.ok((await (await call(s.cookie, path)).json()).audit.length > 0);
});
test("RM chat keeps one member timeline and protects the owner, team and enrolment boundary", async () => {
  const cohort = await createCohort(81);
  const other = await createCohort(82);
  const at = root + "/" + cohort;
  const memberContact = "care-learner@c2t.test";
  const id = await enroll(cohort, memberContact);
  const member = (await login(memberContact)).cookie;
  const index = "/chat/threads";
  const room = index + "/rm-concierge";
  const path = room + "/messages";
  const history = async () => (await call(member, path)).json();
  const inbox = async () => (await (await call(member, index)).json())[0];
  const detail = async (cookie: string) => (await call(cookie, at)).json();
  const rooms = at + "/care/rooms";
  const adminRoom = rooms + "/" + id;
  const desk = async (cookie: string) =>
    (await (await call(cookie, rooms)).json())[0];
  const inspect = async (cookie: string) =>
    await (await call(cookie, adminRoom + "/messages")).json();
  const answer = async (
    cookie: string,
    text: string,
    expectedLatest: string,
    clientMessageId = randomUUID(),
    status = 201,
  ) =>
    call(
      cookie,
      adminRoom + "/messages",
      "POST",
      { text, expectedLatest, clientMessageId },
      status,
    );
  const assign = async (grantId: string | null) =>
    call(lead.cookie, at + "/members/" + id + "/rm", "PATCH", { grantId });
  const send = async (
    text: string,
    clientMessageId = randomUUID(),
    replyToId?: string,
  ) =>
    (
      await call(
        member,
        path,
        "POST",
        { text, clientMessageId, language: "th", replyToId },
        201,
      )
    ).json();

  await call(member, index, "GET", undefined, 403);
  await call(member, "/onboarding/complete", "POST", draft("Learner"));
  const lead = await actor("care-supervisor"),
    rm = await actor("rm-first"),
    next = await actor("rm-next"),
    center = await actor("care-queue"),
    tech = await actor("care-admin"),
    foreign = await actor("care-outsider");
  const team = { team: "main" };
  await grant(lead.id, "H", cohort, team);
  await grant(center.id, "C", cohort, { ...team, queue: "th" });
  const first = await grant(rm.id, "R", cohort, team);
  const second = await grant(next.id, "R", cohort, team);
  await grant(tech.id, "S", null);
  await grant(foreign.id, "L", other);
  await db.administrator.update({
    where: { id: rm.id },
    data: { displayName: "Mali" },
  });
  await db.administrator.update({
    where: { id: next.id },
    data: { displayName: "Liu" },
  });
  await call(rm.cookie, index, "GET", undefined, 401);
  assert.equal((await inbox()).unread, 0);
  await call(member, room + "/mute", "PUT", { muted: true });
  await call(member, room + "/pin", "PUT", { pinned: false });
  assert.equal((await inbox()).muted, true);
  assert.equal((await inbox()).pinned, false);
  const key = randomUUID();
  const initial = await Promise.all([
    send("Which entrance?", key),
    send("Which entrance?", key),
  ]);
  const original = initial[0];
  assert.equal(original.id, initial[1].id);
  assert.equal((await history()).items.length, 1);
  await call(
    member,
    path,
    "POST",
    { text: "different", clientMessageId: key },
    409,
  );
  const queued = await desk(lead.cookie);
  assert.equal(queued.waiting, true);
  assert.equal(queued.mine, false);
  assert.equal(queued.preview, undefined);
  assert.ok(!JSON.stringify(queued).includes(original.text));
  assert.deepEqual((await detail(lead.cookie)).requests, []);
  for (const cookie of [
    center.cookie,
    rm.cookie,
    tech.cookie,
    foreign.cookie,
    lead.cookie,
  ]) {
    await call(cookie, adminRoom + "/messages", "GET", undefined, 403);
    await answer(cookie, "Not assigned", original.id, randomUUID(), 403);
  }
  await call(center.cookie, rooms, "GET", undefined, 403);
  await call(foreign.cookie, rooms, "GET", undefined, 403);
  await call(
    center.cookie,
    adminRoom + "/owner",
    "PATCH",
    { action: "take", expectedOwner: "", minutes: 30, reason: "Unavailable" },
    403,
  );
  assert.deepEqual(
    (await (await call(member, "/support/requests")).json()).items,
    [],
  );
  await assign(first.id);
  const latestOwner = await desk(rm.cookie);
  assert.equal(latestOwner.preview, original.text);
  assert.equal(latestOwner.unread, 1);
  assert.equal((await inbox()).careContact, "Mali");
  assert.equal((await inbox()).unread, 1);
  assert.equal((await history()).items.at(-1).notice, "assigned");
  const staffLog = await inspect(rm.cookie);
  assert.equal(staffLog.items[0].text, original.text);
  await call(
    rm.cookie,
    adminRoom + "/read",
    "PUT",
    { through: original.id },
    204,
  );
  assert.equal((await desk(rm.cookie)).unread, 0);
  const reference = randomUUID();
  const promise = {
    text: "East gate",
    expectedLatest: staffLog.items.at(-1).id,
    clientMessageId: reference,
    followUp: {
      subject: "Private: check pass",
      dueAt: new Date(Date.now() + 3600000).toISOString(),
    },
  };
  const reply = await (
    await call(rm.cookie, adminRoom + "/messages", "POST", promise, 201)
  ).json();
  assert.equal((await desk(rm.cookie)).followUps.length, 1);
  const leadRoom = await desk(lead.cookie);
  assert.equal(leadRoom.followUps, undefined);
  assert.deepEqual(leadRoom.followUpDueDates, [promise.followUp.dueAt]);
  assert.doesNotMatch(JSON.stringify(leadRoom), /Private:|East gate/);
  assert.ok(!JSON.stringify(await history()).includes("Private:"));
  await answer(
    rm.cookie,
    "East gate",
    staffLog.items.at(-1).id,
    reference,
    409,
  );
  assert.equal(
    (
      await (
        await call(rm.cookie, adminRoom + "/messages", "POST", promise, 201)
      ).json()
    ).id,
    reply.id,
  );
  const response = (await history()).items.at(-1);
  assert.equal(response.senderName, "Mali");
  assert.equal(response.sender, "team");
  assert.equal(response.authorGrantId, undefined);
  assert.equal((await inbox()).unread, 2);
  await call(
    member,
    room + "/read?through=" + (await inbox()).firstUnreadId,
    "PUT",
    {},
    204,
  );
  await call(member, room + "/read?through=" + original.id, "PUT", {}, 204);
  assert.equal((await inbox()).unread, 1);
  const followUp = await send("Which floor?", randomUUID(), response.id);
  assert.equal(followUp.replyTo.text, "East gate");
  await answer(rm.cookie, "Stale answer", response.id, randomUUID(), 409);
  await call(
    lead.cookie,
    at + "/members/rm/bulk",
    "POST",
    {
      grantId: second.id,
      members: [{ id, previousGrantId: first.id, openCases: 0 }],
    },
    201,
  );
  await call(rm.cookie, adminRoom + "/messages", "GET", undefined, 403);
  await answer(rm.cookie, "Late reply", followUp.id, randomUUID(), 403);
  const closeTask = { messageId: reply.id, outcome: "Pass confirmed" };
  assert.equal((await desk(next.cookie)).followUps.length, 1);
  await call(rm.cookie, adminRoom + "/follow-up", "PATCH", closeTask, 403);
  await call(next.cookie, adminRoom + "/follow-up", "PATCH", closeTask, 200);
  await call(next.cookie, adminRoom + "/follow-up", "PATCH", closeTask, 409);
  assert.deepEqual((await desk(next.cookie)).followUps, []);
  assert.deepEqual((await desk(lead.cookie)).followUpDueDates, []);
  assert.ok(!JSON.stringify(await history()).includes("Pass confirmed"));
  assert.equal((await inspect(next.cookie)).items.at(-2).text, followUp.text);
  assert.equal((await inbox()).careContact, "Liu");
  const seen = await history();
  assert.equal(seen.items.at(-1).senderName, "Liu");
  assert.equal(seen.items[0].text, original.text);
  assert.ok(!JSON.stringify(seen).includes("@c2t.test"));
  const take = {
    action: "take",
    minutes: 60,
    expectedOwner: second.id,
    reason: "Covering the desk",
  };
  await call(lead.cookie, adminRoom + "/owner", "PATCH", take);
  await call(lead.cookie, adminRoom + "/owner", "PATCH", take, 409);
  const handoff = (await history()).items.at(-1);
  assert.equal(handoff.notice, "handover");
  await call(next.cookie, adminRoom + "/messages", "GET", undefined, 403);
  await answer(lead.cookie, "Level 3", handoff.id);
  assert.equal((await history()).items.at(-1).text, "Level 3");
  assert.equal((await send(original.text, key)).id, original.id);
  const owner = (await desk(lead.cookie)).expectedOwner;
  await call(lead.cookie, adminRoom + "/owner", "PATCH", {
    action: "return",
    expectedOwner: owner,
    reason: "Back on duty",
  });
  assert.equal((await inbox()).careContact, "Liu");
  await call(lead.cookie, adminRoom + "/messages", "GET", undefined, 403);
  await call(lead.cookie, adminRoom + "/owner", "PATCH", take);
  await db.enrollment.update({
    where: { id },
    data: { careCoverUntil: new Date(0) },
  });
  await call(lead.cookie, adminRoom + "/messages", "GET", undefined, 403);
  assert.equal((await desk(next.cookie)).mine, true);
  assert.equal((await inbox()).careContact, "Liu");
  for (let i = 0; i < 23; i++) await send("Next question " + i);
  assert.equal((await detail(next.cookie)).requests.length, 0);
  const firstPage = await history();
  assert.equal(firstPage.items.length, 20);
  const earlier = await (
    await call(member, path + "?cursor=" + firstPage.nextCursor)
  ).json();
  assert.equal(earlier.items[0].id, original.id);
  assert.deepEqual(
    [...earlier.items, ...firstPage.items]
      .slice(-23)
      .map((m: { text: string }) => m.text),
    Array.from({ length: 23 }, (_, i) => "Next question " + i),
  );

  await call(
    tech.cookie,
    "/admin/access/grants/" + second.id + "/revoke",
    "POST",
    { reason: "End of shift" },
    201,
  );
  assert.equal((await history()).items.at(-1).notice, "waiting");
  assert.equal((await desk(lead.cookie)).owner, null);
  await call(next.cookie, adminRoom + "/messages", "GET", undefined, 403);
  await call(lead.cookie, adminRoom + "/owner", "PATCH", {
    ...take,
    expectedOwner: "",
  });
  assert.equal((await inspect(lead.cookie)).items.length, 30);
  assert.deepEqual((await detail(center.cookie)).requests, []);
  await enroll(other, memberContact);
  const switched = await (
    await call(member, "/cohorts/" + other + "/select", "POST", {})
  ).json();
  await call(member, "/onboarding/complete", "POST", switched.existingDraft);
  assert.equal((await inbox()).muted, false);
  assert.equal((await inbox()).pinned, true);
  assert.equal((await history()).items.length, 0);
  await call(member, path + "?cursor=" + original.id, "GET", undefined, 404);
  await call(member, room + "/read?through=" + original.id, "PUT", {}, 404);
  await call(
    member,
    path,
    "POST",
    {
      text: "out of scope",
      clientMessageId: randomUUID(),
      replyToId: original.id,
    },
    404,
  );
  assert.notEqual((await send("New cohort", key)).id, original.id);
});
test("Staff can publish only within the target cohort and must accept a request before closure", async () => {
  const a = await createCohort(5);
  const b = await createCohort(6);
  const contact = "participant@c2t.test";
  await enroll(a, contact);
  const member = (await login(contact)).cookie;
  const body = {
    venue: "Room A",
    title: "Course",
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    endsAt: new Date(Date.now() + 97200000).toISOString(),
  };
  await call(
    staff,
    root + "/" + a + "/sessions",
    "POST",
    { ...body, endsAt: body.startsAt },
    422,
  );
  const { id } = await (
    await call(staff, root + "/" + a + "/sessions", "POST", body, 201)
  ).json();
  await call(
    staff,
    root + "/" + b + "/sessions/" + id,
    "PATCH",
    { published: true },
    404,
  );
  const session = root + "/" + a + "/sessions/" + id;
  await call(staff, session, "PATCH", { published: true });
  await call(member, "/programme/sessions/" + id);
  await call(staff, session, "PATCH", { published: false }, 403);
  await change(a, "unpublish", id);
  await call(member, "/programme/sessions/" + id, "GET", undefined, 404);
  const input = {
    subject: "Help",
    description: "Schedule",
    category: "programme",
    language: "en",
    clientRequestId: randomUUID(),
  };
  const newRequest = async () =>
    (await call(member, "/support/requests", "POST", input, 201)).json();
  const ticket = await newRequest();
  assert.equal(ticket.language, "en");
  assert.equal((await newRequest()).id, ticket.id);
  await call(
    member,
    "/support/requests",
    "POST",
    { ...input, language: "th" },
    409,
  );
  const path = "/requests/" + ticket.id;
  await call(
    staff,
    root + "/" + b + path,
    "PATCH",
    { status: "in_progress" },
    404,
  );
  await call(
    staff,
    root + "/" + a + path,
    "PATCH",
    { status: "resolved", answer: "Handled", reason: "done" },
    403,
  );
  await call(
    staff,
    root + "/" + a + path,
    "PATCH",
    { status: "in_progress" },
    403,
  );
  const handler = await grant(staffId, "C", a, { team: "main", queue: "en" });
  await call(staff, root + "/" + a + path, "PATCH", { status: "in_progress" });
  await call(staff, root + "/" + a + path, "PATCH", {
    status: "reply",
    expectedLatest: "",
    answer: "Please clarify",
    reason: "await member",
  });
  const held = (await (await call(member, "/support/requests")).json())
    .items[0];
  const replyPath = "/support/requests/" + ticket.id + "/messages";
  const follow = { text: "Additional details", clientMessageId: randomUUID() };
  await call(member, replyPath, "POST", follow, 201);
  await call(member, replyPath, "POST", follow, 201);
  await call(member, replyPath, "POST", { ...follow, text: "Different" }, 409);
  const close = { status: "resolved", answer: "Handled", reason: "done" };
  await call(staff, root + "/" + a + path, "PATCH", close, 409);
  await call(
    staff,
    root + "/" + a + path,
    "PATCH",
    { ...close, expectedLatest: held.messages.at(-1).id },
    409,
  );
  const conversation = (await (await call(member, "/support/requests")).json())
    .items[0];
  assert.deepEqual(
    conversation.messages.map((m: { text: string }) => m.text),
    ["Please clarify", "Additional details"],
  );
  assert.equal(conversation.status, "in_progress");
  assert.equal(conversation.clientRequestId, input.clientRequestId);
  assert.equal(
    conversation.messages[1].clientMessageId,
    follow.clientMessageId,
  );
  await call(staff, root + "/" + a + path, "PATCH", {
    ...close,
    expectedLatest: conversation.messages.at(-1).id,
  });
  await call(member, replyPath, "POST", follow, 201);
  await call(member, replyPath, "POST", { text: "Too late" }, 409);
  const archive =
    "/requests?status=resolved&search=Additional%20details&language=en";
  const closed = await (await call(staff, root + "/" + a + archive)).json();
  assert.equal(closed.total, 1);
  assert.equal(closed.items[0].reference, ticket.reference);
  assert.ok(closed.items[0].resolvedAt);
  assert.equal(
    (await (await call(staff, root + "/" + b + archive)).json()).total,
    0,
  );
  assert.equal(
    (await (await call(member, "/support/requests")).json()).items[0].answer,
    "Handled",
  );
  const teammate = await actor("service-reader");
  await grant(teammate.id, "C", a, { team: "main", queue: "en" });
  assert.equal(
    (await (await call(teammate.cookie, root + "/" + a + archive)).json())
      .total,
    0,
  );
  const { enrollmentId } = await db.supportRequest.findUniqueOrThrow({
    where: { id: ticket.id },
  });
  await db.supportRequest.createMany({
    data: Array.from({ length: 101 }, (_, i) => ({
      reference: "HISTORY-" + i,
      enrollmentId,
      ownerGrantId: handler.id,
      category: "programme" as const,
      language: "en",
      subject: "Archive",
      description: "Archived note",
      status: "resolved" as const,
      createdAt: new Date(Date.now() - 200000 + i),
      resolvedAt: new Date(Date.now() - 100000 + i),
    })),
  });
  await db.supportRequest.update({
    where: { id: ticket.id },
    data: { createdAt: new Date(0) },
  });
  const list = root + "/" + a + "/requests?status=resolved&limit=1";
  const first = await (await call(staff, list)).json();
  assert.equal(first.total, 102);
  assert.equal(first.items[0].reference, ticket.reference);
  assert.equal(
    (await (await call(staff, list + "&offset=101")).json()).items[0].reference,
    "HISTORY-0",
  );
  assert.equal(
    (await (await call(staff, list + "&search=HISTORY-0")).json()).total,
    1,
  );
  await call(staff, "/admin/session", "DELETE", undefined, 204);
  await call(staff, root, "GET", undefined, 401);
});
