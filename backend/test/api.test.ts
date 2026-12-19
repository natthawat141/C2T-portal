import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { createApp } from "../src/application.js";
import { sessionHash } from "../src/access/session.guard.js";
import { Database } from "../src/database/database.module.js";

const folder = mkdtempSync(join(tmpdir(), "c2t-sqlite-"));
process.env.DATABASE_URL = "file:" + join(folder, "new", "test.db");
let app: INestApplication;
let api: string;
const tokens = new Map<string, string>();

async function start() {
  app = await createApp();
  await app.listen(0, "127.0.0.1");
  api = (await app.getUrl()) + "/api/v1";
}

before(async () => {
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  await start();
  const db = app.get(Database);
  for (const id of ["a", "b"])
    await db.cohort.create({ data: { id, label: id } });
  for (const name of [
    "member",
    "peer",
    "pending",
    "suspended",
    "expired",
    "other",
  ]) {
    const token = randomBytes(32).toString("base64url");
    tokens.set(name, token);
    const samePerson = name === "other";
    await db.enrollment.create({
      data: {
        member: samePerson
          ? { connect: { id: "member" } }
          : { create: { id: name, displayName: name } },
        cohort: { connect: { id: samePerson ? "b" : "a" } },
        status: name === "suspended" || name === "pending" ? name : "approved",
        logins: {
          create: {
            tokenHash: sessionHash(token),
            expiresAt: new Date(
              Date.now() + (name === "expired" ? -1 : 1) * 600000,
            ),
          },
        },
      },
    });
  }
  const now = Date.now();
  for (const id of ["shown", "draft", "future", "another"]) {
    await db.programmeSession.create({
      data: {
        id,
        cohortId: id === "another" ? "b" : "a",
        title: id,
        description: "Test",
        venue: "Room 1",
        startsAt: new Date(now + 900000),
        endsAt: new Date(now + 1200000),
        publishedAt:
          id === "draft"
            ? null
            : new Date(now + (id === "future" ? 600000 : -600000)),
      },
    });
  }
});

after(async () => {
  await app?.close();
  rmSync(folder, { recursive: true, force: true });
});

function request(path: string, name?: string, body?: unknown) {
  return fetch(api + path, {
    headers: {
      ...(name ? { cookie: "cuw-session=" + tokens.get(name) } : {}),
      "content-type": "application/json",
    },
    method: body === undefined ? "GET" : "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
const sessions = "/programme/sessions";
const support = "/support/requests";
const valid = {
  category: "programme",
  subject: "  ห้องเรียน  ",
  description: "教室在哪里？",
};

test("health checks a migrated database without member data", async () => {
  const response = await request("/health");
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: "ok" });
});

test("missing, unknown and expired sessions cannot read or create records", async () => {
  for (const name of [undefined, "unknown", "expired"]) {
    for (const response of [
      await request(sessions, name),
      await request(support, name, valid),
    ]) {
      assert.equal(response.status, 401);
      assert.match(
        response.headers.get("content-type") ?? "",
        /application\/problem\+json/,
      );
    }
  }
});

test("pending and suspended enrollments have no member access", async () => {
  for (const name of ["pending", "suspended"]) {
    assert.equal((await request(sessions, name)).status, 403);
    assert.equal((await request(support, name, valid)).status, 403);
  }
});

test("list and deep link apply the same publication and cohort checks", async () => {
  const response = await request(sessions + "?cohortId=b", "member");
  assert.equal(response.status, 200);
  const list = await response.json();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, "shown");
  assert.deepEqual(list[0].documentIds, []);
  assert.deepEqual(
    await (await request(sessions + "/shown", "member")).json(),
    list[0],
  );
  for (const id of ["another", "draft", "future", "unknown"])
    assert.equal((await request(sessions + "/" + id, "member")).status, 404);
  assert.equal((await request(sessions + "/another", "other")).status, 200);
});

test("reject invalid fields and attempts to choose an enrollment or status", async () => {
  for (const extra of [
    { subject: " " },
    { description: "a".repeat(3001) },
    { subject: "a".repeat(121) },
    { category: "x" },
    { enrollmentId: "other" },
    { status: "resolved" },
  ]) {
    assert.equal(
      (await request(support, "member", { ...valid, ...extra })).status,
      422,
    );
  }
  assert.equal(await app.get(Database).supportRequest.count(), 0);
});

test("a support request persists across restart and belongs to one enrollment", async () => {
  const response = await request(support, "member", valid);
  assert.equal(response.status, 201);
  const item = await response.json();
  assert.equal(item.subject, "ห้องเรียน");
  assert.equal(item.description, valid.description);
  assert.equal(item.status, "received");
  assert.match(item.reference, /^C2T-/);
  assert.ok(!("enrollmentId" in item));
  await app.close();
  await start();
  for (const name of ["other", "peer", "member"]) {
    assert.deepEqual(await (await request(support, name)).json(), {
      canManage: false,
      items: name === "member" ? [item] : [],
    });
  }
});
