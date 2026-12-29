import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { Test } from "@nestjs/testing";
import pg from "pg";
import { install } from "../scripts/portal-schema.mjs";
import { checkInvitations } from "./portal-invitations.mjs";
import { FakeIdentityProvider } from "./portal-fake-provider.mjs";

const base = new URL(process.env.C2T_TEST_POSTGRES_URL || "about:blank");
assert(
  base.hostname === "127.0.0.1" &&
    base.protocol === "postgresql:" &&
    !base.search &&
    !base.hash,
);
const admin = new pg.Client({ connectionString: base.href });
const name = "c2t_test_" + randomUUID().replaceAll("-", "");
base.pathname = "/" + name;
const db = new pg.Client({ connectionString: base.href });
const root = "root@example.test",
  rootId = randomUUID(),
  email = "learner@example.test",
  phone = "+66811111111",
  memberId = randomUUID();
const project = "https://aaaaaaaaaaaaaaaaaaaa.supabase.co";
const issuer = project + "/auth/v1";
const provider = new FakeIdentityProvider(issuer);
provider.accounts.set(root, rootId).set(email, memberId).set(phone, memberId);
provider.social = email;
provider.enroll = true;
const tls =
  process.env.C2T_AUTH_TLS === "1"
    ? await import("./portal-auth-tls.mjs")
    : null;
let proxy;
for (const key of Object.keys(process.env))
  if (/^(C2T_|SUPABASE_|OPENROUTER_|DATABASE_URL)/i.test(key))
    delete process.env[key];
Object.assign(process.env, {
  NODE_ENV: "test",
  C2T_POSTGRES_URL: base.href,
  C2T_PUBLIC_ORIGIN: "https://portal.example.test",
  C2T_WEB_ROOT: resolve(".local/portal"),
  C2T_FIRST_ROOT: root,
  C2T_FIRST_ROOT_SUBJECT: rootId,
  C2T_FIRST_ROOT_ENROLL_UNTIL: new Date(Date.now() + 10 * 60000).toISOString(),
  C2T_AUTH_PROVIDER: "supabase",
  C2T_AUTH_STATE_KEY: randomBytes(32).toString("hex"),
  C2T_SUPABASE_URL: project,
  C2T_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_" + randomUUID(),
  C2T_AUTH_SMS: "1",
  C2T_AUTH_APPLE: "1",
  C2T_AUTH_GOOGLE: "1",
  C2T_AUTH_PASSKEY: "1",
});
const { PortalLogin } =
  await import("../apps/api/dist/src/admin/office/portal-login.js");
const { PortalModule } = await import("../apps/api/dist/src/portal.module.js");
const { configureApp } = await import("../apps/api/dist/src/application.js");
const { IDENTITY_PROVIDER } =
  await import("../apps/api/dist/src/access/identity-provider.js");
const { loginConfig } =
  await import("../apps/api/dist/src/access/login-config.js");
const { Database } =
  await import("../apps/api/dist/src/database/database.module.js");
let app, replica, api, prisma;
async function instance(active) {
  const module = await Test.createTestingModule({ imports: [PortalModule] })
    .overrideProvider(IDENTITY_PROVIDER)
    .useValue(active)
    .compile();
  const server = configureApp(module.createNestApplication({ logger: false }));
  await server.listen(0, "127.0.0.1");
  return server;
}
async function service(active) {
  if (app) await app.close();
  app = await instance(active);
  api = (await app.getUrl()) + "/api/v1/office/";
  prisma = app.get(Database);
}

function client(endpoint = api) {
  const jar = new Map();
  async function send(
    path,
    body,
    status = body ? 201 : 200,
    origin = process.env.C2T_PUBLIC_ORIGIN,
    grant,
  ) {
    const response = await fetch(endpoint + path, {
      method: body ? "POST" : "GET",
      headers: {
        "content-type": "application/json",
        ...(grant ? { "x-office-grant": grant } : {}),
        origin,
        cookie: Array.from(jar, ([k, v]) => k + "=" + v).join("; "),
      },
      body: JSON.stringify(body),
      redirect: "manual",
    });
    const cookies = response.headers.getSetCookie();
    for (const cookie of cookies) {
      const [key, value] = cookie.split(";")[0].split("=");
      if (value) {
        jar.set(key, value);
        assert.match(cookie, /HttpOnly/);
        assert.match(cookie, /Secure/);
        assert.match(cookie, /Path=\/api\/v1\/office/);
        if (key === "__Secure-c2t-office") {
          assert.match(cookie, /SameSite=Strict/);
          assert(Number(cookie.match(/Max-Age=(\d+)/)[1]) <= 1800);
        }
      } else jar.delete(key);
    }
    const text = await response.text();
    assert(
      !/test-provider-session|access_token|refresh_token|localCode|sb_publishable/.test(
        text,
      ),
    );
    const result =
      text.startsWith("{") || text.startsWith("[") ? JSON.parse(text) : {};
    if (status !== 0)
      assert.equal(
        response.status,
        status,
        path.split("?")[0] + " expected " + status + ", got " + response.status,
      );
    return {
      result,
      status: response.status,
      location: response.headers.get("location"),
    };
  }
  const request = (contact, scope = "member", status) =>
    send("auth/" + scope + "/request", { contact }, status);
  const verify = (
    contact,
    scope = "member",
    status,
    code = "145723",
    extra = {},
  ) => send("auth/" + scope + "/verify", { contact, code, ...extra }, status);
  return {
    send,
    jar,
    request,
    verify,
    mfa: (status, code = "791542") => send("auth/admin/mfa", { code }, status),
  };
}
async function advanceCooldown() {
  await db.query(`DELETE FROM c2t."OtpChallenge" WHERE key LIKE 'id:rate:%'`);
}
async function run() {
  await db.connect();
  if (tls) {
    proxy = await tls.makeProxy();
    process.env.C2T_PUBLIC_ORIGIN = proxy.origin;
  }
  await install(db, { newOnly: true });
  for (const disabled of [
    { C2T_AUTH_PROVIDER: "other" },
    { C2T_AUTH_INVITE_SIGNUP: "unexpected" },
    { C2T_SUPABASE_PUBLISHABLE_KEY: "" },
    { C2T_AUTH_STATE_KEY: "" },
    { C2T_FIRST_ROOT_SUBJECT: "invalid" },
    { C2T_FIRST_ROOT_ENROLL_UNTIL: "2027-01-01" },
    { C2T_MIGRATION_URL: "unexpected" },
    { C2T_OFFICE_REVIEW: "local-only" },
    { C2T_OTP_DELIVERY: "resend" },
    { C2T_OTP_DELIVERY: "local" },
    { C2T_SUPABASE_SECRET_KEY: "unexpected" },
    { C2T_POSTGRES_URL: "" },
  ])
    assert.throws(() => loginConfig({ ...process.env, ...disabled }));
  assert.throws(() =>
    loginConfig({
      ...process.env,
      NODE_ENV: "production",
      C2T_AUTH_PROVIDER: "",
    }),
  );
  assert(loginConfig({ ...process.env, NODE_ENV: "production" }).flags.managed);
  const config = spawnSync(process.execPath, ["scripts/check-portal.mjs"], {
    env: process.env,
    encoding: "utf8",
  });
  assert.equal(config.status, 0, config.stderr);
  await service(provider);
  replica = await instance(provider);
  const secondary = (await replica.getUrl()) + "/api/v1/office/";
  const first = client(),
    second = client(secondary);
  assert((await first.send("auth/config")).result.managed);
  await first.send("auth/staff/session", { credential: "fake" }, 503);
  await first.send("session", { id: "x" }, 403);
  await first.send(
    "auth/admin/request",
    { contact: root },
    403,
    "https://other.example.test",
  );
  await first.request(root, "admin");
  await second.request(root, "admin", 429);
  await second.verify(root, "admin", 401);
  await first.verify(root, "member", 401);
  const pending = await first.verify(root, "admin");
  assert(pending.result.mfaRequired && pending.result.enrollment);
  assert(!first.jar.has("__Secure-c2t-office"));
  await first.send("session", undefined, 401);
  assert.equal(await prisma.administrator.count(), 0);
  const saved = await prisma.otpChallenge.findMany();
  assert(
    !JSON.stringify(saved).includes("test-provider-session") &&
      !JSON.stringify(saved).includes(root),
  );
  await first.mfa(401, "000000");
  await advanceCooldown();
  await second.request(root, "admin");
  await second.verify(root, "admin");
  const race = await Promise.all([first.mfa(0), second.mfa(0)]);
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 403]);
  const winner = race.findIndex((r) => r.status === 201);
  const current = [first, second][winner];
  assert.equal(race[winner].result.contexts[0].role, "X");
  assert.equal(await prisma.administrator.count(), 1);
  assert.equal(await prisma.cohort.count(), 1);
  assert.equal(await prisma.adminSession.count(), 1);
  assert.equal((await prisma.staffIdentity.findFirst()).enrollUntil, null);
  console.log(
    "Root preapproval, cross-browser/scope rejection, no pre-MFA access, single bootstrap and session",
  );
  await advanceCooldown();
  const staff = client();
  await staff.request(root, "admin");
  await staff.verify(root, "admin", 401);
  await advanceCooldown();
  await prisma.staffIdentity.updateMany({
    data: { enrollUntil: new Date(Date.now() + 300000) },
  });
  await staff.request(root, "admin");
  await staff.verify(root, "admin");
  await prisma.staffIdentity.updateMany({ data: { enrollUntil: null } });
  await staff.mfa(403);
  const closes = provider.closed;
  await prisma.otpChallenge.updateMany({
    where: { key: { startsWith: "id:flow:" } },
    data: { expiresAt: new Date(0) },
  });
  await app.get(PortalLogin).sweep();
  assert(provider.closed > closes);
  await staff.mfa(401);
  provider.enroll = false;
  await advanceCooldown();
  await staff.request(root, "admin");
  await staff.verify(root, "admin");
  provider.error = "aal1";
  await staff.mfa(401);
  await staff.send("session", undefined, 401);
  provider.error = undefined;
  await prisma.administrator.updateMany({ data: { enabled: false } });
  await staff.mfa(403);
  await current.send("session", undefined, 401);
  await advanceCooldown();
  const count = provider.outbox.length;
  await staff.request(root, "admin");
  assert.equal(provider.outbox.length, count);
  await prisma.administrator.updateMany({ data: { enabled: true } });
  await prisma.adminSession.updateMany({ data: { assurance: null } });
  await current.send("session", undefined, 401);
  await advanceCooldown();
  await staff.request(root, "admin");
  await staff.verify(root, "admin");
  await staff.mfa();
  await staff.mfa(401);
  assert.equal((await staff.send("session")).result.contexts[0].role, "X");
  console.log(
    "Disabled staff, legacy cookies, missing approval, AAL1, revoked and repeated MFA denied",
  );
  const c1 = await prisma.cohort.findFirst();
  const c2 = await prisma.cohort.create({
    data: { label: "Second", number: 2 },
  });
  const person = await prisma.member.create({
    data: { displayName: "Synthetic", contact: email },
  });
  async function enroll(cohortId, date) {
    return prisma.enrollment.create({
      data: {
        memberId: person.id,
        cohortId,
        createdAt: new Date(date),
        status: "approved",
      },
    });
  }
  const earlier = await enroll(c1.id, "2025-01-01");
  const recent = await enroll(c2.id, "2026-01-01");
  const member = client();
  const n = provider.outbox.length;
  await member.request("unknown@example.test");
  await member.verify("unknown@example.test", "member", 401);
  await member.request(email);
  await member.verify(email, "member", 401);
  assert.equal(provider.outbox.length, n);
  assert.equal(await prisma.member.count(), 1);
  const link = await prisma.memberIdentity.create({
    data: {
      memberId: person.id,
      issuer,
      subject: memberId,
      login: email,
      phone,
    },
  });
  function preflight() {
    return spawnSync(process.execPath, ["scripts/check-portal.mjs"], {
      env: process.env,
      encoding: "utf8",
    });
  }
  const legacy = preflight();
  assert.equal(legacy.status, 1);
  assert.match(legacy.stderr, /ต้องยกเลิกเซสชันเก่า/);
  await prisma.adminSession.deleteMany({ where: { assurance: null } });
  const ready = preflight();
  assert.equal(ready.status, 0, ready.stderr);
  // This person is independently approved to use both portals with one identity.
  await prisma.memberIdentity.create({
    data: { memberId: person.id, issuer, subject: rootId, login: root },
  });
  await advanceCooldown();
  const dual = client();
  await dual.request(root, "member");
  await dual.verify(root, "admin", 401);
  const shared = await dual.verify(root, "member");
  assert(
    shared.result.contexts.length > 0 &&
      shared.result.contexts.every((c) => c.role === "M"),
  );
  const tab = client();
  tab.jar.set("__Secure-c2t-office", dual.jar.get("__Secure-c2t-office"));
  await dual.send("logout", {});
  await tab.send("session", undefined, 401);
  await advanceCooldown();
  await dual.request(root, "admin");
  await dual.verify(root, "member", 401);
  await advanceCooldown();
  await tab.request(root, "member");
  await dual.verify(root, "admin", 401);
  await tab.verify(root, "member");
  await prisma.loginSession.updateMany({ data: { expiresAt: new Date(0) } });
  await tab.send("session", undefined, 401);
  await tab.send("logout", {});
  console.log(
    "Preflight, expired enrollment window, abandoned MFA, same-email scopes and tab logout",
  );
  await prisma.member.update({
    where: { id: person.id },
    data: { contact: "assistant@example.test" },
  });
  await advanceCooldown();
  await member.request(email);
  await member.verify(email, "member", 401, "000000");
  const other = client(secondary);
  other.jar.set("__Secure-c2t-attempt", member.jar.get("__Secure-c2t-attempt"));
  const results = await Promise.all([
    member.verify(email, "member", 0),
    other.verify(email, "member", 0),
  ]);
  assert.deepEqual(results.map((x) => x.status).sort(), [201, 401]);
  const signed = [member, other][results.findIndex((x) => x.status === 201)];
  const active = (await signed.send("session")).result;
  assert.deepEqual(
    active.contexts.map((c) => c.id),
    [recent.id, earlier.id],
  );
  assert.equal(await prisma.loginSession.count(), 1);
  const old = signed.jar.get("__Secure-c2t-office");
  await advanceCooldown();
  await signed.request(phone);
  assert.equal((await signed.verify(phone)).result.user, active.user);
  const expired = client();
  expired.jar.set("__Secure-c2t-office", old);
  await expired.send("session", undefined, 401);
  await signed.send("logout", {});
  await signed.send("session", undefined, 401);
  console.log(
    "Approved multi-cohort identity preserved across CRM change and SMS, OTP race, cookie rotation and logout",
  );
  for (const [error, status] of [
    ["timeout", 503],
    ["expired", 401],
    ["issuer", 401],
    ["subject", 401],
  ]) {
    await advanceCooldown();
    await member.request(email);
    provider.error = error;
    await member.verify(email, "member", status);
    provider.error = undefined;
  }
  await advanceCooldown();
  provider.error = "rate";
  assert.deepEqual((await member.request(email)).result, {
    resendCooldownSeconds: 60,
  });
  provider.error = undefined;
  await member.verify(email, "member", 401);
  await advanceCooldown();
  await member.request(email);
  for (let i = 0; i < 5; i++)
    await member.verify(email, "member", 401, "999999");
  await member.verify(email, "member", 401);
  await advanceCooldown();
  await member.request(email);
  await prisma.otpChallenge.updateMany({ data: { expiresAt: new Date(0) } });
  await member.verify(email, "member", 401);
  await advanceCooldown();
  await member.request(email);
  await prisma.enrollment.updateMany({ data: { status: "suspended" } });
  await member.verify(email, "member", 403);
  await prisma.enrollment.updateMany({ data: { status: "approved" } });
  await advanceCooldown();
  await member.request(email);
  const reg = await member.verify(email, "member", 201, "145723", {
    registerPasskey: true,
  });
  assert(reg.result.registerPasskey);
  assert.equal(
    (
      await member.send("auth/member/passkey/register", {
        credential: { id: "approved" },
      })
    ).result.user,
    active.user,
  );
  await member.send("auth/member/passkey/request", {});
  await member.send("auth/member/passkey/verify", {
    credential: { id: "approved" },
  });
  const start = await member.send("auth/member/oauth", { provider: "google" });
  assert(start.result.url.startsWith("https://provider.invalid/"));
  const redirect = provider.lastRedirect;
  const cb = "auth/member/callback" + redirect.search + "&code=approved";
  assert.equal(
    (await client().send(cb, undefined, 303)).location,
    "/login?authError=1",
  );
  assert.equal((await member.send(cb, undefined, 303)).location, "/home");
  assert.equal(
    (await member.send(cb, undefined, 303)).location,
    "/login?authError=1",
  );
  await prisma.enrollment.update({
    where: { id: recent.id },
    data: { status: "suspended" },
  });
  await member.send("session", undefined, 401);
  await prisma.enrollment.update({
    where: { id: recent.id },
    data: { status: "approved" },
  });
  console.log(
    "Timeout, expiry, bad evidence, throttling, suspension, passkey and OAuth callback binding",
  );
  await advanceCooldown();
  if (proxy) {
    proxy.connect(await app.getUrl());
    await tls.checkTls({ url: proxy.origin, root, email });
    await advanceCooldown();
  }
  await replica.close();
  replica = undefined;
  const alternate = new FakeIdentityProvider("https://second.invalid");
  const alias = "alternative@example.test";
  alternate.accounts.set(alias, "external-subject");
  await prisma.memberIdentity.create({
    data: {
      memberId: person.id,
      issuer: alternate.issuer,
      subject: "external-subject",
      login: alias,
    },
  });
  await service(alternate);
  const different = client();
  await different.request(alias);
  const again = (await different.verify(alias)).result;
  assert.deepEqual(again.contexts, active.contexts);
  assert.equal(again.user, active.user);
  assert.equal(await prisma.member.count(), 1);
  assert.equal(await prisma.enrollment.count(), 2);
  assert.equal(link.memberId, person.id);
  await prisma.memberIdentity.deleteMany({
    where: { issuer: alternate.issuer },
  });
  await different.send("session", undefined, 401);
  console.log(
    "Second independent provider resolves the same Member, enrollments and permissions; unlink revokes access",
  );
  await advanceCooldown();
  const participants = Array.from({ length: 150 }, (_, i) => ({
    id: randomUUID(),
    subject: randomUUID(),
    login: "guest" + i + "@example.test",
  }));
  await prisma.member.createMany({
    data: participants.map(({ id }) => ({ id, displayName: "Test" })),
  });
  await prisma.enrollment.createMany({
    data: participants.map(({ id }) => ({
      memberId: id,
      status: "approved",
      cohortId: c1.id,
    })),
  });
  await prisma.memberIdentity.createMany({
    data: participants.map(({ id, subject, login }) => ({
      memberId: id,
      subject,
      login,
      issuer: alternate.issuer,
    })),
  });
  for (const { login, subject } of participants)
    alternate.accounts.set(login, subject);
  const mailedBeforeBatch = alternate.outbox.length;
  for (let i = 0; i < 150; i += 15) {
    const group = participants.slice(i, i + 15);
    await Promise.all(
      group.map(async ({ login }, index) => {
        const browser = client();
        await browser.request(login);
        if (index < 3) await browser.request(login, "member", 429);
      }),
    );
  }
  for (let i = 0; i < 20; i++)
    await client().request(participants[i].login, "member", 429);
  await client().request("ip-limit@example.test", "member", 429);
  assert.equal(alternate.outbox.length - mailedBeforeBatch, 150);
  assert.equal(
    new Set(alternate.outbox.slice(mailedBeforeBatch).map((x) => x.to)).size,
    150,
  );
  console.log(
    "Synthetic mail sink, 150 distinct invites in batches of 15, immediate duplicate requests throttled",
  );
  // End the alternate provider scenario before checking readiness for the original issuer.
  await prisma.loginSession.deleteMany({
    where: { authIssuer: alternate.issuer },
  });
  const batchMembers = participants.map((p) => p.id);
  await prisma.enrollment.deleteMany({
    where: { memberId: { in: batchMembers } },
  });
  await prisma.member.deleteMany({ where: { id: { in: batchMembers } } });
  await advanceCooldown();
  await service(provider);
  await checkInvitations({
    client,
    provider,
    staff,
    db,
    prisma,
    c1,
    c2,
    email,
    earlier,
    advanceCooldown,
    enable: async () => {
      process.env.C2T_AUTH_INVITE_SIGNUP = "1";
      await service(provider);
      return prisma;
    },
  });
}
await admin.connect();
await admin.query("CREATE DATABASE " + name);
try {
  await run();
} finally {
  await proxy?.close();
  await replica?.close();
  if (app) await app.close();
  await db.end();
  await admin.query("DROP DATABASE " + name + " WITH (FORCE)");
  await admin.end();
}
