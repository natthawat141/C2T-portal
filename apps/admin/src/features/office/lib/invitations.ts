import type { Invite, OfficeData } from "@c2t/types/office";
import { dateTime, label } from "./context";

// The API orders meetings by start time. Prioritise work in the viewer's
// own roster. A published session can be for another team or already over.
export function nextInvitationEvent(d: OfficeData, queueOnly = false) {
  const now = Date.parse(d.now);
  const visible = new Set<string>();
  const due = new Set<string>();
  for (const i of d.invites) {
    if (queueOnly && (i.shadow || i.rsvp === "info")) continue;
    visible.add(i.event);
    if (
      i.rsvp === "pending" &&
      !i.shadow &&
      !i.attendance &&
      i.status === "due" &&
      (!i.due || Date.parse(i.due) <= now) &&
      (!i.working || i.working.mine)
    )
      due.add(i.event);
  }
  const sessions = d.meetings.filter(
    (m) =>
      (m.state === "published" || m.state === "done") &&
      (!queueOnly || m.respond !== false),
  );
  const live = sessions.filter(
    (m) => m.state === "published" && Date.parse(m.starts) > now,
  );
  return (
    live.find((m) => m.respond !== false && due.has(m.id))?.id ??
    live.find((m) => visible.has(m.id))?.id ??
    sessions.filter((m) => visible.has(m.id)).at(-1)?.id ??
    live[0]?.id ??
    sessions.at(-1)?.id ??
    ""
  );
}

export function deliveryStatus(i: Invite) {
  return i.shadow
    ? "เชิญจากอีกรุ่น"
    : i.delivery === "pending"
      ? "ยังไม่ส่ง"
      : label(i.delivery);
}

export function loggedContact(i: Invite) {
  if (!i.last || !i.attempts) return "";
  const outcome = i.outcome === "declined" ? "ขอให้งดติดต่อ" : label(i.outcome);
  return outcome + " · " + dateTime(i.last);
}

export function hasContact(i: Invite) {
  return !!(i.outreach?.chat || i.outreach?.reminder || (i.last && i.attempts));
}

export function lastContact(i: Invite) {
  const o = i.outreach;
  const chat = o?.chat;
  const reminder = o?.reminder;
  if (
    i.last &&
    i.attempts &&
    i.last >= (chat?.at ?? "") &&
    i.last >= (reminder?.at ?? "")
  ) {
    return { text: loggedContact(i), by: o?.loggedBy };
  }
  if (chat && chat.at >= (reminder?.at ?? ""))
    return { text: "ทักแชต · " + dateTime(chat.at), by: chat.by };
  if (reminder)
    return {
      text: "เตือน · " + dateTime(reminder.at),
      by: reminder.read ? "อ่านแล้ว" : "ยังไม่กดอ่าน",
    };
  if (o?.scheduled && i.rsvp === "pending")
    return { text: "ตั้งเตือน · " + dateTime(o.scheduled) };
  return { text: i.rsvp === "pending" ? "ยังไม่ได้ทัก" : "—" };
}

export function nextContact(i: Invite) {
  if (i.shadow) return "ติดตามจากอีกรุ่น";
  if (i.attendance && i.rsvp === "pending") return "บันทึกการเข้าเรียนแล้ว";
  if (i.rsvp !== "pending") return label(i.rsvp);
  if (i.working) return i.working.mine ? "กำลังโทร" : "ติดตามโดย " + i.working.by;
  if (i.status === "hold" || i.status === "review") return label(i.status);
  if (i.status === "unscheduled") {
    const last =
      i.outcome === "unavailable"
        ? "ไม่รับสาย"
        : i.outcome === "retry"
          ? "ขอให้โทรกลับ"
          : "ยังไม่ตัดสินใจ";
    return last + " · ยังไม่ได้นัด";
  }
  if (i.delivery === "failed") return "คำเชิญส่งไม่ถึง";
  if (!i.owner && !i.assigned) return "รอมอบหมาย";
  const called = i.attempts > 0 && !!i.last;
  if (i.status === "later")
    return (called ? "นัดโทรกลับ " : "เริ่มติดตาม ") + dateTime(i.due);
  if (called) return "เลยนัด · " + dateTime(i.due);
  if (i.outreach?.chat) return "ทักแชตแล้ว · เช็กคำตอบ";
  if (i.outreach?.reminder) return "เตือนแล้ว · โทรยืนยัน";
  return "ทักหรือโทรยืนยัน";
}
