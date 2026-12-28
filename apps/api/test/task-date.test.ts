import assert from "node:assert/strict";
import { test } from "node:test";
import type { TaskRow } from "@c2t/types/office";
import { taskDue, taskTests } from "@c2t/types/office-work";

const original = "2026-12-28T16:59:00.000Z";
const proposed = "2026-12-28T17:30:00.000Z";
const midnight = "2026-12-28T17:00:00.000Z";
const checks = taskTests(midnight);
const task: TaskRow = {
  id: "transfer",
  person: "member",
  name: "Member",
  event: "",
  source: "care",
  ref: "",
  subject: "Follow up",
  instructions: "",
  owner: "rm1",
  assignee: "RM 1",
  team: "service",
  state: "active",
  offered: "rm2",
  offeredDue: proposed,
  due: original,
  firstDue: original,
  created: original,
  updated: original,
  version: 1,
  history: [],
  contact: "",
  language: "th",
  hours: "",
  mine: false,
  canContact: false,
};

test("only the incoming assignee uses the proposed date across Bangkok midnight", () => {
  const recipient = { ...task, offeredToMe: true };
  assert.equal(taskDue(recipient), proposed);
  assert.equal(checks.today!(recipient), true);
  assert.equal(checks.overdue!(recipient), false);
  assert.equal(checks.dueOpen!(recipient), true);

  for (const row of [task, { ...task, mine: true }]) {
    assert.equal(taskDue(row), original);
    assert.equal(checks.today!(row), false);
    assert.equal(checks.overdue!(row), true);
  }
});

test("incoming transfers fall back to the current date and exclude closed tasks", () => {
  const { offeredDue, ...rest } = task;
  const incoming = { ...rest, offeredToMe: true };
  assert.equal(taskDue(incoming), original);
  assert.equal(checks.overdue!(incoming), true);
  const earlier = { ...incoming, due: proposed, offeredDue: original };
  assert.equal(checks.overdue!(earlier), true);
  assert.equal(checks.today!(earlier), false);
  for (const state of ["done", "cancelled"] as const) {
    assert.equal(checks.overdue!({ ...earlier, state }), false);
    assert.equal(checks.today!({ ...incoming, offeredDue, state }), false);
  }
});
