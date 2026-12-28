import { test } from "node:test";
import assert from "node:assert/strict";
import { commandRevision } from "../src/admin/office/command-revision.js";

test("cohort revision policy distinguishes edits, plans, independent and mergeable commands", () => {
  for (const action of ["member.edit", "new.command", "network.unknown"])
    assert.deepEqual(commandRevision(action), {
      editsPlan: false,
      requiresCurrent: true,
      advances: true,
    });
  for (const action of ["plan.save", "plan.discard"])
    assert.deepEqual(commandRevision(action), {
      editsPlan: true,
      requiresCurrent: true,
      advances: false,
    });
  for (const action of [
    "internal.send",
    "room.read",
    "network.save",
    "knowledge.publish",
  ])
    assert.deepEqual(commandRevision(action), {
      editsPlan: false,
      requiresCurrent: false,
      advances: false,
    });
  for (const action of [
    "task.accept",
    "deal.income",
    "member.rsvp",
    "poll.respond",
  ])
    assert.deepEqual(commandRevision(action), {
      editsPlan: false,
      requiresCurrent: false,
      advances: true,
    });
});
