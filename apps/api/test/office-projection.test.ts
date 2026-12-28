import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { createHash, randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Request } from "express";
import { migrateTestDatabase } from "./migrate.js";
import { Database } from "../src/database/database.module.js";
import { OfficeController } from "../src/admin/office/office.controller.js";
import type { Tx } from "../src/admin/policy.js";
import { courseIndex } from "../src/admin/office/course-index.js";
import {
  Facts,
  courseDefaults,
  installExtension,
} from "../src/admin/office/facts.js";
import { reconcileRequests } from "../src/admin/office/follow-ups.js";
import { historicalResponses, readPolls } from "../src/admin/office/polls.js";

const directory = mkdtempSync(join(tmpdir(), "c2t-office-projection-"));
process.env.DATABASE_URL = "file:" + join(directory, "test.db");
delete process.env.C2T_POSTGRES_URL;
delete process.env.C2T_OFFICE_REVIEW;
const db = new Database();
const controller = new OfficeController(db);
const token = randomUUID();
const req = {
  headers: { cookie: "__Secure-c2t-office=" + token },
  get: () => undefined,
} as unknown as Request;
before(async () => {
  migrateTestDatabase();
  await installExtension(db);
  await db.cohort.createMany({
    data: [1, 2, 3].map((number) => ({
      id: "c" + number,
      label: "Test " + number,
      number,
    })),
  });
  await db.administrator.create({
    data: {
      id: "owner",
      contact: "owner@c2t.test",
      sessions: {
        create: {
          tokenHash: createHash("sha256").update(token).digest("hex"),
          expiresAt: new Date(Date.now() + 3600000),
        },
      },
    },
  });
  const system = await Facts.load(db, "system");
  system.set("trust", "owner", { role: "X" });
  await system.save(db, false);
});
after(async () => {
  await db.$disconnect();
  rmSync(directory, { recursive: true, force: true });
});

test("a snapshot reconciles stale callbacks without writing or invalidating a command, replay writes once", async () => {
  const facts = await Facts.load(db, "c1");
  facts.set("follow", "old", {
    id: "old",
    person: "removed",
    ref: "missing",
    source: "callback",
    state: "pending",
    history: [],
    version: 1,
  });
  await facts.save(db);
  const page = await controller.view("c1", req, "root:c1");
  const persisted = await Facts.load(db, "c1");
  assert.equal(page.version, 1);
  assert.equal(persisted.version, 1);
  assert.equal(
    persisted.get<{ state: string }>("follow", "old")?.state,
    "pending",
  );
  const body = {
    version: page.version,
    request: randomUUID(),
    data: { features: ["scores"] },
  };
  const write = () =>
    controller.command("c1", "course.features", req, "root:c1", body);
  assert.equal((await write()).version, 2);
  const duplicate = await write();
  assert("duplicate" in duplicate && duplicate.duplicate);
  assert.equal(duplicate.version, 2);
  const result = await Facts.load(db, "c1");
  assert.equal(result.version, 2);
  assert.equal(
    result.get<{ state: string }>("follow", "old")?.state,
    "cancelled",
  );
  assert.equal(result.list("receipt").length, 0);
  assert.equal(
    await db.staffAction.count({ where: { action: "course.features" } }),
    1,
  );
});
test("batch reader isolates grants, current facts, network and individual answers", async () => {
  const other = await Facts.load(db, "c2");
  other.set("cohort", "main", { ...courseDefaults, capacity: 130 });
  other.set("person", "p", { company: "example" });
  other.set("poll", "r", {
    id: "r",
    event: "e",
    status: "closed",
    recipients: 4,
  });
  other.set("pollAnswer", "a", { round: "r", text: "not needed for totals" });
  other.set("event", "cancelled", { state: "cancelled" });
  other.set("poll", "z", {
    id: "z",
    event: "cancelled",
    status: "closed",
    recipients: 20,
  });
  other.set("log", "private", { body: "not needed" });
  await other.save(db);
  const grants = [{ cohort: "c1" }, { cohort: "c2" }, { cohort: "c2" }];
  const desk = await courseIndex(db, grants);
  assert.equal(desk.courses.size, 2);
  assert.equal(desk.courses.get("c2")?.capacity, 130);
  assert.equal(desk.courses.get("c2")?.version, 1);
  assert(!desk.otherCohorts.has("c3"));
  assert.equal(desk.otherCohorts.get("c2")?.list("person").length, 0);
  const current = await Facts.load(db, "c1");
  current.set("cohort", "main", { ...courseDefaults, capacity: 140 });
  const report = await courseIndex(db, grants, {
    current,
    history: true,
    network: true,
  });
  assert.equal(report.courses.get("c1")?.capacity, 140);
  assert(!report.otherCohorts.has("c1"));
  const history = report.otherCohorts.get("c2")!;
  assert.deepEqual(history.list("person"), [{ company: "example" }]);
  assert.deepEqual(history.list("pollAnswer"), [{ round: "r" }]);
  assert.deepEqual(history.list("log"), []);
  assert.deepEqual(
    historicalResponses(history, [
      {
        id: "legacy",
        round: {
          state: "closed",
          closesAt: new Date(),
          eligibleIds: '["a","b"]',
          replies: [{ enrollmentId: "b" }, { enrollmentId: "not-eligible" }],
        },
      },
    ]),
    { sent: 6, completed: 2 },
  );
});

test("draft audience previews use one roster query across rounds and never mutate stored drafts", async () => {
  const f = await Facts.load(db, "c3");
  await db.enrollment.create({
    data: {
      id: "e",
      status: "approved",
      cohort: { connect: { id: "c3" } },
      member: { create: { displayName: "Example" } },
    },
  });
  for (let i = 0; i < 30; i++)
    f.set("poll", "r" + i, {
      id: "r" + i,
      event: "event",
      status: "draft",
      deadline: "2030-01-01",
      audience: "all",
    });
  let reads = 0;
  const tx = db.$extends({
    query: {
      enrollment: {
        findMany({ args, query }) {
          reads++;
          return query(args);
        },
      },
    },
  }) as unknown as Tx;
  const forms = await readPolls({ tx, f, cohort: "c3" });
  assert.equal(forms.length, 30);
  assert(forms.every((form) => form.plannedCount === 1));
  assert.equal(reads, 1);
  assert(f.list<object>("poll").every((form) => !("plannedCount" in form)));
});

test("team facts stay out of ordinary loads and match the participant, cohort and requested ids", async () => {
  const me = "root:c3:owner",
    other = "root:c3:other";
  const seed = await Facts.load(db, "c3");
  const unrelated = { from: "staff", to: other };
  for (const kind of ["internalMessage", "internalJob"]) {
    seed.set(kind, "incoming", { from: other, to: me });
    seed.set(kind, "outgoing", { from: me, to: other });
    seed.set(kind, "hidden", unrelated);
  }
  await seed.save(db, false);
  const second = await Facts.load(db, "c2");
  second.set("internalMessage", "outside", { from: other, to: me });
  await second.save(db, false);

  const snapshot = await Facts.load(db, "c3");
  assert.deepEqual(snapshot.list("internalMessage"), []);
  assert.deepEqual(snapshot.list("internalJob"), []);
  await snapshot.loadTeam(db, me);
  for (const kind of ["internalMessage", "internalJob"]) {
    assert.equal(snapshot.list(kind).length, 2);
    assert(snapshot.get(kind, "incoming"));
    assert(snapshot.get(kind, "outgoing"));
    assert(!snapshot.get(kind, "hidden"));
    assert(!snapshot.get(kind, "outside"));
  }
  const command = await Facts.load(db, "c3");
  await command.loadTeam(db, me, "internalMessage", ["incoming", "hidden"]);
  assert.deepEqual(command.list("internalMessage"), [{ from: other, to: me }]);
  assert.deepEqual(command.list("internalJob"), []);
});

test("expired survey projections and the next command agree on the closure timestamp", async () => {
  const cohort = "c4";
  await db.cohort.create({ data: { id: cohort, label: "Test 4", number: 4 } });
  const seed = await Facts.load(db, cohort);
  const deadline = new Date(Date.now() - 60000).toISOString();
  for (const id of ["expired", "manual"]) {
    seed.set("poll", id, {
      id,
      event: "e",
      status: id === "expired" ? "open" : "closed",
      eligible: ["student"],
      publishedAt: "2020-01-01",
      deadline,
    });
    seed.set("follow", id, {
      id,
      source: "survey",
      person: "student",
      ref: id,
      state: "pending",
      version: 1,
      history: [],
    });
  }
  await seed.save(db);
  function checkTimes(f: Facts) {
    const row = f.get<{
      ended: string;
      updated: string;
      history: { at: string }[];
    }>("follow", "expired");
    assert.equal(row?.ended, deadline);
    assert.equal(row?.updated, deadline);
    assert.equal(row?.history[0]?.at, deadline);
    assert.notEqual(
      f.get<{ ended: string }>("follow", "manual")?.ended,
      deadline,
    );
  }
  for (let i = 0; i < 2; i++) {
    const f = await Facts.load(db, cohort);
    assert(await reconcileRequests({ tx: db, f, cohort }));
    checkTimes(f);
  }
  await controller.command(cohort, "course.features", req, "root:c4", {
    version: seed.version,
    request: randomUUID(),
    data: { features: ["scores"] },
  });
  checkTimes(await Facts.load(db, cohort));
});
