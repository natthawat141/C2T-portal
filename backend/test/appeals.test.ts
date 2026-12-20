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
const folder = mkdtempSync(join(tmpdir(), "c2t-appeals-"));
process.env.DATABASE_URL = "file:" + join(folder, "test.db");
process.env.NODE_ENV = "development";
let app: INestApplication;
let db: Database;
let base: string;
before(async () => {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  base = (await app.getUrl()) + "/api/v1";
  db = app.get(Database);
  for (const id of ["a", "b"])
    await db.cohort.create({ data: { id, label: id } });
  for (const [id, cohort] of [
    ["one", "a"],
    ["two", "a"],
    ["other", "b"],
  ] as const)
    await db.enrollment.create({
      data: {
        id,
        cohort: { connect: { id: cohort } },
        status: "approved",
        member: { create: { displayName: id } },
        logins: {
          create: {
            tokenHash: sessionHash(id),
            expiresAt: new Date(Date.now() + 120000),
          },
        },
      },
    });
  for (const [id, cohort] of [
    ["director", "a"],
    ["other-director", "b"],
    ["support", "a"],
  ] as const)
    await db.administrator.create({
      data: {
        id,
        contact: `${id}@test.local`,
        grants: {
          create: {
            role: id === "support" ? "L" : "D",
            cohortId: cohort,
            state: "active",
            reason: "test",
          },
        },
        sessions: {
          create: {
            tokenHash: sessionHash(id),
            expiresAt: new Date(Date.now() + 120000),
          },
        },
      },
    });
  await db.programmeSession.create({
    data: {
      id: "class",
      cohortId: "a",
      title: "Class",
      description: "",
      venue: "Room",
      startsAt: new Date(Date.now() - 120000),
      endsAt: new Date(Date.now() - 60000),
      publishedAt: new Date(Date.now() - 120000),
    },
  });
  await db.classMark.create({
    data: {
      enrollmentId: "one",
      sessionId: "class",
      points: 70,
      published: true,
    },
  });
});
after(async () => {
  await app?.close();
  rmSync(folder, { recursive: true, force: true });
});
async function request(
  who: string,
  path: string,
  method = "GET",
  body?: unknown,
) {
  return fetch(base + path, {
    method,
    headers: {
      "Content-Type": "application/json",
      cookie: `${["one", "two", "other"].includes(who) ? "cuw-session" : "c2t-admin-session"}=${who}`,
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}
test("appeals are bound to published ended marks and director cohort; stale versions fail", async () => {
  const memberPath = "/programme/sessions/class/appeals";
  assert.equal((await request("two", memberPath)).status, 403);
  assert.equal((await request("other", memberPath)).status, 403);
  const submitted = await request("one", memberPath, "POST", {
    reason: "Please check my score",
  });
  assert.equal(submitted.status, 201);
  const appeal = (await submitted.json()) as { id: string };
  assert.equal(
    (await request("one", memberPath, "POST", { reason: "Duplicate request" }))
      .status,
    409,
  );
  const route = `/admin/cohorts/a/appeals/${appeal.id}`;
  assert.equal(
    (await request("support", "/admin/cohorts/a/appeals")).status,
    403,
  );
  assert.equal(
    (await request("other-director", "/admin/cohorts/a/appeals")).status,
    403,
  );
  assert.equal(
    (
      await request("director", route, "PATCH", {
        version: 1,
        markVersion: 2,
        response: "Checked score",
        points: 80,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await request("director", route, "PATCH", {
        version: 1,
        markVersion: 1,
        response: "Corrected score",
        points: 80,
      })
    ).status,
    200,
  );
  assert.equal(
    (
      await request("director", route, "PATCH", {
        version: 1,
        markVersion: 1,
        response: "Again",
      })
    ).status,
    409,
  );
  const items = (await (await request("one", memberPath)).json()) as {
    response: string;
    state: string;
  }[];
  assert.equal(items[0]!.response, "Corrected score");
  assert.equal(items[0]!.state, "resolved");
  assert.equal(
    (
      await db.classMark.findUniqueOrThrow({
        where: {
          enrollmentId_sessionId: { enrollmentId: "one", sessionId: "class" },
        },
      })
    ).points,
    80,
  );
});
