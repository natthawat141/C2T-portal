import type {
  CommandResponse,
  InvitationOutreach,
  Invite,
  Notice,
  Timeline,
} from "@c2t/types/office";
import {
  assignedTo,
  callClaim,
  check,
  type Ctx,
  eventMeta,
  extra,
  type Facts,
  fresh,
  keyFor,
  pushNotice,
  statusFor,
} from "./facts.js";
import type { Input } from "./input.js";

// Match only contacts explicitly linked to an invitation. A private chat about
// something else is not evidence that anyone followed up for this meeting.
export function contactIndex(f: Facts) {
  const items = new Map<string, InvitationOutreach>();
  const resets = new Map<string, string>();
  function entry(id: string) {
    const row = items.get(id) ?? {};
    items.set(id, row);
    return row;
  }
  for (const notice of f.list<Notice>("notice")) {
    if (!notice.event) continue;
    const id = keyFor(notice.event, notice.person);
    if (
      notice.type === "change" &&
      notice.rsvpResetAt &&
      notice.rsvpResetAt > (resets.get(id) ?? "")
    )
      resets.set(id, notice.rsvpResetAt);
    if (notice.status === "cancelled" && !notice.sentBeforeReplacement)
      continue;
    const row = entry(id);
    if (["event", "change"].includes(notice.type)) {
      if (!row.invitedAt || notice.at > row.invitedAt)
        row.invitedAt = notice.at;
    } else if (notice.type === "reminder") {
      if (notice.status === "scheduled") row.scheduled = notice.scheduled;
      else if (
        (notice.sentBeforeReplacement ||
          ["sent", "read"].includes(notice.status)) &&
        (!row.reminder || notice.at > row.reminder.at)
      )
        row.reminder = { at: notice.at, read: notice.status === "read" };
    }
  }
  const calls = new Map<string, string>();
  for (const log of f.list<Timeline>("log")) {
    if (!log.event || !["message", "call"].includes(log.type)) continue;
    const id = keyFor(log.event, log.person);
    if (log.at < (resets.get(id) ?? "")) continue;
    const row = entry(id);
    if (log.type === "message" && log.status === "chat") {
      if (!row.chat || row.chat.at < log.at)
        row.chat = { at: log.at, by: log.by };
    } else if (log.type === "call" && (calls.get(id) ?? "") < log.at) {
      calls.set(id, log.at);
      row.loggedBy = log.by;
    }
  }
  // A revised map or capacity changes delivery, not the response round.
  // Only an explicit reset makes earlier reminders historical.
  for (const [id, resetAt] of resets) {
    const row = items.get(id);
    if (row?.reminder && row.reminder.at < resetAt) delete row.reminder;
  }
  return items;
}

// The worker and the manual reminder path must agree. The invitation can
// change after the reminder is scheduled, even without a new cohort version.
export function reminderEligible(
  f: Facts,
  invite: Invite,
  starts: number,
  outreach: InvitationOutreach | undefined,
  time: number,
) {
  const meeting = eventMeta(f, invite.event);
  return (
    meeting.state === "published" &&
    meeting.respond !== false &&
    starts > time &&
    (!meeting.replyBy || Date.parse(meeting.replyBy) > time) &&
    invite.rsvp === "pending" &&
    !invite.shadow &&
    !invite.attendance &&
    !extra(f, invite.person).paused &&
    (statusFor(invite) === "due" ||
      (invite.status === "later" && invite.due === meeting.followUpAt)) &&
    ["sent", "read"].includes(invite.delivery) &&
    !outreach?.chat &&
    !outreach?.reminder &&
    !invite.last &&
    !callClaim({ f }, invite)
  );
}

export function canRemind(
  c: Ctx,
  invite: Invite,
  starts: number,
  outreach: InvitationOutreach | undefined,
  time: number,
) {
  return (
    c.a.actions.includes("event.remind") &&
    (invite.status === "later" ||
      !invite.due ||
      Date.parse(invite.due) <= time) &&
    reminderEligible(c.f, invite, starts, outreach, time)
  );
}

export function cancelReminders(
  f: Facts,
  event: string | undefined,
  people: string[],
  reason: string,
) {
  const recipients = new Set(people);
  for (const notice of f.list<Notice>("notice")) {
    if (
      (!event || notice.event === event) &&
      recipients.has(notice.person) &&
      notice.type === "reminder" &&
      notice.status === "scheduled"
    )
      f.set("notice", notice.id, { ...notice, status: "cancelled", reason });
  }
}

export async function sendEventReminder(
  c: Ctx,
  event: { id: string; title: string; startsAt: Date },
  input: Input,
): Promise<CommandResponse> {
  const { tx, f, a, cohort } = c;
  const { id } = event;
  check(a.actions.includes("event.remind") && (a.role !== "H" || !!a.team));
  fresh(
    eventMeta(f, id).version === input.num("version", 1, 1_000_000),
    "กำหนดการเปลี่ยนแล้ว กรุณาตรวจรายชื่ออีกครั้ง",
  );
  const ids = input.ids();
  const body = input.text("body", 1200);
  const members = await tx.enrollment.findMany({
    where: { cohortId: cohort, status: "approved", id: { in: ids } },
    select: { id: true, rmGrantId: true, team: true },
  });
  check(
    members.length === ids.length && members.every((m) => assignedTo(a, f, m)),
    "เลือกได้เฉพาะสมาชิกในขอบเขตที่คุณดูแล",
  );
  const checked = await tx.classAttendance.findFirst({
    where: { sessionId: id, enrollmentId: { in: ids } },
    select: { enrollmentId: true },
  });
  const index = contactIndex(f);
  const time = Date.now();
  fresh(
    !checked &&
      ids.every((person) => {
        const invite = f.get<Invite>("invite", keyFor(id, person));
        return (
          invite &&
          canRemind(
            c,
            invite,
            event.startsAt.getTime(),
            index.get(invite.id),
            time,
          )
        );
      }),
    "รายชื่อเปลี่ยน มีคนตอบหรือมีเจ้าหน้าที่ติดตามแล้ว กรุณาตรวจรายชื่อใหม่ก่อนส่ง",
  );
  cancelReminders(f, id, ids, "ส่งคำเตือนในระบบก่อนกำหนดแล้ว");

  for (const person of ids)
    pushNotice(f, person, "reminder", event.title, body, id, id);
  return {
    id,
    count: ids.length,
    message: "ส่งคำเตือนใน Portal แล้ว " + ids.length + " คน",
  };
}
