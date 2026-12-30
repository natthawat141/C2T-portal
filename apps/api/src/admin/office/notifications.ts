import type { CommandResponse, Invite, Notice } from "@c2t/types/office";
import { live, validGrant, type Tx } from "../policy.js";
import { contactIndex, reminderEligible } from "./event-outreach.js";
import {
  assert,
  assignedTo,
  check,
  type Ctx,
  type Facts,
  found,
  fresh,
  keyFor,
  now,
  pushNotice,
  uid,
} from "./facts.js";
import type { Input } from "./input.js";

type BroadcastScope = { grant: string; role: "H" | "L"; team?: string };

// Keep the sending grant on the server. The member sees only the batch reference.
function broadcastScope(f: Facts, notice: Notice) {
  return notice.type === "announcement" && notice.ref
    ? f.get<BroadcastScope>("broadcast", notice.ref)
    : undefined;
}
export function sentByManager(c: Ctx, notice: Notice) {
  return broadcastScope(c.f, notice)?.grant === c.a.grant;
}

export function readNotice(c: Ctx, id: string): CommandResponse {
  const { f, a } = c;
  const notice = found(f.get<Notice>("notice", id));
  check(notice.person === a.id && ["sent", "read"].includes(notice.status));
  if (notice.status === "sent") {
    f.set("notice", id, { ...notice, status: "read" });
    if (notice.event && ["event", "change"].includes(notice.type)) {
      const invite = f.get<Invite>("invite", keyFor(notice.event, a.id));
      // Existing cohorts may still have an unread invitation from before a move.
      const superseded = f
        .list<Notice>("notice")
        .some(
          (other) =>
            other.person === a.id &&
            other.event === notice.event &&
            other.type === "change" &&
            other.at > notice.at &&
            other.status !== "cancelled",
        );
      if (invite && invite.delivery === "sent" && !superseded)
        f.set("invite", invite.id, { ...invite, delivery: "read" });
    }
  }
  return { id, message: "อ่านแล้ว" };
}

async function recipients(tx: Tx, cohort: string, ids: string[]) {
  const rows = await tx.enrollment.findMany({
    where: {
      cohortId: cohort,
      id: { in: [...new Set(ids)] },
      status: "approved",
    },
    select: { id: true, team: true, rmGrantId: true },
  });
  return new Map(rows.map((row) => [row.id, row]));
}

// Reminders can wake after an outage. Re-check the current invitation and
// response deadline for both scheduled delivery and manual retries.
async function reminderEligibility(tx: Tx, f: Facts, queue: Notice[]) {
  const events = [
    ...new Set(queue.filter((n) => n.type === "reminder").map((n) => n.event)),
  ];
  const sessions = events.length
    ? await tx.programmeSession.findMany({
        where: { cohortId: f.scope, id: { in: events } },
        select: {
          id: true,
          startsAt: true,
          attendance: {
            where: { enrollmentId: { in: queue.map((n) => n.person) } },
            select: { enrollmentId: true },
          },
        },
      })
    : [];
  const starts = new Map(sessions.map((s) => [s.id, s.startsAt.getTime()]));
  const skip = new Set(
    sessions.flatMap((s) =>
      s.attendance.map((row) => keyFor(s.id, row.enrollmentId)),
    ),
  );
  const contacts = events.length ? contactIndex(f) : undefined;
  const time = Date.now();
  return (notice: Notice) => {
    if (notice.type !== "reminder") return true;
    const id = keyFor(notice.event, notice.person);
    if (skip.has(id)) return false;
    const invite = f.get<Invite>("invite", id);
    if (
      !invite ||
      !reminderEligible(
        f,
        invite,
        starts.get(notice.event) ?? 0,
        contacts?.get(id),
        time,
      )
    )
      return false;
    // Suppress a second pending reminder in the same batch, even on old data.
    skip.add(id);
    return true;
  };
}

export async function notifications(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { f, tx, cohort } = c;
  const ids = p.ids();
  if (key === "notice.retry") {
    const queue = ids.map((id) => {
      const n = found(f.get<Notice>("notice", id));
      check(["event", "announcement", "change", "reminder"].includes(n.type));
      fresh(n.status === "failed", "บางรายการส่งสำเร็จหรือถูกยกเลิกแล้ว");
      return n;
    });
    const members = await recipients(
      tx,
      cohort,
      queue.map((n) => n.person),
    );
    const maySend = await reminderEligibility(tx, f, queue);
    for (const n of queue) {
      const member = members.get(n.person);
      assert(member, "ทะเบียนนี้ยังไม่พร้อมใช้งาน");
      check(assignedTo(c.a, f, member));
      fresh(maySend(n), "หมดเวลาตอบหรือไม่ต้องติดตามแล้ว");
    }
    for (const n of queue) {
      f.set("notice", n.id, {
        ...n,
        status: "sent",
        reason: "",
        at: now(),
        attempts: n.attempts + 1,
      });
      const invite = f.get<Invite>("invite", keyFor(n.event, n.person));
      if (invite && ["event", "change"].includes(n.type))
        f.set("invite", invite.id, { ...invite, delivery: "sent" });
    }
  } else {
    check(key === "notice.send");
    const when = p.date("scheduled", true, true);
    const members = await recipients(tx, cohort, ids);
    assert(
      ids.every((id) => members.has(id)),
      "รายชื่อผู้รับเปลี่ยน กรุณาตรวจอีกครั้ง",
    );
    check(
      (c.a.role !== "H" || !!c.a.team) &&
        [...members.values()].every((row) => assignedTo(c.a, f, row)),
      "เลือกผู้รับได้เฉพาะสมาชิกในทีมและรุ่นที่ดูแล",
    );
    const title = p.text("title", 160),
      body = p.text("body", 2000);
    const batch = uid();
    if (c.a.role === "H" || c.a.role === "L")
      f.set<BroadcastScope>("broadcast", batch, {
        role: c.a.role,
        grant: c.a.grant,
        team: c.a.team,
      });
    for (const id of ids)
      pushNotice(
        f,
        id,
        "announcement",
        title,
        body,
        "",
        batch,
        when ? { scheduled: when, status: "scheduled", attempts: 0 } : {},
      );
  }
  return {
    count: ids.length,
    message: "บันทึกการแจ้งเตือน " + ids.length + " รายการแล้ว",
  };
}

export async function deliverDue(tx: Tx, f: Facts) {
  const tick = Date.now();
  const due = f
    .list<Notice>("notice")
    .filter(
      (n) =>
        n.status === "scheduled" &&
        (!n.scheduled ||
          !Number.isFinite(Date.parse(n.scheduled)) ||
          Date.parse(n.scheduled) <= tick),
    );
  if (!due.length) return false;
  const members = await recipients(
    tx,
    f.scope,
    due.map((n) => n.person),
  );
  const maySend = await reminderEligibility(tx, f, due);
  const scoped = due.flatMap(
    (notice) => broadcastScope(f, notice)?.grant ?? [],
  );
  const grants = scoped.length
    ? await tx.staffGrant.findMany({
        where: {
          ...live(),
          cohortId: f.scope,
          id: { in: [...new Set(scoped)] },
        },
      })
    : [];
  const current = new Map(grants.filter(validGrant).map((g) => [g.id, g]));
  for (const n of due) {
    const scope = broadcastScope(f, n);
    const grant = scope && current.get(scope.grant);
    // A delayed announcement must not follow a learner or a manager into another team.
    const authorized =
      !scope ||
      (grant?.role === scope.role &&
        (scope.role === "L" ||
          (grant.team === scope.team &&
            members.get(n.person)?.team === scope.team)));
    const send =
      authorized &&
      !!n.scheduled &&
      Number.isFinite(Date.parse(n.scheduled)) &&
      members.has(n.person) &&
      maySend(n);
    f.set("notice", n.id, {
      ...n,
      status: send ? "sent" : "cancelled",
      at: now(),
      attempts: send ? n.attempts + 1 : 0,
    });
  }
  return true;
}
