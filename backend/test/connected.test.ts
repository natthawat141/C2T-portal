import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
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
const staffEmail = "office@c2t.test";
const root = "/admin/cohorts";
const otp = "/auth/otp/";
const card = "/community/membership-card";

async function call(
  cookie: string,
  path: string,
  method = "GET",
  body?: unknown,
  status = 200,
) {
  const response = await fetch(api + path, {
    method,
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.equal(
    response.status,
    status,
    method + " " + path + " status " + response.status,
  );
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
  return { cookie: cookie.split(";")[0]!, body: await result.json() };
}
async function createCohort(number: number) {
  const { id } = await (
    await call(staff, root, "POST", { number, label: "Cohort " + number }, 201)
  ).json();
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
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  api = (await app.getUrl()) + "/api/v1";
  db = app.get(Database);
  await db.administrator.create({ data: { contact: staffEmail } });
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
  await call(staff, url, "PATCH", { status: "suspended" });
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
  for (const key of [
    "contact",
    "location",
    "birthDate",
    "profileBio",
    "studentId",
    "registeredName",
  ])
    assert.equal(key in records[0], false);
  const { step, updatedAt, ...profile } = form;
  assert.ok(step && updatedAt);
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
  await call(owner, "/session", "DELETE", undefined, 204);
  await call(owner, "/community/profile", "GET", undefined, 401);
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
    startsAt: "2027-01-02T09:00:00+07:00",
    endsAt: "2027-01-02T12:00:00+07:00",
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
  await call(staff, session, "PATCH", { published: false });
  await call(member, "/programme/sessions/" + id, "GET", undefined, 404);
  const ticket = await (
    await call(
      member,
      "/support/requests",
      "POST",
      { subject: "Help", description: "Schedule", category: "programme" },
      201,
    )
  ).json();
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
    { status: "resolved" },
    409,
  );
  await call(staff, root + "/" + a + path, "PATCH", { status: "in_progress" });
  await call(staff, root + "/" + a + path, "PATCH", { status: "resolved" });
  await call(staff, "/admin/session", "DELETE", undefined, 204);
  await call(staff, root, "GET", undefined, 401);
});
