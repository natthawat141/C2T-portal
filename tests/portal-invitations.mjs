import assert from "node:assert/strict";
import { checkNamedInvites } from "./portal-named-invitations.mjs";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export async function checkInvitations({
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
  enable,
}) {
  const admin = () => {
    const sender = client();
    sender.jar.set("__Secure-c2t-office", staff.jar.get("__Secure-c2t-office"));
    return (url, body, status, cohort = c1.id) =>
      sender.send(url, body, status, undefined, "root:" + cohort);
  };
  const path = "cohorts/" + c1.id + "/invitations/";
  const registered = "registered@example.test";
  const personal = "personal@example.test";
  const code = "145723";
  const member = await prisma.member.create({
    data: { displayName: "New learner", contact: registered },
  });
  const entry = await prisma.enrollment.create({
    data: { cohortId: c1.id, memberId: member.id },
  });
  const route = path + entry.id;
  const projected = async () => {
    const { result } = await admin()("cohorts/" + c1.id);
    return result.people.find((person) => person.id === entry.id)
      .portalInvitation;
  };
  const to = { email: personal, personal: true };
  const issue = async (route, to) => {
    const { result } = await admin()(route, to);
    assert.match(result.path, /^\/#invite=[\w-]{43}$/);
    assert.equal(result.status, "pending");
    return result.path.split("=")[1];
  };
  const originalStaff = (await admin()("session")).result;
  const renamed = await admin()("cohorts/" + c1.id + "/staff-profile", {
    expectedUser: originalStaff.user,
    expectedName: originalStaff.name,
    name: "QA Root",
  });
  assert.equal(renamed.result.name, "QA Root");
  assert.deepEqual(
    renamed.result.contexts.map((ctx) => ctx.role),
    originalStaff.contexts.map((ctx) => ctx.role),
  );
  await client().send(route, to, 401);
  await admin()(route, to, 404);
  await prisma.enrollment.update({
    where: { id: entry.id },
    data: { status: "approved" },
  });
  await admin()(route, to, 409);
  // With signups disabled, a pre-approved identity can still onboard via email.
  const original = await issue(path + earlier.id, { email, personal: true });
  const known = client();
  await known.send("welcome/request", { token: original, email });
  const accepted = await known.send("welcome/verify", {
    token: original,
    email,
    code,
  });
  assert.equal(accepted.result.contexts[0].id, earlier.id);
  assert.equal(accepted.result.contexts[0].cohort, c1.id);
  await known.send(route, to, 403, undefined, earlier.id);
  await known.send("logout", {});
  await admin()(
    "cohorts/" + c1.id + "/named-invitations",
    { name: "Name only" },
    409,
  );
  prisma = await enable();
  await admin()(route, to, 403, c2.id);
  await admin()(route, { email }, 422);
  await admin()(route, { email, personal: true }, 409);
  const replaced = await issue(route, to);
  const revoked = await issue(route, to);
  const learner = client();
  await learner.send("welcome/preview", { token: replaced }, 410);
  await learner.send(
    "welcome/request",
    { token: revoked, email: registered },
    422,
  );
  await admin()(route + "/revoke", {});
  await learner.send("welcome/preview", { token: revoked }, 410);
  assert.equal((await projected()).status, "revoked");
  const expires = await issue(route, to);
  await db.query(
    `UPDATE c2t."OfficeFact" SET body=jsonb_set(body,'{expiresAt}','"2001-01-01T00:00:00Z"') WHERE scope=$1`,
    ["welcome:enrollment:" + entry.id],
  );
  await learner.send("welcome/preview", { token: expires }, 410);
  assert.equal((await admin()(route)).result.status, "expired");
  assert.equal((await projected()).status, "expired");
  const token = await issue(route, to);
  const pending = await projected();
  assert.equal(pending.status, "pending");
  assert.deepEqual(Object.keys(pending).sort(), [
    "expiresAt",
    "issuedAt",
    "status",
  ]);
  const preview = (await learner.send("welcome/preview", { token })).result;
  assert.deepEqual(Object.keys(preview).sort(), [
    "cohortName",
    "emailHint",
    "expiresAt",
  ]);
  assert(!JSON.stringify(preview).includes(personal));
  const facts = await db.query(
    `SELECT body FROM c2t."OfficeFact" WHERE scope LIKE 'welcome:%'`,
  );
  assert(!JSON.stringify(facts.rows).includes(token));
  assert(!JSON.stringify(facts.rows).includes(personal));
  const target = { token, email: personal };
  const outbox = provider.outbox.length;
  await learner.request(personal);
  assert.equal(provider.outbox.length, outbox);
  await advanceCooldown();
  const ready = spawnSync(process.execPath, ["scripts/check-portal.mjs"], {
    env: process.env,
    encoding: "utf8",
  });
  assert.equal(ready.status, 0, ready.stderr);
  assert(!provider.accounts.has(personal));
  await learner.send("welcome/request", target);
  assert(provider.accounts.has(personal));
  assert.equal(provider.outbox.length, outbox + 1);
  await learner.send("welcome/request", target, 429);
  await learner.send(
    "welcome/verify",
    { ...target, code, phone: "invalid" },
    422,
  );
  await client().send("welcome/verify", { ...target, code }, 401);
  await learner.send("welcome/verify", { ...target, code: "000000" }, 401);
  await learner.verify(personal, "member", 401);
  provider.error = "issuer";
  await learner.send("welcome/verify", { ...target, code }, 401);
  provider.error = undefined;
  assert.equal(
    await prisma.memberIdentity.count({ where: { memberId: member.id } }),
    0,
  );
  await prisma.enrollment.update({
    where: { id: entry.id },
    data: { status: "suspended" },
  });
  await learner.send("welcome/verify", { ...target, code }, 410);
  await prisma.enrollment.update({
    where: { id: entry.id },
    data: { status: "approved" },
  });
  const next = await issue(route, to);
  await learner.send("welcome/verify", { ...target, code }, 410);
  const final = { token: next, email: personal };
  await learner.send("welcome/verify", { ...final, code }, 401);
  await advanceCooldown();
  await learner.send("welcome/request", final);
  const phone = "+66812345678";
  const session = (
    await learner.send("welcome/verify", { ...final, code, phone })
  ).result;
  assert.equal(session.user, entry.id);
  await learner.send("welcome/verify", { ...final, code }, 410);
  assert.equal((await admin()(route)).result.status, "accepted");
  assert.equal((await projected()).status, "accepted");
  await admin()(route, to, 409);
  const login = await prisma.memberIdentity.findFirstOrThrow({
    where: { memberId: member.id },
  });
  assert.equal(login.login, personal);
  assert.equal(login.subject, provider.accounts.get(personal));
  assert.equal(login.phone, null);
  const profilePath = "cohorts/" + c1.id + "/member-profile";
  const get = async () =>
    (await learner.send(profilePath, undefined, 200, undefined, entry.id))
      .result;
  const update = (patch, status = 201) =>
    learner.send(profilePath, patch, status, undefined, entry.id);
  await admin()(profilePath, undefined, 403);
  await learner.send(profilePath, undefined, 403, undefined, earlier.id);
  const { registeredName, tierLabel, cohortLabel, ...profile } = await get();
  assert.equal(registeredName, member.displayName);
  assert.equal(cohortLabel, c1.label);
  assert(tierLabel);
  assert.deepEqual(profile.contactDetails, { phone, email: personal });
  await update({ ...profile, memberId: "another" }, 422);
  await update({
    ...profile,
    displayName: "Updated",
    contactDetails: { phone, email: registered },
  });
  assert.equal((await get()).displayName, "Updated");
  assert.equal((await get()).registeredName, member.displayName);
  assert.equal(
    (await prisma.member.findUnique({ where: { id: member.id } })).contact,
    registered,
  );
  const dir = mkdtempSync(join(tmpdir(), "c2t-welcome-"));
  try {
    process.env.C2T_OBJECT_DIR = dir;
    const photo =
      "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAAAP/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AP//Z";
    await update({ ...profile, avatarUrl: photo, displayName: "Updated" });
    const image = (await get()).avatarUrl;
    assert(image.startsWith("/api/v1/office/member-avatar/" + member.id + "/"));
    const resource = image.slice("/api/v1/office/".length);
    await learner.send(resource);
    await admin()(resource, undefined, 403);
    await update({ ...profile, avatarUrl: image, displayName: "Updated" });
    await update({ ...profile, avatarUrl: "", displayName: "Updated" });
    await learner.send(resource, undefined, 404);
  } finally {
    delete process.env.C2T_OBJECT_DIR;
    rmSync(dir, { recursive: true, force: true });
  }
  await learner.send("logout", {});
  await advanceCooldown();
  await learner.request(registered);
  await learner.verify(registered, "member", 401);
  await learner.request(personal);
  assert.equal((await learner.verify(personal)).result.user, entry.id);
  await checkNamedInvites({
    admin,
    client,
    prisma,
    db,
    provider,
    advanceCooldown,
    c1,
    c2,
  });
  console.log(
    "Invitation-only registration, replacement, expiry, revocation, cohort, OTP binding, self profile and return login passed",
  );
}
