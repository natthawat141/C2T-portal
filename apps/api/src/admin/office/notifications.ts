import type { CommandResponse, Invite, Notice } from "@c2t/types/office";
import type { Tx } from "../policy.js";
import {
  assert,
  assignedTo,
  check,
  type Ctx,
  eventMeta,
  extra,
  type Facts,
  found,
  fresh,
  keyFor,
  now,
  pushNotice,
} from "./facts.js";
import type { Input } from "./input.js";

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
        select: { id: true, endsAt: true },
      })
    : [];
  const ends = new Map(sessions.map((s) => [s.id, s.endsAt.getTime()]));
  const time = Date.now();
  return (notice: Notice) => {
    if (notice.type !== "reminder") return true;
    const { event, person } = notice;
    const meeting = eventMeta(f, event);
    const invite = f.get<Invite>("invite", keyFor(event, person));
    return (
      (ends.get(event) ?? 0) > time &&
      meeting.state === "published" &&
      meeting.respond !== false &&
      (!meeting.replyBy || Date.parse(meeting.replyBy) > time) &&
      invite?.rsvp === "pending" &&
      !invite.shadow &&
      !invite.attendance &&
      invite.status !== "hold" &&
      !extra(f, person).paused
    );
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
    const title = p.text("title", 160),
      body = p.text("body", 2000);
    for (const id of ids)
      pushNotice(
        f,
        id,
        "announcement",
        title,
        body,
        "",
        "",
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
  for (const n of due) {
    const send =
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
