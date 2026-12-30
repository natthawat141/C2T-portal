import type { Deal, Need, OfficeData, Person } from "@c2t/types/office";
import {
  accessProgress,
  activeDeal,
  reviewQueue,
  assignmentQueue,
  lateBy,
  taskDue,
  taskTests,
  type WorkItem,
} from "@c2t/types/office-work";
import { dealPriority, orderedDeals } from "./business";
import { dateTime } from "./context";
import { teamHeading } from "./teamHeading";
import { outsideHours } from "./tasks";

// Never include the private review or an RM memo in shared AI/work summaries.
export function reviewBrief(d: OfficeData, n: Need) {
  const { grant, role } = d.context;
  const person = d.people.find((m) => m.id === n.person);
  if (
    !person ||
    !n.review ||
    !(
      ["X", "L", "H"].includes(role) ||
      (role === "R" && grant && person.owner === grant)
    )
  )
    return;
  const last = n.review.messages.at(-1);
  const submit = n.review.messages.find((m) => m.action === "submit");
  const title = teamHeading(n);
  const writer = last?.by || submit?.by || person.assigned;
  const context = [person.name, writer && "จาก " + writer]
    .filter(Boolean)
    .join(" · ");
  const text = last?.text.trim();
  const summary =
    text && text !== title
      ? text.startsWith(title)
        ? text.slice(title.length).trim()
        : text
      : "";
  return {
    title,
    context,
    summary,
    at: last?.at || n.at,
    hasImage: n.review.messages.some((m) => m.file),
  };
}

export function myNotes(d: OfficeData) {
  const { role, grant, pages } = d.context;
  if (role !== "R" || !grant || !pages.includes("needs")) return [];
  const mine = new Set(
    d.people
      .filter((m) => m.owner === grant && m.status === "approved")
      .map((m) => m.id),
  );
  return d.needs
    .filter(
      (n) =>
        n.followUp &&
        n.owner === grant &&
        n.status === "pending" &&
        !n.review &&
        mine.has(n.person),
    )
    .sort(
      (a, b) =>
        (a.due || "z").localeCompare(b.due || "z") || a.at.localeCompare(b.at),
    );
}

export function welcomeStep(m: Person, now: string) {
  const state = accessProgress(m);
  const contact = m.contact;
  // An invitation can contain only the verified email, even when a
  // previous preference says "phone". Never infer a number from that preference.
  const channel = contact?.includes("@")
    ? "อีเมล"
    : !contact
      ? ""
      : m.preferred || "โทรศัพท์";
  const method =
    channel === "โทรศัพท์"
      ? "โทร"
      : channel === "อีเมล"
        ? "ส่งอีเมล"
        : channel
          ? "ทักทาง " + channel
          : "ตรวจช่องทางติดต่อ";
  const hours =
    m.hours &&
    (outsideHours(m.hours, now) ? "นอกเวลาที่สะดวก " : "สะดวก ") +
      m.hours +
      " น.";
  const reason =
    state === "help"
      ? "ช่วยเข้า Portal"
      : state === "failed"
        ? "ส่งไม่ถึง · ตรวจช่องทางอีกครั้ง"
        : state === "expired" ||
            ["expired", "revoked"].includes(m.portalInvitation?.status ?? "")
          ? "ตรวจลิงก์กับทีมหลักสูตร"
          : state === "notified" || state === "sent"
            ? "แจ้งแล้ว · รอเข้าใช้ครั้งแรก"
            : "แนะนำวิธีเข้าเรียน";
  const action =
    state === "new" || state === "help" ? method + " · " + reason : reason;
  return {
    action,
    contact: [
      state === "new" || state === "help" ? "" : channel,
      contact,
      hours,
    ]
      .filter(Boolean)
      .join(" · "),
    channel,
  };
}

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
  const reviews = reviewQueue(d);
  const notes = myNotes(d);
  // Each review has its own direct link above the other queues.
  const queues = items.filter(
    (t) =>
      !(bd && t.to.view === "deals") &&
      !(reviews.length && t.to.view === "needs" && t.to.filter === "handoff"),
  );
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
  const queue = ownership ? assignmentQueue(d) : [];
  const handoffs =
    manager && !queue[0]?.rmHandoff
      ? [returned, ownership, transfer, calls]
      : [ownership, transfer, returned, calls];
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
  return { focus, member, task, deals, remaining, manager, reviews, notes };
}
