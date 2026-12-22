import assert from "node:assert/strict";
import { createServer } from "node:http";
import { test } from "node:test";
import { createAccessMockMiddleware } from "./accessMock.mjs";
import { createCommunityMockMiddleware } from "./community.mjs";

const card = "/community/membership-card";
const members = "/community/members";
const profile = "/community/profile";
const completion = "/onboarding/complete";

function draft(displayName) {
  return {
    step: "review",
    displayName,
    birthDate: "1983-06-12",
    gender: "unspecified",
    genderSelfText: "",
    preferredLanguage: "en",
    career: "executive",
    location: "Private location",
    organization: "Private business",
    position: "Director",
    industry: "",
    interestsTopics: "",
    networkingGoals: "",
    profileBio: "Private bio",
    visibility: "members_only",
    updatedAt: new Date().toISOString(),
  };
}

async function fixture(t) {
  const access = createAccessMockMiddleware();
  const community = createCommunityMockMiddleware(access);
  const server = createServer((req, res) =>
    access.middleware(req, res, () =>
      community(req, res, () => res.writeHead(404).end()),
    ),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/api/v1`;

  return async (contact) => {
    let cookie = "";
    async function api(
      path,
      body,
      method = body ? "POST" : "GET",
      status = 200,
    ) {
      const response = await fetch(root + path, {
        method,
        headers: { cookie, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      assert.equal(response.status, status, method + " " + path);
      if (status !== 204) return response.json();
    }
    const { contact: normalized } = await api("/auth/otp/request", { contact });
    const result = await api("/auth/otp/verify", {
      contact: normalized,
      code: "123456",
    });
    assert.equal(result.ok, true);
    const change = (id, action, status = 204) =>
      api(`${members}/${id}/relationship`, { action }, "PUT", status);
    return { api, id: result.profile?.memberId, change };
  };
}

function assertNoCard(value) {
  assert.doesNotMatch(JSON.stringify(value), /"(studentCard|studentId)":/);
}

test("Only first successful registrations consume a cohort number, in completion order", async (t) => {
  const login = await fixture(t);
  const first = await login("savefail@demo.test");
  const second = await login("second@demo.test");
  const staff = await login("care@demo.test");
  await staff.api(completion, draft("Staff"));
  assert.deepEqual(await staff.api(card), { status: "not_eligible" });
  for (const status of ["pending", "none", "suspended"]) {
    const { api } = await login(status + "@demo.test");
    await api(completion, draft(status), "POST", 403);
    await api(card, undefined, "GET", 403);
  }

  const input = draft("First login");
  await first.api("/onboarding/draft", input, "PUT", 204);
  await first.api(completion, draft(""), "POST", 422);
  assert.equal((await first.api(completion, input)).ok, false);
  assert.deepEqual(await first.api(card), { status: "not_eligible" });
  assertNoCard(await first.api(members + "/wang-li"));

  const completed = await second.api(completion, draft("Second login"));
  const retries = await Promise.all([
    first.api(completion, input),
    first.api(completion, input),
  ]);
  assert.equal(retries[0].ok, true);
  assert.deepEqual(retries[0], retries[1]);
  assert.deepEqual(await second.api(completion, draft("New")), completed);

  // Reverse view order. Wang Li already holds the first number in cohort 01.
  assert.equal((await first.api(card)).studentId, "01-0003");
  const own = await second.api(card);
  assert.equal(own.status, "active");
  assert.equal(own.studentId, "01-0002");
  assert.notEqual(own.studentId, own.membershipNumber);
  assert.notEqual(own.studentId, own.cardNumber);
  assert.deepEqual((await second.api(members + "/wang-li")).studentCard, {
    displayName: "Wang Li",
    studentId: "01-0001",
  });
  await second.change("lin-mei", "accept");
  assert.equal(
    (await second.api(members + "/lin-mei")).studentCard.studentId,
    "02-0002",
  );

  await second.api("/session", undefined, "DELETE", 204);
  const again = await login("SECOND@demo.test");
  assert.deepEqual(await again.api(card), own);
  const third = await login("third@demo.test");
  await third.api(completion, draft("Third"));
  assert.equal((await third.api(card)).studentId, "01-0004");
});

test("Contact details stay private, editable and separate from login", async (t) => {
  const login = await fixture(t);
  const owner = await login("owner@demo.test");
  const viewer = await login("viewer@demo.test");
  const contacts = {
    phone: "+66 80 000 0000",
    email: "extra@example.test",
    lineId: "tester",
    wechatId: "test_1",
  };
  const incomplete = { ...draft("Owner"), contactDetails: { email: "half@" } };
  await owner.api("/onboarding/draft", incomplete, "PUT", 204);
  assert.deepEqual(
    (await owner.api("/onboarding/draft")).contactDetails,
    incomplete.contactDetails,
  );
  await owner.api(completion, incomplete, "POST", 422);
  await owner.api(completion, { ...draft("Owner"), contactDetails: contacts });
  await viewer.api(completion, draft("Viewer"));
  await viewer.change(owner.id, "request");
  await owner.change(viewer.id, "accept");
  const saved = await owner.api(profile);
  assert.deepEqual(saved.contactDetails, contacts);
  for (const path of [members, members + "/" + owner.id]) {
    assert.doesNotMatch(
      JSON.stringify(await viewer.api(path)),
      /contactDetails|extra@example/,
    );
  }
  await owner.api(
    profile,
    { ...saved, contactDetails: { phone: "123" } },
    "PUT",
    422,
  );
  await owner.api(profile, { ...saved, contactDetails: {} }, "PUT");
  assert.deepEqual((await owner.api(profile)).contactDetails, {});
  assert.equal((await login("owner@demo.test")).id, owner.id);
});

test("Only enrolled friends can read a shared student card on the individual profile", async (t) => {
  const login = await fixture(t);
  const a = await login("a@demo.test");
  const b = await login("b@demo.test");
  const c = await login("c@demo.test");
  await a.api(completion, draft("Alex"));
  await b.api(completion, draft("Bill"));
  await c.api(completion, draft("Cary"));
  const pathA = members + "/" + a.id;
  const pathB = members + "/" + b.id;
  assertNoCard(await a.api(pathB));
  await a.change(b.id, "request");
  assertNoCard(await a.api(pathB));
  assertNoCard(await b.api(pathA));
  await b.change(a.id, "accept");
  const alex = { displayName: "Alex", studentId: "01-0002" };
  const bill = { displayName: "Bill", studentId: "01-0003" };
  assert.deepEqual((await a.api(pathB)).studentCard, bill);
  assert.deepEqual((await b.api(pathA)).studentCard, alex);
  assertNoCard(await c.api(pathB));
  for (const path of [
    members,
    "/community/group",
    "/community/feed",
    profile,
    "/session",
  ])
    assertNoCard(await a.api(path));

  const saved = await b.api(profile);
  await b.api(profile, { ...saved, visibility: "hidden" }, "PUT");
  assertNoCard(await a.api(pathB));
  assert.equal((await b.api(card)).studentId, bill.studentId);
  assert.equal((await b.api(card)).cardAudience, "hidden");
  await b.api(
    profile,
    { ...saved, displayName: "New name", studentId: "01-9999" },
    "PUT",
  );
  assert.deepEqual((await a.api(pathB)).studentCard, {
    ...bill,
    displayName: "New name",
  });

  assert.equal((await b.api(card)).cardAudience, "friends");
  await a.change(b.id, "unfriend");
  assertNoCard(await a.api(pathB));
  assertNoCard(await b.api(pathA));
  await a.change(b.id, "unfriend", 409);
  await b.change(a.id, "request");
  await a.change(b.id, "accept");
  assert.deepEqual((await b.api(pathA)).studentCard, alex);
  await a.change(b.id, "block");
  assertNoCard(await a.api(pathB));
  await b.api(pathA, undefined, "GET", 404);
  await a.change(b.id, "unblock");
  assertNoCard(await a.api(pathB));
  assertNoCard(await b.api(pathA));
});
