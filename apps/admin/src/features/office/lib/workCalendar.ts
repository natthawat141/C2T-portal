import type { OfficeData } from "@c2t/types/office";
import {
  activeDeal,
  closed,
  taskDue,
  type RmFollowUpGroup,
} from "@c2t/types/office-work";
import { dateInput, type Query } from "./context";
import { myNotes } from "./workBoard";

export const calendarLabels = {
  task: "กำหนดส่ง",
  lesson: "เรียน",
  event: "กิจกรรม",
};
export type CalendarKind = keyof typeof calendarLabels;
type Entry = {
  kind: CalendarKind;
  title: string;
  detail: string;
  starts: string;
  ends?: string;
  draft?: boolean;
  to: Query;
};

export const workDate = (iso: string) => dateInput(iso).slice(0, 10);

// Only the current grant's snapshot can supply entries or navigation targets.
export function calendarEntries(d: OfficeData, followUps: RmFollowUpGroup[]) {
  const entries: Entry[] = [];
  const { pages, role, task } = d.context;
  if (pages.includes("tasks")) {
    for (const t of d.tasks) {
      if (closed(t)) continue;
      const owner = t.offeredToMe
        ? "รอคุณรับช่วง"
        : t.mine
          ? "คุณรับผิดชอบ"
          : t.assignee;
      entries.push({
        kind: "task",
        title: t.subject,
        detail: [t.name, owner].filter(Boolean).join(" · "),
        starts: taskDue(t),
        to: { view: "tasks", id: t.id },
      });
    }
  }

  for (const n of myNotes(d)) {
    if (!n.due) continue;
    const person = d.people.find((m) => m.id === n.person);
    entries.push({
      kind: "task",
      title: "ติดตาม · " + person?.name,
      detail: n.description.split(/\r?\n/)[0]?.slice(0, 120) || n.subject,
      starts: n.due,
      to: { view: "needs", id: n.id },
    });
  }

  const team = d.team;
  if (pages.includes("team") && team) {
    const peers = new Map(team.peers.map((p) => [p.id, p.name]));
    for (const job of team.jobs) {
      if (
        !job.due ||
        job.closed ||
        job.state === "done" ||
        job.state === "cancelled"
      )
        continue;
      const mine = job.to === team.me;
      if (!mine && job.from !== team.me) continue;
      const peer = peers.get(mine ? job.from : job.to);
      entries.push({
        kind: "task",
        title: job.text,
        detail: peer
          ? (mine ? "มอบโดย " : "มอบให้ ") + peer
          : mine
            ? "งานที่ได้รับ"
            : "งานที่มอบหมาย",
        starts: job.due,
        to: {
          view: "team",
          tab: "board",
          filter: mine ? "mine" : "sent",
          id: job.id,
        },
      });
    }
  }

  if (role === "B" && pages.includes("deals")) {
    for (const deal of d.deals) {
      if (!activeDeal(deal) || !deal.due) continue;
      entries.push({
        kind: "task",
        title: deal.topic,
        detail: "ติดตามดีล · " + deal.name,
        starts: deal.due,
        to: { view: "deals", id: deal.id },
      });
    }
  }

  for (const { meeting, people } of followUps) {
    if (!meeting.replyBy) continue;
    entries.push({
      kind: "task",
      title: "ตามยืนยัน · " + meeting.title,
      detail: "ต้องติดต่อ " + people.length + " คน",
      starts: meeting.replyBy,
      to: { view: "queue", event: meeting.id, filter: "due", from: "work" },
    });
  }

  for (const m of d.meetings) {
    if (m.state === "cancelled") continue;
    const schedule = pages.includes("schedule");
    if (
      !schedule &&
      !(role === "E" && task === m.id && pages.includes("scores"))
    )
      continue;
    const state =
      m.state === "draft" ? "ฉบับร่าง" : m.state === "done" ? "เสร็จสิ้น" : "";
    entries.push({
      kind: m.type === "class" ? "lesson" : "event",
      title: m.title,
      detail: [state, m.venue].filter(Boolean).join(" · "),
      starts: m.starts,
      ends: m.ends,
      draft: m.state === "draft",
      to: schedule
        ? { view: "schedule", id: m.id }
        : { view: "scores", tab: "team", event: m.id },
    });
  }

  return entries
    .sort((a, b) => Date.parse(a.starts) - Date.parse(b.starts))
    .map((entry) => {
      const first = workDate(entry.starts);
      // A session ending at midnight does not occupy the following day.
      const last = entry.ends
        ? workDate(new Date(Date.parse(entry.ends) - 1).toISOString())
        : first;
      return {
        ...entry,
        first,
        last,
        overdue:
          entry.kind === "task" && Date.parse(entry.starts) < Date.parse(d.now),
      };
    });
}
