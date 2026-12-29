import assert from "node:assert/strict";

export async function checkNamedInvites({
  admin,
  client,
  prisma,
  db,
  provider,
  advanceCooldown,
  c1,
  c2,
}) {
  const base = "cohorts/" + c1.id + "/named-invitations";
  const other = "cohorts/" + c2.id + "/named-invitations";
  const name = "李 明";
  const email = "name.only@example.test";
  const code = "145723";
  const issue = async (name) => (await admin()(base, { name })).result;
  const change = async (entry, action, status, route = base, cohort = c1.id) =>
    (
      await admin()(
        route + "/" + entry.id + "/" + action,
        { version: entry.version },
        status,
        cohort,
      )
    ).result;
  const list = async () => (await admin()(base)).result;
  const find = async (id) => (await list()).find((row) => row.id === id);
  const tokenOf = (entry) => entry.path.split("=")[1];
  const learner = client();
  const originalCount = await prisma.member.count();
  const waiting = async () => (await admin()(base + "/waiting")).result;
  assert.deepEqual(await waiting(), { count: 0 });
  await learner.send(base + "/waiting", undefined, 401);
  await learner.send(base, { name }, 401);
  await admin()(base, { name }, 403, c2.id);
  for (const bad of [
    { name: " " },
    { name: email },
    { name, email },
    { name, role: "X" },
  ])
    await admin()(base, bad, 422);
  const initial = await issue(name);
  assert.equal(initial.status, "pending");
  assert(!(await find(initial.id)).path);
  await change(initial, "approve", 409);
  await change(initial, "revoke", 404, other, c2.id);
  const next = await change(initial, "reissue");
  await learner.send("welcome/preview", { token: tokenOf(initial) }, 410);
  await change(initial, "revoke", 409);
  const token = tokenOf(next);
  const preview = (await learner.send("welcome/preview", { token })).result;
  assert.deepEqual(Object.keys(preview).sort(), [
    "cohortName",
    "expiresAt",
    "kind",
    "nameHint",
  ]);
  assert.equal(preview.kind, "named");
  assert.equal(preview.cohortName, c1.label);
  assert(!JSON.stringify(preview).includes(name));
  const { rows } = await db.query(
    `SELECT body FROM c2t."OfficeFact" WHERE scope LIKE 'welcome:%'`,
  );
  assert(!JSON.stringify(rows).includes(token));
  const target = { token, email };
  await advanceCooldown();
  await learner.send("welcome/request", target);
  await learner.send("welcome/verify", { ...target, code, phone: "112" }, 422);
  await learner.send("welcome/verify", { ...target, code: "110000" }, 401);
  await client().send("welcome/verify", { ...target, code }, 401);
  await learner.send(
    "welcome/verify",
    { token, email: "other@example.test", code },
    401,
  );
  await advanceCooldown();
  const competitor = client();
  const rival = { token, email: "rival@example.test" };
  await competitor.send("welcome/request", rival);
  const claim = (
    await learner.send("welcome/verify", {
      ...target,
      code,
      phone: "081 234 5678",
      language: "zh",
    })
  ).result;
  assert.deepEqual(claim, { pendingReview: true });
  await competitor.send("welcome/verify", { ...rival, code }, 410);
  await learner.send("session", undefined, 401);
  assert.equal(await prisma.member.count(), originalCount);
  await advanceCooldown();
  const before = provider.outbox.length;
  await learner.request(email);
  await learner.verify(email, "member", 401);
  assert.equal(provider.outbox.length, before);
  assert.deepEqual(await waiting(), { count: 1 });
  const review = await find(next.id);
  assert.equal(review.status, "review");
  assert.equal(review.email, email);
  assert.equal(review.phone, "0812345678");
  assert(!JSON.stringify(review).includes(provider.accounts.get(email)));
  await change(review, "reissue", 409);
  await change(next, "approve", 409);
  const race = await Promise.all(
    [1, 2].map(() =>
      admin()(
        base + "/" + review.id + "/approve",
        { version: review.version },
        0,
      ),
    ),
  );
  assert.deepEqual(race.map((r) => r.status).sort(), [201, 409]);
  assert.deepEqual(await waiting(), { count: 0 });
  const enrolled = await find(next.id);
  assert.equal(enrolled.status, "accepted");
  assert(!enrolled.email && !enrolled.phone);
  await change(enrolled, "revoke", 409);
  assert.equal(await prisma.member.count(), originalCount + 1);
  await advanceCooldown();
  await learner.request(email);
  const welcome = (await learner.verify(email)).result;
  assert.equal(welcome.user, enrolled.enrollment);
  assert.equal(welcome.setupProfile, true);
  const profile = (
    await learner.send(
      "cohorts/" + c1.id + "/member-profile",
      undefined,
      200,
      undefined,
      enrolled.enrollment,
    )
  ).result;
  assert.equal(profile.displayName, name);
  assert.equal(profile.preferredLanguage, "zh");
  assert.deepEqual(profile.contactDetails, { email, phone: "0812345678" });
  await learner.send("logout", {});
  await advanceCooldown();
  await learner.request(email);
  assert(!(await learner.verify(email)).result.setupProfile);
  await learner.send("logout", {});
  await advanceCooldown();

  const reuse = await issue("Another name");
  const dup = { token: tokenOf(reuse), email };
  await learner.send("welcome/request", dup);
  await learner.send("welcome/verify", { ...dup, code }, 409);
  assert.equal((await find(reuse.id)).status, "pending");
  const replacement = { token: dup.token, email: "second-name@example.test" };
  await learner.send("welcome/request", replacement);
  await change(reuse, "revoke");
  await learner.send("welcome/verify", { ...replacement, code }, 410);
  const renewed = await change(await find(reuse.id), "reissue");
  const second = {
    token: tokenOf(renewed),
    email: "cancel-review@example.test",
  };
  await learner.send("welcome/request", second);
  await learner.send("welcome/verify", { ...second, code });
  const cancelled = await change(await find(reuse.id), "revoke");
  assert.equal(cancelled.status, "revoked");
  assert(!cancelled.email);
  await change(cancelled, "approve", 409);
  assert.equal(await prisma.member.count(), originalCount + 1);
  const expired = await issue("Late");
  await db.query(
    `UPDATE c2t."OfficeFact" SET body=jsonb_set(body,'{expiresAt}','"2001-01-01T00:00:00Z"') WHERE scope=$1 AND item=$2`,
    ["welcome:named:" + c1.id, expired.id],
  );
  await learner.send("welcome/preview", { token: tokenOf(expired) }, 410);
  assert.equal((await find(expired.id)).status, "expired");
  const limited = await issue("Limits");
  for (let i = 0; i < 7; i++)
    await client().send(
      "welcome/request",
      { token: tokenOf(limited), email: "test" + i + "@example.test" },
      i === 6 ? 429 : 201,
    );
  console.log(
    "Named invite: scoped, single use, no pre-approval access, OTP checks, approval race, private profile, rate limit, no account takeover",
  );
}
