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

const folder = mkdtempSync(join(tmpdir(), "c2t-classroom-"));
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
  url = (await app.getUrl()) + "/api/v1/admin/cohorts/";
  db = app.get(Database);
  for (const id of ["first", "second"])
    await db.cohort.create({ data: { id, label: id } });
  for (const role of ["P", "L", "D", "R", "B", "S"] as const) {
    await db.administrator.create({
      data: {
        contact: role + "@c2t.test",
        grants: {
          create: {
            role,
            cohortId: role === "S" ? null : "first",
            team: role === "R" ? "ops" : null,
            state: "active",
            reason: "test",
          },
        },
        sessions: {
          create: {
            tokenHash: sessionHash(role),
            expiresAt: new Date(Date.now() + 120000),
          },
        },
      },
    });
  }
  for (const id of ["one", "two", "other", "pending"]) {
    await db.enrollment.create({
      data: {
        id,
        cohort: { connect: { id: id === "other" ? "second" : "first" } },
        status: id === "pending" ? "pending" : "approved",
        team: "ops",
        member: { create: { displayName: id } },
      },
    });
  }
  for (const id of ["published", "private", "outside"]) {
    await db.programmeSession.create({
      data: {
        id,
        cohortId: id === "outside" ? "second" : "first",
        publishedAt: id === "private" ? null : new Date(),
        title: id,
        description: "test",
        venue: "test",
        startsAt: new Date(),
        endsAt: new Date(Date.now() + 60000),
      },
    });
  }
});
after(async () => {
  await app?.close();
  rmSync(folder, { recursive: true, force: true });
});

async function request(
  role: string,
  suffix = "",
  body?: unknown,
  status = body ? 201 : 200,
  cohort = "first",
) {
  const method = suffix.startsWith("/groups/")
    ? "PATCH"
    : body
      ? "POST"
      : "GET";
  const r = await fetch(url + cohort + "/classroom" + suffix, {
    method,
    headers: {
      "Content-Type": "application/json",
      cookie: "c2t-admin-session=" + role,
    },
    body: JSON.stringify(body),
  });
  assert.equal(
    r.status,
    status,
    role + " " + method + " " + suffix + " got " + r.status,
  );
  return r.json();
}
test("Classroom access is bound to active cohort grants. Directors only read.", async () => {
  await request("L", "", undefined, 403, "second");
  for (const role of ["R", "S", "B"]) await request(role, "", undefined, 403);
  for (const role of ["D", "R", "S", "B"]) {
    await request(role, "/groups", { names: ["Denied"] }, 403);
    await request(
      role,
      "/attendance",
      {
        sessionId: "published",
        rows: [{ enrollmentId: "one", version: 0, status: "present" }],
      },
      403,
    );
  }
  await request("D");
});
test("Ten groups, case-insensitive duplicates, atomic moves, unassignment, no operational team change", async () => {
  const names = Array.from({ length: 10 }, (_, i) => "Group " + (i + 1));
  const groups = await request("L", "/groups", { names });
  assert.equal(groups.length, 10);
  await request("P", "/groups", { names: ["  group   1  "] }, 409);
  await request("L", "/groups", { names: ["A", "a"] }, 409);
  await request("P", "/groups", { names: [" "] }, 422);
  const [a, b] = groups;
  await request("P", "/groups/" + a.id, { name: "Emerald", version: 1 }, 200);
  await request("L", "/groups/" + a.id, { name: "Gold", version: 1 }, 409);
  const external = await db.cohortGroup.create({
    data: { cohortId: "second", name: "Other", nameKey: "other" },
  });
  const row = (enrollmentId: string, groupId: string | null, version = 0) => ({
    enrollmentId,
    groupId,
    version,
  });
  const place = (rows: ReturnType<typeof row>[], status = 201, role = "P") =>
    request(role, "/placements", { rows }, status);
  await place([row("one", a.id)], 403, "D");
  await place([row("other", a.id)], 403);
  await place([row("pending", a.id)], 403);
  await place([row("one", external.id)], 403);
  await place([row("one", a.id), row("one", b.id)], 403);
  await place([row("one", a.id), row("two", b.id)]);
  await place([row("one", b.id, 1), row("two", a.id, 0)], 409, "L");
  assert.equal(
    (
      await db.classPlacement.findUniqueOrThrow({
        where: { enrollmentId: "one" },
      })
    ).groupId,
    a.id,
  );
  await place([row("one", b.id, 1), row("two", null, 1)], 201, "L");
  const saved = await request("D");
  assert.equal(saved.groups.length, 10);
  assert.equal(saved.placements.length, 2);
  assert.deepEqual(
    saved.placements.find(
      (p: { enrollmentId: string }) => p.enrollmentId === "two",
    ),
    row("two", null, 2),
  );
  assert.equal(
    (await db.enrollment.findUniqueOrThrow({ where: { id: "one" } })).team,
    "ops",
  );
  assert.equal(
    await db.staffAction.count({ where: { permission: "GRP03" } }),
    4,
  );
});
test("Live attendance accepts approved learners in published sessions and guards against stale writes", async () => {
  const mark = (enrollmentId: string, status: string, version = 0) => ({
    enrollmentId,
    status,
    version,
  });
  const record = (
    sessionId: string,
    rows: ReturnType<typeof mark>[],
    status = 201,
    role = "L",
  ) => request(role, "/attendance", { sessionId, rows }, status);
  for (const id of ["private", "outside"])
    await record(id, [mark("one", "late")], 403);
  await record("published", [mark("one", "confirmed")], 422);
  await record("published", [mark("pending", "present")], 403);
  await record("published", [mark("other", "present")], 403);
  await record("published", [mark("one", "present"), mark("two", "absent")]);
  await record(
    "published",
    [mark("one", "late", 1), mark("two", "excused", 1)],
    201,
    "P",
  );
  await record("published", [mark("two", "present", 1)], 409);
  const result = await request("D");
  assert.equal(result.attendance.length, 2);
  assert.deepEqual(
    result.attendance.find(
      (r: { enrollmentId: string }) => r.enrollmentId === "one",
    ),
    { sessionId: "published", ...mark("one", "late", 2) },
  );
  assert.equal(
    await db.staffAction.count({ where: { permission: "ATT03" } }),
    4,
  );
  assert.equal(await db.supportCall.count(), 0);
  await db.programmeSession.update({
    where: { id: "published" },
    data: { publishedAt: null },
  });
  assert.deepEqual((await request("D")).attendance, []);
});
