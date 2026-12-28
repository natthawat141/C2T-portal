import { test } from "node:test";
import assert from "node:assert/strict";
import type { Notice } from "@c2t/types/office";
import type { Tx } from "../src/admin/policy.js";
import {
  createInvite,
  eventDefaults,
  Facts,
  pushNotice,
  type Ctx,
} from "../src/admin/office/facts.js";
import { Input } from "../src/admin/office/input.js";
import {
  deliverDue,
  notifications,
  readNotice,
} from "../src/admin/office/notifications.js";

const when = (hours: number) =>
  new Date(Date.now() + hours * 3_600_000).toISOString();

async function fixture() {
  const calls = { roster: 0, events: 0 };
  const tx = {
    $queryRaw: async () => [],
    enrollment: {
      findMany: async ({
        where,
      }: {
        where: { cohortId: string; status: string; id: { in: string[] } };
      }) => {
        calls.roster++;
        assert.equal(where.cohortId, "c1");
        assert.equal(where.status, "approved");
        return where.id.in
          .filter((id) => id !== "inactive")
          .map((id) => ({ id, team: "A", rmGrantId: "rm1" }));
      },
    },
    programmeSession: {
      findMany: async ({
        where,
      }: {
        where: { cohortId: string; id: { in: string[] } };
      }) => {
        calls.events++;
        assert.equal(where.cohortId, "c1");
        return where.id.in.map((id) => ({
          id,
          endsAt: new Date(when(id === "ended" ? -1 : 2)),
        }));
      },
    },
  } as unknown as Tx;
  const f = await Facts.load(tx, "c1");
  const c = { tx, f, cohort: "c1", a: { role: "P" } } as Ctx;
  const status = (id: string) => f.get<Notice>("notice", id)?.status;
  return { f, c, tx, calls, status };
}

test("one scoped batch per tick, with expired, answered, paused and invalid reminders suppressed", async () => {
  const { tx, f, calls, status } = await fixture();
  const cases = [
    "active",
    "ended",
    "deadline",
    "answered",
    "paused",
    "inactive",
    "missing",
    "invalid",
    "future",
  ];
  const ids = new Map<string, string>();
  for (const id of cases) {
    f.set("event", id, {
      ...eventDefaults,
      state: "published",
      replyBy: when(id === "deadline" ? -1 : 1),
    });
    const invite = createInvite(id, id, "rm1", when(1));
    if (id === "answered") invite.rsvp = "yes";
    if (id === "paused") f.set("person", id, { paused: true });
    if (id !== "missing") f.set("invite", invite.id, invite);
    ids.set(
      id,
      pushNotice(f, id, "reminder", "", "", id, "", {
        status: "scheduled",
        scheduled:
          id === "invalid" ? "invalid" : when(id === "future" ? 1 : -1),
        attempts: 0,
      }).id,
    );
  }
  assert.equal(await deliverDue(tx, f), true);
  assert.equal(status(ids.get("active")!), "sent");
  assert.equal(status(ids.get("future")!), "scheduled");
  for (const id of cases.slice(1, -1))
    assert.equal(status(ids.get(id)!), "cancelled", id);
  assert.equal(await deliverDue(tx, f), false);
  assert.deepEqual(calls, { roster: 1, events: 1 });
});

test("retry validates every recipient before sending and rejects replay and expired reminders", async () => {
  const { f, c, calls, status } = await fixture();
  const failed = (id: string) =>
    pushNotice(f, id, "announcement", "", "", "", "", { status: "failed" }).id;
  const ids = Array.from({ length: 12 }, (_, i) => failed("m" + i));
  const retry = (ids: string[]) =>
    notifications(c, "notice.retry", new Input({ ids }));
  await assert.rejects(retry([...ids, failed("inactive")]));
  assert(ids.every((id) => status(id) === "failed"));
  await retry(ids);
  assert(ids.every((id) => status(id) === "sent"));
  await assert.rejects(retry(ids));
  assert.deepEqual(calls, { roster: 2, events: 0 });
  const late = pushNotice(f, "m1", "reminder", "", "", "ended", "", {
    status: "failed",
  });
  await assert.rejects(retry([late.id]));
  assert.equal(status(late.id), "failed");
});

test("a member cannot acknowledge another person's notice or a scheduled delivery", async () => {
  const { f, c, status } = await fixture();
  c.a.id = "m1";
  c.a.role = "M";
  const other = pushNotice(f, "m2", "announcement", "", "");
  const later = pushNotice(f, "m1", "announcement", "", "", "", "", {
    status: "scheduled",
  });
  assert.throws(() => readNotice(c, other.id));
  assert.throws(() => readNotice(c, later.id));
  assert.equal(status(other.id), "sent");
  assert.equal(status(later.id), "scheduled");
});
