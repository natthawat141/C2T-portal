import type { Deal, OfficeData } from "@c2t/types/office";
import {
  activeDeal,
  assignmentQueue,
  lateBy,
  taskDue,
  taskTests,
  type WorkItem,
} from "@c2t/types/office-work";
import { dealPriority, orderedDeals } from "./business";
import { dateTime } from "./context";

export const priorities = ["เร่งด่วน", "ต้องทำต่อ", "เตรียมงาน"];

export function dealStep(t: Deal, now: string) {
  const when = t.due ? dateTime(t.due) : "ยังไม่กำหนดนัด";
  const late = dealPriority(t, now) === 0;
  const due = late ? "เกินนัด " + lateBy(t.due, now) + " · " + when : when;
  const next =
    t.contactAllowed === false
      ? "ตรวจสิทธิ์ติดต่อก่อนดำเนินการ"
      : t.awaitingAcceptance
        ? "ตรวจสรุปจาก RM แล้วกดรับเรื่อง"
        : t.next ||
          (t.stage === "new" ? "ตรวจข้อมูลที่ RM ส่งต่อ" : "กำหนดขั้นตอนถัดไป");
  return { next, due, late };
}

// Work items already respect the selected grant, including Root-only coverage.
// Promote existing queues without summing overlapping deadlines or task states.
export function workBoard(d: OfficeData, items: WorkItem[]) {
  const { role, pages, id } = d.context;
  const bd = role === "B" && pages.includes("deals");
  const deals = bd
    ? orderedDeals(
        d.deals.filter((t) => t.owner === id && activeDeal(t)),
        d.now,
      )
    : [];
  const queues = bd ? items.filter((t) => t.to.view !== "deals") : items;
  const manager = role === "H" || role === "L";
  const leader = manager || role === "X";
  const ownership = queues.find(
    (t) => t.to.view === "members" && t.to.filter === "unassigned",
  );
  const returned = queues.find(
    (t) => t.to.view === "tasks" && t.to.tab === "returned",
  );
  const calls = queues.find(
    (t) => t.to.view === "queue" && t.to.filter === "assignable" && !t.priority,
  );
  const transfer = queues.find(
    (t) =>
      t.to.view === "deals" &&
      t.to.id &&
      !t.to.filter &&
      d.deals.some((deal) => deal.id === t.to.id && !deal.owner),
  );
  const review = queues.find(
    (t) => t.to.view === "needs" && t.to.filter === "handoff",
  );
  const queue = ownership ? assignmentQueue(d) : [];
  const handoffs =
    manager && !queue[0]?.rmHandoff
      ? [returned, ownership, review, transfer, calls]
      : [ownership, review, transfer, returned, calls];
  const first = leader ? handoffs.find(Boolean) : undefined;
  const focus =
    first ?? (leader && queues[0]?.to.view === "tasks" ? queues[0] : undefined);
  const member = focus && focus === ownership ? queue[0] : undefined;
  const task =
    focus?.to.view === "tasks" && focus.to.tab
      ? d.tasks
          .filter(taskTests(d.now)[focus.to.tab])
          .sort((a, b) => taskDue(a).localeCompare(taskDue(b)))[0]
      : undefined;
  const remaining = queues.filter((t) => t !== focus);
  // Keep other handoffs next to overdue team work, ahead of unrelated cases.
  if (leader) {
    const priority = (t: WorkItem) => {
      if (handoffs.includes(t)) return -3;
      if (manager && t.to.view === "tasks" && t.to.tab === "overdue") return -2;
      if (manager && t.to.view === "tasks" && t.to.tab === "pending") return -1;
      return t.priority;
    };
    remaining.sort((a, b) => priority(a) - priority(b));
  }
  return { focus, member, task, deals, remaining, manager };
}
