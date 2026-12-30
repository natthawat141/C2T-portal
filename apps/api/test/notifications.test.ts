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
  const teams = new Map<string, string>();
  const grants = new Map<string, { role: string; team: string | null }>();
  const checked = new Set<string>();
  const calls = { roster: 0, events: 0 };
  const tx = {
    $queryRaw: async () => [],
    staffGrant: {
      findMany: async ({
        where,
      }: {
        where: { cohortId: string; state: string; id: { in: string[] } };
      }) => {
        assert.equal(where.cohortId, "c1");
        assert.equal(where.state, "active");
        return where.id.in.flatMap((id) => {
          const grant = grants.get(id);
          return grant
            ? [{ id, ...grant, cohortId: "c1", taskId: null, queue: null }]
            : [];
        });
      },
    },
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
          .map((id) => ({ id, team: teams.get(id) ?? "A", rmGrantId: "rm1" }));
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
          startsAt: new Date(when(id === "ended" ? -1 : 2)),
          attendance: checked.has(id) ? [{ enrollmentId: id }] : [],
        }));
      },
    },
  } as unknown as Tx;
  const f = await Facts.load(tx, "c1");
  const c = { tx, f, cohort: "c1", a: { role: "P" } } as Ctx;
  const status = (id: string) => f.get<Notice>("notice", id)?.status;
  return { f, c, tx, calls, status, teams, grants, checked };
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

test("priority is given to active calls, previous outreach and attendance when scheduled reminders wake", async () => {
  const { tx, f, status, checked } = await fixture();
  const remind = (id: string) =>
    pushNotice(f, id, "reminder", "", "", id, id, {
      status: "scheduled",
      scheduled: when(-1),
      attempts: 0,
    }).id;
  const skipped: string[] = [];
  for (const id of [
    "called",
    "calling",
    "chat",
    "reminded",
    "failed",
    "checked",
    "duplicate",
  ]) {
    f.set("event", id, { ...eventDefaults, state: "published" });
    const invite = createInvite(id, id, "rm1", when(-1));
    if (id === "called") invite.last = when(-0.5);
    if (id === "calling")
      f.set("callClaim", invite.id, {
        until: when(1),
        version: invite.version,
      });
    if (id === "chat")
      f.set("log", "message", {
        person: id,
        event: id,
        type: "message",
        at: when(-0.5),
        status: "chat",
        by: "RM",
      });
    if (id === "reminded") pushNotice(f, id, "reminder", "", "", id, id);
    if (id === "failed") invite.delivery = "failed";
    if (id === "checked") checked.add(id);
    f.set("invite", invite.id, invite);
    if (id !== "duplicate") skipped.push(remind(id));
  }
  const duplicates = [remind("duplicate"), remind("duplicate")];
  await deliverDue(tx, f);
  for (const id of skipped) assert.equal(status(id), "cancelled");
  assert.deepEqual(duplicates.map(status).sort(), ["cancelled", "sent"]);
});

test("changing details never reopens reminder eligibility unless a new response was requested", async () => {
  const { f, tx, status } = await fixture();
  const notices = new Map<string, string>();
  for (const id of [
    "chat",
    "read",
    "unread",
    "neverSent",
    "reset",
    "chatAgain",
  ]) {
    f.set("event", id, { ...eventDefaults, state: "published" });
    const invite = createInvite(id, id, "rm1", when(-5));
    f.set("invite", invite.id, invite);
    if (id === "read" || id === "unread" || id === "neverSent")
      pushNotice(f, id, "reminder", "", "", id, id, {
        at: when(-4),
        status: id === "read" ? "read" : "cancelled",
        sentBeforeReplacement: id === "unread",
      });
    else
      f.set("log", id, {
        event: id,
        person: id,
        type: "message",
        status: "chat",
        by: "RM",
        at: when(id === "chatAgain" ? -2 : -4),
      });
    if (id === "reset" || id === "chatAgain")
      pushNotice(f, id, "change", "", "", id, id, {
        status: "cancelled",
        rsvpResetAt: when(-3),
        at: when(-3),
      });
    pushNotice(f, id, "change", "", "", id, id, { at: when(-1) });
    const pending = pushNotice(f, id, "reminder", "", "", id, id, {
      status: "scheduled",
      scheduled: when(-0.5),
      attempts: 0,
    });
    notices.set(id, pending.id);
  }
  await deliverDue(tx, f);
  for (const [id, notice] of notices)
    assert.equal(
      status(notice),
      id === "reset" || id === "neverSent" ? "sent" : "cancelled",
      id,
    );
});

test("a delayed manager broadcast rechecks its grant and each person's current team", async () => {
  const { f, c, tx, teams, grants } = await fixture();
  c.a.role = "H";
  c.a.grant = "manager";
  c.a.team = "A";
  grants.set(c.a.grant, { role: "H", team: "A" });
  async function schedule(title: string) {
    await notifications(
      c,
      "notice.send",
      new Input({
        ids: ["m1", "m2"],
        title,
        body: "ประกาศ",
        scheduled: when(1),
      }),
    );
    const rows = f.list<Notice>("notice").filter((n) => n.title === title);
    assert.equal(rows.length, 2);
    for (const row of rows)
      f.set("notice", row.id, { ...row, scheduled: when(-1) });
    return () =>
      f
        .list<Notice>("notice")
        .filter((n) => n.title === title && n.status === "sent")
        .map((n) => n.person);
  }
  const sent = await schedule("moved");
  teams.set("m2", "B");
  await deliverDue(tx, f);
  assert.deepEqual(sent(), ["m1"]);
  teams.clear();
  const revoked = await schedule("revoked");
  grants.delete(c.a.grant);
  await deliverDue(tx, f);
  assert.deepEqual(revoked(), []);
});
