import assert from "node:assert/strict";
import test from "node:test";
import { assignableCalls, workItems } from "@c2t/types/office-work";

const now = "2026-12-29T03:00:00Z";
const context = { role: "H", actions: ["call.assign"], pages: ["queue"] };
const meeting = {
  id: "lesson",
  title: "Lesson",
  state: "published",
  starts: "2026-12-30T03:00:00Z",
  ends: "2026-12-30T04:00:00Z",
};
const person = {
  id: "member",
  status: "approved",
  owner: "rm",
  team: "north",
  language: "zh",
};
const invite = {
  id: "first",
  event: meeting.id,
  person: person.id,
  status: "due",
  rsvp: "pending",
  owner: "",
};
const rm = { id: "rm", role: "R", team: "north" };
const caller = { id: "caller", role: "C", team: "north", language: "zh" };
const data = {
  now,
  context,
  cohort: { features: [] },
  staff: [rm],
  meetings: [meeting],
  people: [person],
  invites: [invite],
  tasks: [],
  needs: [],
  deals: [],
  marks: [],
};
const queues = (d) =>
  workItems(d, false).filter((item) => item.to.filter === "assignable");

test("Home counts the same actionable calls per event as the queue", () => {
  const d = {
    ...data,
    meetings: [meeting, { ...meeting, id: "visit" }],
    invites: [
      { ...invite },
      { ...invite, id: "second", event: "visit" },
      ...[
        { owner: "rm" },
        { shadow: true },
        { attendance: "present" },
        { working: { mine: true } },
        { working: { mine: false } },
        { status: "hold" },
        { status: "done" },
        { rsvp: "yes" },
        { rsvp: "info" },
        { person: "hidden" },
      ].map((change, index) => ({ ...invite, id: String(index), ...change })),
    ],
  };
  assert.deepEqual([...assignableCalls(d)], ["first", "second"]);
  assert.deepEqual(
    queues(d).map(({ count, to }) => [count, to]),
    ["lesson", "visit"].map((event) => [
      1,
      { view: "queue", event, filter: "assignable" },
    ]),
  );
  d.invites[0].owner = "rm";
  assert.deepEqual(
    queues(d).map((q) => q.to.event),
    ["visit"],
  );
});

test("Only an active primary or covering RM or matching call agent can receive the call", () => {
  for (const [member, staff, expected] of [
    [person, [rm], 1],
    [{ ...person, owner: "other", coverage: rm.id }, [rm], 1],
    [{ ...person, owner: "other" }, [rm], 0],
    [person, [caller], 1],
    [person, [{ ...caller, team: "east" }], 0],
    [person, [{ ...caller, language: "en" }], 0],
    [{ ...person, status: "suspended" }, [rm], 0],
    [{ ...person, paused: true }, [rm], 0],
  ]) {
    const d = { ...data, people: [member], staff };
    assert.equal(queues(d).length, expected);
  }
});

test("Hide handoffs without permission, before publication, at start and when Root covers alone", () => {
  for (const change of [
    { context: { ...context, actions: [] } },
    { context: { ...context, pages: [] } },
    { meetings: [{ ...meeting, state: "draft" }] },
    { meetings: [{ ...meeting, respond: false }] },
    { now: meeting.starts },
    { cohort: { operationsOwner: "root", features: [] }, staff: [caller] },
  ]) {
    const d = { ...data, ...change };
    assert.equal(assignableCalls(d).size, 0);
    assert.deepEqual(queues(d), []);
  }
});
