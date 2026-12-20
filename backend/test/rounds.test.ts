import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { createApp } from "../src/application.js";
import { Database } from "../src/database/database.module.js";
import { sessionHash } from "../src/access/session.guard.js";

const folder = mkdtempSync(join(tmpdir(), "c2t-rounds-"));
process.env.DATABASE_URL = "file:" + join(folder, "test.db");
process.env.NODE_ENV = "development";
process.env.C2T_OTP_DELIVERY = "local";
let app: INestApplication;
let url: string;
let db: Database;
before(async () => {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  url = (await app.getUrl()) + "/api/v1";
  db = app.get(Database);
  const now = Date.now();
  const expiresAt = new Date(now + 120000);
  for (const id of ["first", "second"])
    await db.cohort.create({ data: { id, label: id } });
  for (const role of ["L", "D", "P", "B"] as const) {
    await db.administrator.create({
      data: {
        contact: role + "@c2t.test",
        sessions: { create: { tokenHash: sessionHash(role), expiresAt } },
        grants: {
          create: { role, cohortId: "first", state: "active", reason: "test" },
        },
      },
    });
  }
  for (const id of ["one", "two", "other"]) {
    await db.enrollment.create({
      data: {
        id,
        status: "approved",
        cohort: { connect: { id: id === "other" ? "second" : "first" } },
        member: { create: { displayName: id } },
        logins: { create: { tokenHash: sessionHash(id), expiresAt } },
      },
    });
  }
  for (const id of ["prior", "private", "future", "other", "timeout"]) {
    await db.programmeSession.create({
      data: {
        id,
        title: id,
        description: "test",
        venue: "test",
        cohortId: id === "other" ? "second" : "first",
        publishedAt: id === "private" ? null : new Date(now - 10000),
        startsAt: new Date(now - 5000),
        endsAt: new Date(now + (id === "future" ? 60000 : -1000)),
      },
    });
  }
});
after(async () => {
  await app?.close();
  rmSync(folder, { recursive: true, force: true });
});
const admin = "/admin/cohorts/first/rounds";
const list = "/programme/sessions";
const detail = list + "/prior";
const form = detail + "/reflection";
const opens = {
  action: "open",
  version: 0,
  closesAt: new Date(Date.now() + 120000).toISOString(),
};
const answer = {
  status: "draft",
  learning: "private note",
  support: "",
  contactRequested: false,
};
async function api(who: string, path: string, status: number, body?: unknown) {
  const staff = path.startsWith("/admin");
  const response = await fetch(url + path, {
    method: body ? (staff ? "POST" : "PUT") : "GET",
    headers: {
      cookie: (staff ? "c2t-admin-session=" : "cuw-session=") + who,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert.equal(
    response.status,
    status,
    who + " " + path + " got " + response.status,
  );
  return response.json();
}
test("Only staff with cohort authority may open weekly evaluations after published classes", async () => {
  assert.equal((await api("one", detail, 200)).reflectionStatus, undefined);
  await api("one", form, 404);
  await api("B", admin, 403);
  await api("D", admin + "/prior", 403, opens);
  await api("L", "/admin/cohorts/second/rounds", 403);
  for (const s of ["private", "future", "other"])
    await api("L", admin + "/" + s, 404, opens);
  await api("P", admin + "/prior", 422, {
    ...opens,
    closesAt: new Date(0).toISOString(),
  });
});
test("Members own their drafts and submissions. Pausing and closure remove pending prompts, aggregates omit answers.", async () => {
  const path = admin + "/prior";
  await api("L", path, 201, opens);
  await api("L", path, 409, opens);
  await api("other", form, 404);
  assert.equal(await api("one", form, 200), null);
  await api("one", form, 422, { ...answer, rating: 6 });
  await api("one", form, 422, {
    ...answer,
    learning: " ",
    status: "submitted",
  });
  await api("one", form, 200, answer);
  assert.equal((await api("one", detail, 200)).reflectionStatus, "draft");
  assert.equal((await api("two", detail, 200)).reflectionStatus, "pending");
  assert.equal(await api("two", form, 200), null);
  assert.equal((await api("D", admin, 200)).rounds[0].submitted, 0);
  await api("P", path, 201, { action: "pause", version: 1 });
  assert.equal((await api("one", detail, 200)).reflectionStatus, undefined);
  assert.equal((await api("one", form, 409, answer)).code, "reflection_closed");
  await api("L", path, 409, { action: "resume", version: 1 });
  await api("L", path, 201, { action: "resume", version: 2 });
  assert.equal((await api("one", form, 200)).learning, answer.learning);
  const submitted = { ...answer, status: "submitted" };
  await api("one", form, 200, submitted);
  const summary = await api("D", admin, 200);
  assert.equal(summary.eligible, 2);
  assert.equal(summary.rounds[0].submitted, 1);
  assert.deepEqual(Object.keys(summary.rounds[0]).sort(), [
    "closesAt",
    "eligible",
    "legacy",
    "sessionId",
    "state",
    "submitted",
    "version",
  ]);
  await api("L", path, 201, { action: "close", version: 3 });
  await api("L", path, 409, { action: "resume", version: 4 });
  await api("one", form, 200, submitted);
  await api("one", form, 409, answer);
  await api("two", form, 409, submitted);
  const sessions = await api("one", list, 200);
  assert.equal(
    sessions.find((s: { id: string }) => s.id === "prior").reflectionStatus,
    "submitted",
  );
  assert.ok(!JSON.stringify(sessions).includes(answer.learning));
  assert.equal((await api("two", detail, 200)).reflectionStatus, undefined);
  assert.equal(
    await db.staffAction.count({ where: { permission: "FBK03" } }),
    4,
  );
});
test("Deadline enforcement does not rely on a scheduled worker", async () => {
  await api("P", admin + "/timeout", 201, opens);
  await db.reflectionRound.update({
    where: { sessionId: "timeout" },
    data: { closesAt: new Date(0) },
  });
  const session = list + "/timeout";
  assert.equal((await api("one", session, 200)).reflectionStatus, undefined);
  assert.equal(
    (await api("one", session + "/reflection", 409, answer)).code,
    "reflection_closed",
  );
});

test("Closed counts survive admissions and suspensions; late members cannot answer", async () => {
  await db.enrollment.create({
    data: {
      id: "late",
      cohort: { connect: { id: "first" } },
      status: "approved",
      member: { create: { displayName: "late" } },
      logins: {
        create: {
          tokenHash: sessionHash("late"),
          expiresAt: new Date(Date.now() + 90000),
        },
      },
    },
  });
  await api("late", form, 404);
  assert.equal((await api("late", detail, 200)).reflectionStatus, undefined);
  await db.enrollment.update({
    where: { id: "one" },
    data: { status: "suspended" },
  });
  const prior = (await api("D", admin, 200)).rounds.find(
    (r: { sessionId: string }) => r.sessionId === "prior",
  );
  assert.equal(prior.submitted, 1);
  assert.equal(prior.eligible, 2);
  assert.equal(prior.ratings, undefined);
  const untouched = await db.sessionRoster.findUniqueOrThrow({
    where: { sessionId: "timeout" },
  });
  assert.deepEqual(JSON.parse(untouched.enrollmentIds).sort(), ["one", "two"]);
});
test("Only closed rounds with five numeric votes release an aggregate", async () => {
  const sessionId = "aggregate";
  const now = Date.now();
  for (let i = 0; i < 5; i++) {
    const id = "rate" + i;
    await db.enrollment.create({
      data: {
        id,
        cohort: { connect: { id: "first" } },
        status: "approved",
        member: { create: { displayName: id } },
        logins: {
          create: {
            tokenHash: sessionHash(id),
            expiresAt: new Date(now + 120000),
          },
        },
      },
    });
  }
  await db.programmeSession.create({
    data: {
      id: sessionId,
      title: "Aggregate",
      description: "test",
      venue: "test",
      cohortId: "first",
      publishedAt: new Date(now - 10000),
      startsAt: new Date(now - 5000),
      endsAt: new Date(now - 1000),
    },
  });
  await api("L", admin + "/" + sessionId, 201, opens);
  for (let i = 0; i < 5; i++)
    await api("rate" + i, list + "/" + sessionId + "/reflection", 200, {
      ...answer,
      rating: i + 1,
      status: "submitted",
    });
  const report = async () =>
    (await api("D", admin, 200)).rounds.find(
      (r: { sessionId: string }) => r.sessionId === sessionId,
    );
  assert.equal((await report()).ratings, undefined);
  await api("L", admin + "/" + sessionId, 201, { action: "close", version: 1 });
  const result = await report();
  assert.deepEqual(result.ratings, { count: 5, average: 3 });
  assert.ok(!JSON.stringify(result).includes(answer.learning));
});
