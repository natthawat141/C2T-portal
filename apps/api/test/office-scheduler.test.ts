import assert from "node:assert/strict";
import { test } from "node:test";
import {
  OfficeScheduler,
  runCohortJobs,
} from "../src/admin/office/scheduler.js";
import type { Database } from "../src/database/database.module.js";

test("a failed cohort does not starve the next cohort and can be retried on the following cycle", async () => {
  const completed: string[] = [];
  const deferred: string[] = [];
  const cohorts = [{ id: "first" }, { id: "second" }];
  for (const cycle of [1, 2]) {
    await runCohortJobs(
      cohorts,
      async (id) => {
        if (cycle === 1 && id === "first")
          throw new Error("transaction rolled back");
        completed.push(id);
      },
      (id) => deferred.push(id),
    );
  }
  assert.deepEqual(deferred, ["first"]);
  assert.deepEqual(completed, ["second", "first", "second"]);
});

test("overlapping ticks share one cycle and a later tick runs again", async () => {
  let reads = 0;
  const db = {
    cohort: {
      findMany: async () => {
        reads++;
        return [];
      },
    },
  } as unknown as Database;
  const scheduler = new OfficeScheduler(db);
  await Promise.all([scheduler.tick(), scheduler.tick()]);
  assert.equal(reads, 1);
  await scheduler.tick();
  assert.equal(reads, 2);
  await scheduler.onModuleDestroy();
});
