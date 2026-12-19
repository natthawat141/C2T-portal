import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createPortalMockApi } from "./mock-api.mjs";
import { createCommunityMockMiddleware } from "./community.mjs";

async function fixture(t) {
  let clock = Date.parse("2026-12-14T12:00Z");
  const options = {
    now: () => clock,
    resolveMembership: (request) => ({
      status: "approved",
      memberId: request.headers.member,
      cohortLabel: request.headers.cohort ?? "01",
      groupIds:
        request.headers.group === "none"
          ? []
          : [request.headers.group ?? "group-a"],
    }),
  };
  const programme = createPortalMockApi(options);
  const community = createCommunityMockMiddleware(options);
  const server = createServer((req, res) =>
    community(req, res, () =>
      programme(req, res, () => res.writeHead(404).end()),
    ),
  );
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const root = `http://127.0.0.1:${server.address().port}/api/v1`;
  async function call(
    path,
    {
      member = "first",
      cohort,
      group,
      body,
      status = 200,
      method = body ? "PUT" : "GET",
    } = {},
  ) {
    const response = await fetch(root + path, {
      method,
      headers: {
        member,
        ...(cohort ? { cohort } : {}),
        ...(group ? { group } : {}),
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    assert.equal(response.status, status, JSON.stringify({ path, data }));
    return data;
  }
  return {
    call,
    advance: () => {
      clock += 7 * 86400000;
    },
  };
}

test("session and networking responses enforce timing, consent and member isolation", async (t) => {
  const { call } = await fixture(t);
  const pre = "/programme/sessions/programme-roundtable/question";
  const post = "/programme/sessions/founding-briefing/feedback";
  const network = "/community/events/executive-networking/feedback";
  await call("/programme/sessions/founding-briefing/question", { status: 404 });
  await call("/programme/sessions/programme-roundtable/feedback", {
    status: 404,
  });
  await call("/community/events/member-roundtable/feedback", { status: 404 });
  const question = {
    question: "Market entry?",
    anonymous: true,
    consent: true,
  };
  await call(pre, { body: { ...question, consent: false }, status: 400 });
  assert.deepEqual(await call(pre, { body: question }), question);
  assert.equal(await call(pre, { member: "other" }), null);
  const body = { rating: 4, comment: "Follow-up", contactRequested: true };
  for (const path of [post, network]) {
    await call(path, {
      body: { ...body, rating: 6 },
      status: path === post ? 400 : 422,
    });
    assert.deepEqual(await call(path, { body }), body);
    assert.deepEqual(await call(path, { body }), body);
    await call(path, { body: { ...body, rating: 1 }, status: 409 });
    assert.equal(await call(path, { member: "other" }), null);
  }
  for (const member of ["first", "other"]) {
    const sent = member === "first";
    const sessions = await call("/programme/sessions", { member });
    const events = await call("/community/events", { member });
    assert.equal(
      sessions.find((row) => row.id === "programme-roundtable")
        .questionSubmitted,
      sent,
    );
    assert.equal(
      sessions.find((row) => row.id === "founding-briefing").feedbackSubmitted,
      sent,
    );
    assert.equal(
      events.find((row) => row.id === "executive-networking").feedbackSubmitted,
      sent,
    );
    assert.equal(
      (await call("/programme/sessions/programme-roundtable", { member }))
        .questionSubmitted,
      sent,
    );
  }
});

test("rankings identify the member group and provide dated, reconcilable points", async (t) => {
  const { call } = await fixture(t);
  const group = await call("/community/group");
  assert.equal(group.rankingStatus, "published");
  const ids = group.leaderboard.map((entry) => entry.groupId);
  assert.equal(new Set(ids).size, ids.length);
  const own = group.leaderboard.find((entry) => entry.groupId === group.id);
  assert.equal(
    own.score,
    group.history.reduce((n, row) => n + row.delta, 0),
  );
  assert.ok(
    group.history.every(
      (entry) =>
        Date.parse(entry.occurredAt) <= Date.parse(group.rankingUpdatedAt),
    ),
  );
  assert.equal(await call("/community/group", { group: "none" }), null);
});

test("weekly response accepts a rating alone and locks drafts at the deadline", async (t) => {
  const { call, advance } = await fixture(t);
  const path = "/programme/sessions/founding-briefing/reflection";
  const body = {
    learning: "",
    support: "",
    rating: 4,
    questions: "",
    improvement: "",
    contactRequested: false,
    status: "submitted",
  };
  assert.deepEqual(await call(path, { body }), body);
  advance();
  assert.deepEqual(await call(path, { body }), body);
  await call(path, {
    body: { ...body, status: "draft" },
    member: "other",
    status: 409,
  });
});

test("group event is visible within the member group only, with independent RSVP", async (t) => {
  const { call } = await fixture(t);
  const path = "/community/events";
  const body = {
    title: "Dinner",
    venue: "Bangkok",
    description: "Group",
    startsAt: "2026-12-15T18:00:00+07:00",
    endsAt: "2026-12-15T21:00:00+07:00",
  };
  await call(path, {
    method: "POST",
    body: { ...body, endsAt: body.startsAt },
    status: 422,
  });
  await call(path, { method: "POST", body, group: "none", status: 403 });
  const event = await call(path, { method: "POST", body, status: 201 });
  assert.equal(event.category, "group");
  const detail = path + "/" + event.id;
  await call(detail, { member: "outsider", cohort: "02", status: 404 });
  await call(detail, { member: "outsider", group: "group-b", status: 404 });
  assert.equal(
    (await call(detail + "/rsvp", { body: { status: "going" } })).rsvp,
    "going",
  );
  assert.equal((await call(detail, { member: "other" })).rsvp, null);
  assert.equal(
    (await call(detail + "/rsvp", { body: { status: "not_going" } })).rsvp,
    "not_going",
  );
});
