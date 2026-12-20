import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "../src/database/database.module.js";
import { GrantsController } from "../src/admin/grants.controller.js";

test("director can track reviewed grants only within their cohort under concurrent reads", async () => {
  const dir = mkdtempSync(join(tmpdir(), "c2t-grant-test-"));
  process.env.DATABASE_URL = "file:" + join(dir, "test.db");
  execFileSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", "deploy"],
    { stdio: "pipe" },
  );
  const db = new Database();
  try {
    await db.$connect();
    await db.cohort.createMany({
      data: [
        { id: "a", label: "A" },
        { id: "b", label: "B" },
      ],
    });
    await db.administrator.createMany({
      data: [
        { id: "director", contact: "director@c2t.test" },
        { id: "member-a", contact: "a@c2t.test" },
        { id: "member-b", contact: "b@c2t.test" },
      ],
    });
    await db.staffGrant.create({
      data: {
        id: "director-grant",
        administratorId: "director",
        cohortId: "a",
        role: "D",
        state: "active",
        reason: "test",
      },
    });
    for (const cohort of ["a", "b"]) {
      await db.staffGrant.create({
        data: {
          id: "requested-" + cohort,
          administratorId: "member-" + cohort,
          cohortId: cohort,
          role: "V",
          state: "approved",
          reason: "test",
          requestedBy: "someone-else",
          reviewedBy: "director",
        },
      });
      await db.staffAction.create({
        data: {
          administratorId: "director",
          cohortId: cohort,
          action: "grant.approved",
          entityId: "requested-" + cohort,
        },
      });
    }
    const controller = new GrantsController(db);
    const start = performance.now();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => controller.dashboard("director")),
    );
    for (const result of results) {
      assert.ok(result.grants.some((g) => g.id === "requested-a"));
      assert.ok(!result.grants.some((g) => g.id === "requested-b"));
      assert.deepEqual(
        result.timelineEvents.map((e) => e.entityId),
        ["requested-a"],
      );
    }
    console.log(
      `20 concurrent dashboard reads completed in ${Math.round(performance.now() - start)} ms`,
    );
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
});
