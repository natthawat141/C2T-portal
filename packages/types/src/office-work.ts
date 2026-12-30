// The caller supplies only the server projection of the active grant. These
// labels and links are for the person looking at Home, never a provider payload.
import type {
  Deal,
  Invite,
  Meeting,
  OfficeData,
  PageKey,
  Person,
  StaffChoice,
  TaskRow,
} from "./office.js";

export type WorkTarget = {
  section?: string;
  owner?: string;
  view: PageKey;
  tab?: string;
  id?: string;
  event?: string;
  filter?: string;
};

export type WorkItem = {
  label: string;
  count: number;
  unit: string;
  priority: number;
  to: WorkTarget;
  detail: string;
  action: string;
};

const day = new Intl.DateTimeFormat("th-TH-u-ca-gregory", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
});
const time = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const dateTime = (iso: string) =>
  iso ? day.format(Date.parse(iso)) + " " + time.format(Date.parse(iso)) : "—";
const thaiDay = (t: string) =>
  new Date(Date.parse(t) + 25200000).toISOString().slice(0, 10);
export const closed = (r: TaskRow) =>
  r.state === "done" || r.state === "cancelled";
export const taskDue = (t: TaskRow) => (t.offeredToMe && t.offeredDue) || t.due;
export const requested = (r: TaskRow) =>
  !closed(r) && r.history.at(-1)?.action === "ขอความคืบหน้า";
export function taskTests(
  now: string,
): Record<string, (r: TaskRow) => boolean> {
  const due = (r: TaskRow) =>
    r.state !== "cancelled" && Date.parse(r.firstDue) <= Date.parse(now);
  return {
    open: (r) => !closed(r),
    pending: (r) => r.state === "pending" || (!!r.offered && !r.mine),
    member: (r) => r.state === "waiting" && r.waitingFor === "member",
    team: (r) => r.state === "waiting" && r.waitingFor === "team",
    today: (r) => !closed(r) && thaiDay(taskDue(r)) === thaiDay(now),
    upcoming: (r) =>
      !closed(r) &&
      r.due > now &&
      thaiDay(r.due) > thaiDay(now) &&
      r.state !== "pending" &&
      !r.offered &&
      !!r.owner,
    overdue: (r) => !closed(r) && Date.parse(taskDue(r)) < Date.parse(now),
    waiting: (r) => r.state === "waiting",
    returned: (r) => r.state === "returned" || (!r.owner && !closed(r)),
    done: (r) => r.state === "done",
    cancelled: (r) => r.state === "cancelled",
    all: () => true,
    requested,
    onTime: (r) =>
      due(r) && r.state === "done" && !!r.ended && r.ended <= r.firstDue,
    lateFinish: (r) =>
      due(r) && r.state === "done" && !!r.ended && r.ended > r.firstDue,
    dueOpen: (r) => due(r) && !closed(r),
  };
}

export const missingReceipt = (r: Deal) =>
  !r.paused && r.stage === "won" && r.income === undefined;

function assignment(t: TaskRow) {
  const records = [...t.history].reverse();
  if (t.offeredToMe)
    return records.find((h) => h.action.startsWith("ขอโอนให้ "))?.by;
  // A hand-off changes the owner only after the recipient accepts. Do not
  // present that recipient, or a later editor, as the person who assigned it.
  const change = records.find(
    (h) =>
      ["มอบหมาย", "โอนงาน", "รับช่วงงาน"].includes(h.action) &&
      h.owner === t.owner,
  );
  if (change?.action === "รับช่วงงาน")
    return records.find(
      (h) => h.at <= change.at && h.action.startsWith("ขอโอนให้ "),
    )?.by;
  return change?.by;
}

export function activeDeal(t: Deal) {
  return !t.paused && ["new", "contacted", "negotiating"].includes(t.stage);
}
const age = (at: string, now: number) => {
  const hrs = Math.max(0, Math.floor((now - Date.parse(at)) / 3600000));
  return hrs >= 24
    ? Math.floor(hrs / 24) + " วัน"
    : hrs
      ? hrs + " ชม."
      : "ไม่ถึง 1 ชม.";
};
export const delegatedToManager = (m: Person) =>
  m.status === "approved" && !m.owner && !!m.rmHandoff && !m.rmHandoff.inactive;
export function assignmentQueue(d: OfficeData) {
  if (!d.context.actions.includes("member.assign")) return [];
  return d.people
    .filter(
      (p) =>
        p.status === "approved" &&
        !p.owner &&
        (!delegatedToManager(p) || p.rmHandoff?.manager === d.context.grant),
    )
    .sort(
      (a, b) =>
        Number(delegatedToManager(b)) - Number(delegatedToManager(a)) ||
        (a.rmHandoff?.at || a.created).localeCompare(
          b.rmHandoff?.at || b.created,
        ),
    );
}
const rootCoversAll = (d: OfficeData) =>
  !!d.cohort.operationsOwner &&
  !d.staff.some((s) => s.role === "R" || s.role === "H");
export function rmGreetings(d: OfficeData) {
  const { role, grant, pages, actions } = d.context;
  if (
    role !== "R" ||
    !grant ||
    !pages.includes("chats") ||
    !actions.includes("chat.send") ||
    d.cohort.state === "alumni"
  )
    return [];
  const writable = new Set(
    d.chat?.threads
      .filter(
        (t) =>
          t.kind === "direct" && !t.readOnly && !t.restricted && !t.leaderUntil,
      )
      .map((t) => t.person),
  );
  return d.people
    .filter(
      (m) =>
        m.status === "approved" &&
        m.owner === grant &&
        m.activated &&
        !m.coverage &&
        !m.paused &&
        m.introduction?.owner === grant &&
        !m.introduction.sentAt &&
        writable.has(m.id),
    )
    .sort((a, b) => a.introduction!.at.localeCompare(b.introduction!.at));
}
const canSeeDealQueue = (d: OfficeData) =>
  d.context.actions.includes("deal.transfer") || d.context.role === "B";
const overdue = (t: Deal, now: number) =>
  activeDeal(t) && !!t.due && Date.parse(t.due) < now;
export function followUpDeals(d: OfficeData, missing: boolean) {
  if (!d.context.pages.includes("deals") || !canSeeDealQueue(d)) return [];
  if (missing)
    return d.deals.filter(
      (t) =>
        (d.context.role === "B"
          ? activeDeal(t)
          : !t.paused && !["won", "lost", "withdrawn"].includes(t.stage)) &&
        !t.due,
    );
  const now = Date.parse(d.now);
  return d.deals
    .filter((t) => overdue(t, now))
    .sort((a, b) => a.due.localeCompare(b.due));
}
export const lateBy = (due: string, now: string) => age(due, Date.parse(now));
const nextAppointment = (d: OfficeData, now: number) =>
  d.deals
    .filter(
      (t) =>
        activeDeal(t) &&
        !t.awaitingAcceptance &&
        t.due &&
        Date.parse(t.due) >= now,
    )
    .sort((a, b) => a.due.localeCompare(b.due))[0];
export const assignedBoardJobs = (d: OfficeData) =>
  d.team?.jobs.filter(
    (j) =>
      !j.closed &&
      j.to === d.team?.me &&
      (j.state === "pending" || j.state === "doing"),
  ) ?? [];
type FollowUp = { invite: Invite; person: Person; threadId?: string };
export type RmFollowUpGroup = { meeting: Meeting; people: FollowUp[] };

// The member can stop replying online at replyBy. Staff may still record a
// response. Only prompt for proactive confirmation before the meeting starts.
function awaitingConfirmation(m: Meeting, now: number) {
  return (
    m.state === "published" &&
    m.respond !== false &&
    Date.parse(m.starts) > now &&
    Date.parse(m.ends) > now
  );
}

export function canTakeCall(s: StaffChoice, p: Person) {
  return (
    (s.role === "R" && (s.id === p.owner || s.id === p.coverage)) ||
    (s.role === "C" && s.language === p.language && s.team === p.team)
  );
}

// The full unassigned view also includes held and unstaffed invitations.
// The snapshot already limits people and active grants by team.
export function assignableCalls(d: OfficeData) {
  const ids = new Set<string>();
  if (
    !d.context.actions.includes("call.assign") ||
    !d.context.pages.includes("queue") ||
    rootCoversAll(d)
  )
    return ids;
  const now = Date.parse(d.now);
  const events = new Set(
    d.meetings.filter((m) => awaitingConfirmation(m, now)).map((m) => m.id),
  );
  const people = new Map(d.people.map((p) => [p.id, p]));
  for (const i of d.invites) {
    if (
      !events.has(i.event) ||
      i.owner ||
      i.shadow ||
      i.attendance ||
      i.working ||
      i.rsvp !== "pending" ||
      i.status === "hold" ||
      (i.status === "unscheduled" &&
        d.context.role === "X" &&
        !!d.cohort.operationsOwner) ||
      i.status === "done"
    )
      continue;
    const p = people.get(i.person);
    if (
      p?.status === "approved" &&
      !p.paused &&
      d.staff.some((s) => canTakeCall(s, p))
    )
      ids.add(i.id);
  }
  return ids;
}

export function rmFollowUps(d: OfficeData): RmFollowUpGroup[] {
  const { role, grant, actions, pages } = d.context;
  if (
    role !== "R" ||
    !grant ||
    !actions.includes("call.log") ||
    !pages.includes("queue")
  )
    return [];
  const now = Date.parse(d.now);
  const people = new Map(d.people.map((p) => [p.id, p]));
  const threads = new Map<string, string>();
  if (actions.includes("chat.send") && pages.includes("chats")) {
    for (const t of d.chat?.threads ?? []) {
      if (t.kind === "direct" && t.person && !t.restricted && !t.readOnly)
        threads.set(t.person, t.id);
    }
  }
  const groups = new Map<string, RmFollowUpGroup>();
  for (const meeting of d.meetings) {
    if (awaitingConfirmation(meeting, now))
      groups.set(meeting.id, { meeting, people: [] });
  }
  for (const i of d.invites) {
    const group = groups.get(i.event);
    // The call may be assigned to a covering RM. Use the invitation's grant,
    // never the member's primary RM or a name matched on the client.
    if (
      !group ||
      i.owner !== grant ||
      i.shadow ||
      i.attendance ||
      i.rsvp !== "pending" ||
      i.status !== "due" ||
      (i.due && !(Date.parse(i.due) <= now)) ||
      (i.working && !i.working.mine)
    )
      continue;
    const p = people.get(i.person);
    if (!p || p.status !== "approved" || p.paused) continue;
    group.people.push({
      invite: i,
      person: p,
      threadId: threads.get(i.person),
    });
  }
  const result = [...groups.values()].filter((g) => g.people.length);
  for (const group of result) {
    group.people.sort(
      ({ invite: a }, { invite: b }) =>
        Number(!!b.working?.mine) - Number(!!a.working?.mine) ||
        Number(b.attempts > 0) - Number(a.attempts > 0) ||
        Date.parse(a.due) - Date.parse(b.due) ||
        a.id.localeCompare(b.id),
    );
  }
  return result.sort(
    (a, b) =>
      Date.parse(a.meeting.starts) - Date.parse(b.meeting.starts) ||
      a.meeting.id.localeCompare(b.meeting.id),
  );
}

// A notification logged before a replacement link was issued does not cover it.
export function accessProgress(m: Person) {
  const issued = m.portalInvitation?.issuedAt;
  if (
    m.accessState === "notified" &&
    issued &&
    m.accessAt &&
    m.accessAt < issued
  )
    return "new";
  return m.accessState ?? "new";
}

export function rmOnboarding(d: OfficeData) {
  const { role, grant, pages, actions } = d.context;
  if (
    role !== "R" ||
    !grant ||
    !pages.includes("members") ||
    !actions.includes("member.access") ||
    d.cohort.state === "alumni"
  )
    return [];
  return d.people.filter(
    (m) =>
      m.status === "approved" &&
      (m.coverage || m.owner) === grant &&
      !m.activated &&
      !m.paused,
  );
}

export function reviewQueue(d: OfficeData) {
  if (
    !d.context.actions.includes("need.review") ||
    !d.context.pages.includes("needs")
  )
    return [];
  const manager = ["X", "L", "H"].includes(d.context.role);
  const members = new Map(d.people.map((p) => [p.id, p]));
  // Replies about a ticket awaiting assignment belong on that same ticket.
  const assigning = new Set(manager ? unassignedDeals(d).map((t) => t.id) : []);
  return d.needs
    .filter((n) => {
      if (n.deal && assigning.has(n.deal)) return false;
      const person = members.get(n.person);
      if (
        !n.review ||
        person?.status !== "approved" ||
        ["closed", "withdrawn", "declined"].includes(n.status)
      )
        return false;
      return manager
        ? n.review.waitingFor === "manager" ||
            (n.review.waitingFor === "rm" && !person.owner)
        : n.review.waitingFor === "rm" && person.owner === d.context.grant;
    })
    .sort((a, b) =>
      (a.review?.messages.at(-1)?.at ?? a.at).localeCompare(
        b.review?.messages.at(-1)?.at ?? b.at,
      ),
    );
}

const unassignedDeals = (d: OfficeData) =>
  d.deals.filter(
    (t) =>
      !t.paused && !t.owner && !["won", "lost", "withdrawn"].includes(t.stage),
  );
const bdReplies = (d: OfficeData) =>
  d.deals.filter(
    (t) =>
      t.stage === "returned" &&
      t.owner &&
      !t.paused &&
      t.contactAllowed !== false,
  );
function readyToRefer(d: OfficeData) {
  if (
    !d.context.actions.includes("need.refer") ||
    !d.context.pages.includes("needs")
  )
    return [];
  const members = new Set(
    d.people
      .filter((p) => p.status === "approved" && !p.paused)
      .map((p) => p.id),
  );
  return d.needs.filter(
    (n) =>
      n.status === "ready" && n.consent && !n.deal && members.has(n.person),
  );
}
export function handoffAlerts(d: OfficeData) {
  const { role, actions, pages } = d.context;
  const rows: {
    key: string;
    at: string;
    title: string;
    detail: string;
    to: { view: "needs" | "deals"; id: string };
  }[] = [];
  const reviews = reviewQueue(d);
  const waiting = new Set(reviews.map((n) => n.id));
  for (const n of readyToRefer(d)) {
    if (waiting.has(n.id)) continue;
    const expired = n.until && Date.parse(n.until) <= Date.parse(d.now);
    rows.push({
      key: "need-ready:" + n.id,
      at: n.confirmedAt ?? n.at,
      title: expired ? "ขอต่ออายุการอนุญาต" : "สมาชิกอนุญาตแล้ว · ส่งต่อให้ BD",
      detail: [n.subject, n.recipientName].filter(Boolean).join(" · "),
      to: { view: "needs", id: n.id },
    });
  }
  for (const n of reviews) {
    const last = n.review?.messages.at(-1);
    rows.push({
      key: "need-review:" + n.id,
      at: last?.at ?? n.at,
      title:
        role === "R"
          ? "หัวหน้ารอคำตอบของคุณ"
          : n.review?.waitingFor === "rm"
            ? "กำหนด RM เพื่อตอบคำถาม"
            : last?.action === "reply"
              ? "RM ตอบคำถามแล้ว"
              : "RM ขอให้ช่วย",
      detail: [last?.by, n.subject].filter(Boolean).join(" · "),
      to: { view: "needs", id: n.id },
    });
  }
  if (
    role === "R" &&
    actions.includes("need.review") &&
    pages.includes("needs")
  ) {
    const mine = new Set(
      d.people
        .filter(
          (p) =>
            p.owner === d.context.grant && p.status === "approved" && !p.paused,
        )
        .map((p) => p.id),
    );
    for (const n of d.needs) {
      const last = n.review?.messages.at(-1);
      if (
        last?.action !== "finish" ||
        !mine.has(n.person) ||
        !["pending", "contacted"].includes(n.status)
      )
        continue;
      rows.push({
        key: "need-decision:" + n.id,
        at: last.at,
        title: "หัวหน้าบันทึกผลการพิจารณาแล้ว",
        detail: [last.by, n.subject].filter(Boolean).join(" · "),
        to: { view: "needs", id: n.id },
      });
    }
  }
  if (!pages.includes("deals")) return rows;
  const add = (t: Deal, title: string, at = t.updated) =>
    rows.push({
      key: "deal-handoff:" + t.id,
      at,
      title,
      detail: [t.name, t.topic, t.due && dateTime(t.due)]
        .filter(Boolean)
        .join(" · "),
      to: { view: "deals", id: t.id },
    });
  if (role === "B" && actions.includes("deal.accept")) {
    for (const t of d.deals) {
      if (t.paused || t.owner !== d.context.id) continue;
      if (t.awaitingAcceptance) {
        add(
          t,
          overdue(t, Date.parse(d.now)) ? "รอคุณรับดีล · เลยนัดแล้ว" : "รอคุณรับดีล",
        );
        continue;
      }
      if (!t.contactAllowed || !activeDeal(t)) continue;
      // History is newest first and scoped to this BD assignment. A subsequent
      // progress entry supersedes the reply, while unrelated notes do not.
      const latest = t.history.find(
        (h) => h.type === "deal" && (h.dealReply || h.status),
      );
      if (latest?.dealReply)
        add(
          t,
          latest.dealReply === "rm" ? "RM ตอบข้อมูลแล้ว" : "หัวหน้าตอบข้อมูลแล้ว",
          latest.at,
        );
    }
  }
  if (actions.includes("deal.transfer")) {
    const recent = new Map(
      d.needs.map((n) => [n.id, n.review?.messages.at(-1)]),
    );
    for (const t of unassignedDeals(d)) {
      const last = recent.get(t.need);
      if (last?.action === "reply" && last.at > t.updated)
        add(t, "RM ตอบแล้ว · เลือก BD รับช่วง", last.at);
      else add(t, t.released ? "BD คืนเรื่อง · เลือกผู้รับใหม่" : "เลือก BD รับช่วง");
    }
  } else if (role === "R") {
    for (const t of unassignedDeals(d))
      if (t.released && !waiting.has(t.need)) add(t, "BD คืนเรื่องให้หัวหน้าทีมแล้ว");
  }
  if (actions.includes("deal.more"))
    for (const t of bdReplies(d)) add(t, "BD ขอข้อมูลเพิ่ม");
  return rows;
}

export function workItems(
  d: OfficeData,
  portal: boolean,
  followUps = rmFollowUps(d),
) {
  const tasks: WorkItem[] = [];
  const can = (key: string) => d.context.actions.includes(key);
  const add = (
    priority: number,
    label: string,
    detail: string,
    count: number,
    unit: string,
    action: string,
    to: WorkTarget,
  ) => {
    if (count && d.context.pages.includes(to.view))
      tasks.push({ priority, label, detail, count, unit, action, to });
  };
  if (portal && d.context.role === "X" && d.cohort.state !== "alumni") {
    if (!d.cohort.starts)
      add(
        1,
        "ตั้งค่ารุ่นแรก",
        "กำหนดชื่อหลักสูตร วันเรียน และจำนวนที่รับ",
        1,
        "รุ่น",
        "ตั้งค่ารุ่น",
        { view: "cohorts", tab: "manage" },
      );
    if (!d.people.length)
      add(1, "เพิ่มสมาชิกรุ่นนี้", "นำรายชื่อที่ยืนยันแล้วเข้าทะเบียน", 1, "รุ่น", "เปิดทะเบียน", {
        view: "members",
      });
  }
  const now = Date.parse(d.now);
  const tests = taskTests(d.now);
  const my = !can("task.move");
  function addTasks(tab: string, label: string, priority: number) {
    const jobs = d.tasks
      .filter(tests[tab]!)
      .sort((a, b) => Date.parse(taskDue(a)) - Date.parse(taskDue(b)));
    if (!jobs.length) return;
    const first = jobs[0]!;
    const by = my && assignment(first);
    add(
      priority,
      label,
      [
        first.name,
        first.subject,
        dateTime(taskDue(first)),
        by && "มอบโดย " + by,
      ]
        .filter(Boolean)
        .join(" · "),
      jobs.length,
      "งาน",
      my ? "เริ่มงาน" : "ตรวจงาน",
      { view: "tasks", tab, id: my ? first.id : undefined },
    );
  }
  if (!my) addTasks("returned", "งานรอจัดผู้รับผิดชอบ", 0);
  if (my) addTasks("requested", "หัวหน้าขอความคืบหน้า", 0);
  addTasks("overdue", "งานติดตามเกินกำหนด", 0);
  addTasks("pending", my ? "รอคุณรับงาน" : "ผู้รับยังไม่ยืนยัน", 1);
  addTasks("today", "ครบกำหนดวันนี้", 1);
  addTasks("upcoming", "งานติดตามวันถัดไป", 2);
  if (d.team) {
    const jobs = assignedBoardJobs(d).sort((a, b) =>
      (a.due || "z").localeCompare(b.due || "z"),
    );
    const next = jobs[0];
    if (next) {
      const overdueJobs = jobs.filter((j) => j.due && Date.parse(j.due) < now);
      const sender = d.team.peers.find((p) => p.id === next.from);
      add(
        overdueJobs.length ? 0 : 1,
        "งานที่ทีมมอบให้",
        [
          sender && "มอบโดย " + sender.name,
          next.due && "นัดแรก " + dateTime(next.due),
          overdueJobs.length ? "เกินกำหนด " + overdueJobs.length + " งาน" : "",
        ]
          .filter(Boolean)
          .join(" · ") || "เปิดบอร์ดงานเพื่อตรวจผู้มอบหมาย",
        jobs.length,
        "งาน",
        "เปิดบอร์ด",
        { view: "team", tab: "board", filter: "mine" },
      );
    }
    add(
      1,
      "ข้อความจากทีม",
      "มีข้อความภายในที่ยังไม่ได้อ่าน",
      d.team.unread,
      "ข้อความ",
      "ดูข้อความ",
      { view: "team", tab: "chat" },
    );
  }
  if (d.context.role === "V") {
    for (const m of d.metrics) {
      if (m.label === "รอผู้ดูแลหลัก")
        add(
          0,
          "สมาชิกยังไม่มีผู้ดูแลหลัก",
          "ดูยอดรวมของทีมดูแล",
          m.value,
          "คน",
          "ดูรายงาน",
          { view: "report", tab: "other" },
        );
      if (m.label === "เกินนัดติดตาม")
        add(0, "ดีลเกินนัดติดตาม", "ดูยอดรวมของทีมธุรกิจ", m.value, "ดีล", "ดูรายงาน", {
          view: "report",
          tab: "other",
        });
    }
  }
  if (d.context.role === "S" && can("grant.apply"))
    add(
      1,
      "สิทธิ์ที่อนุมัติแล้ว",
      "ตรวจขอบเขตก่อนลงสิทธิ์",
      d.grants.filter(
        (g) =>
          g.state === "approved" &&
          g.requesterId !== d.context.id &&
          g.reviewerId !== d.context.id &&
          g.user !== d.context.id,
      ).length,
      "คำขอ",
      "ตรวจสิทธิ์",
      { view: "permissions", filter: "approved" },
    );
  const unread =
    d.chat?.threads.filter((t) => t.unread || t.invited).length ?? 0;
  add(1, "แชตที่ยังไม่ได้อ่าน", "ข้อความใหม่และคำเชิญเข้าห้อง", unread, "ห้อง", "เปิดแชต", {
    view: "chats",
    tab: "unread",
  });
  const eligible = d.people.filter((p) => p.status === "approved");
  if (
    portal &&
    d.cohort.state !== "alumni" &&
    eligible.length &&
    can("event.save") &&
    !d.meetings.some((m) => m.state !== "cancelled")
  )
    add(
      1,
      "เพิ่มกิจกรรมแรก",
      "กำหนดวันเรียน สถานที่ และเอกสาร แล้วตรวจรายชื่อก่อนเผยแพร่",
      1,
      "นัด",
      "เปิดตาราง",
      { view: "schedule" },
    );
  const unowned = assignmentQueue(d).length;
  if (can("member.dispatch"))
    add(
      2,
      "รอหัวหน้าทีมจัด RM",
      "ส่งเรื่องแล้ว ตรวจว่าใครรับผิดชอบจัดคน",
      d.people.filter(delegatedToManager).length,
      "คน",
      "ติดตาม",
      { view: "members", filter: "dispatched" },
    );
  const greetings = rmGreetings(d);
  if (greetings[0])
    add(
      1,
      "ทักทายสมาชิกที่รับดูแล",
      greetings[0].name + " · แนะนำตัวและถามว่ามีอะไรให้ช่วย",
      greetings.length,
      "คน",
      "เปิดแชต",
      {
        view: "chats",
        tab: "direct",
        section: "introduction",
        id: "rm." + greetings[0].id,
      },
    );
  const solo = rootCoversAll(d);
  if (can("member.assign") && !solo)
    add(
      d.cohort.operationsOwner ? 2 : 0,
      d.cohort.operationsOwner ? "สมาชิกที่ Root ยังดูแลอยู่" : "สมาชิกยังไม่มีผู้ดูแลหลัก",
      d.cohort.operationsOwner
        ? "เลือกสมาชิกเมื่อต้องการส่งต่อให้ RM"
        : "มอบหมาย RM ก่อนเริ่มติดตาม",
      unowned,
      "คน",
      "มอบหมาย",
      { view: "members", filter: "unassigned" },
    );
  if (d.context.pages.includes("cases")) {
    const open = d.cases.filter((t) => t.state !== "resolved");
    const late = open.filter((t) => t.due && Date.parse(t.due) < now);
    const high = open.filter((t) => t.priority === "high");
    if (high.length && !high.every((t) => late.includes(t)))
      add(
        0,
        "เคสบริการเร่งด่วน",
        "ตรวจผู้รับเรื่องและกำหนดตอบ",
        high.length,
        "เคส",
        "เปิดเคส",
        { view: "cases", filter: "high" },
      );
    if (my)
      add(
        1,
        "เคสที่ฉันรับไว้",
        "ตรวจคำตอบล่าสุดและสิ่งที่ต้องทำต่อ",
        open.filter((t) => t.owner === d.context.grant).length,
        "เคส",
        "เปิดเคสของฉัน",
        { view: "cases", filter: "mine" },
      );
    add(
      0,
      "เคสเกินกำหนด",
      "ตรวจผู้รับผิดชอบและเวลาที่สมาชิกได้รับคำตอบล่าสุด",
      late.length,
      "เคส",
      "ตรวจเคส",
      { view: "cases", filter: "due" },
    );
    add(
      1,
      "เคสรอรับเรื่อง",
      "ตรวจงานที่ส่งต่อมาหรือยังไม่มีผู้รับ",
      open.filter((t) => t.toMe || (!t.owner && !t.offered)).length,
      "เคส",
      "เปิดกล่องบริการ",
      { view: "cases", filter: "received" },
    );
  }
  const reviews = reviewQueue(d);
  const oldestReview = reviews[0];
  if (oldestReview) {
    const reply = d.context.role === "R";
    add(
      0,
      reply ? "หัวหน้ารอคำตอบของคุณ" : "เรื่องจาก RM รอพิจารณา",
      [oldestReview.review?.messages.at(-1)?.by, oldestReview.subject]
        .filter(Boolean)
        .join(" · "),
      reviews.length,
      "เรื่อง",
      reply ? "ตอบคำถาม" : "ตรวจสรุป",
      {
        view: "needs",
        filter: "handoff",
        id: reviews.length === 1 ? oldestReview.id : undefined,
      },
    );
  }
  if (can("deal.accept")) {
    const awaiting = d.deals.filter(
      (t) => t.owner === d.context.id && !t.paused && t.awaitingAcceptance,
    );
    const first = awaiting[0];
    if (first)
      add(0, "รอคุณรับดีล", first.topic, awaiting.length, "ดีล", "ตรวจและรับเรื่อง", {
        view: "deals",
        filter: "pickup",
        id: awaiting.length === 1 ? first.id : undefined,
      });
  }
  const reviewing = new Set(reviews.map((n) => n.id));
  const pending = d.needs
    .filter((n) => n.callback && n.status === "pending" && !reviewing.has(n.id))
    .sort(
      (a, b) =>
        (a.due || "z").localeCompare(b.due || "z") || a.at.localeCompare(b.at),
    );
  const first = pending[0];
  if (first)
    add(
      first.due && Date.parse(first.due) < now ? 0 : 1,
      "สมาชิกขอให้ติดต่อกลับ",
      first.subject + (first.due ? " · " + dateTime(first.due) : ""),
      pending.length,
      "เรื่อง",
      "เปิดคำขอ",
      {
        view: "needs",
        filter: "callback",
        id: pending.length === 1 ? first.id : undefined,
      },
    );
  add(
    1,
    "พร้อมส่งให้ BD",
    "สมาชิกอนุญาตแล้ว",
    readyToRefer(d).length,
    "เรื่อง",
    "ส่งต่อ",
    { view: "needs", filter: "ready" },
  );
  if (can("deal.more")) {
    const replies = bdReplies(d);
    if (replies.length)
      add(
        1,
        "BD ขอข้อมูลเพิ่ม",
        replies[0]!.topic + " · " + replies[0]!.next,
        replies.length,
        "ดีล",
        "ตอบ BD",
        {
          view: "deals",
          filter: "returned",
          id: replies.length === 1 ? replies[0]!.id : undefined,
        },
      );
  }
  if (canSeeDealQueue(d)) {
    const lateDeals = followUpDeals(d, false).filter(
      (t) => !!t.owner && !t.awaitingAcceptance && t.contactAllowed !== false,
    );
    const first = lateDeals[0];
    if (first)
      add(
        0,
        d.context.role === "B" ? "ดีลเกินนัดติดตาม" : "BD เลยนัดติดตาม",
        [first.topic, first.assigned, "เกินนัด " + age(first.due, now)]
          .filter(Boolean)
          .join(" · "),
        lateDeals.length,
        "ดีล",
        "ดูดีล",
        {
          view: "deals",
          filter: "overdue",
          id: lateDeals.length === 1 ? first.id : undefined,
        },
      );
    if (d.context.role === "B") {
      const unscheduled = followUpDeals(d, true).filter(
        (t) => !t.awaitingAcceptance,
      );
      if (unscheduled.length)
        add(
          1,
          "ดีลยังไม่นัดครั้งถัดไป",
          "ตรวจขั้นตอนถัดไปก่อนติดตามสมาชิก",
          unscheduled.length,
          "ดีล",
          "ดูดีล",
          { view: "deals", filter: "business-missing" },
        );
      const next = nextAppointment(d, now);
      if (next)
        add(
          thaiDay(next.due) === thaiDay(d.now) ? 1 : 2,
          "นัดติดตามดีลถัดไป",
          next.topic + " · " + dateTime(next.due),
          1,
          "ดีล",
          "เปิดดีล",
          { view: "deals", id: next.id },
        );
    }
  }
  if (can("deal.transfer")) {
    const back = unassignedDeals(d);
    if (back.length)
      add(
        0,
        "เลือก BD รับช่วง",
        [back[0]!.name, back[0]!.topic, "ยืนยันผู้รับใหม่กับสมาชิก"]
          .filter(Boolean)
          .join(" · "),
        back.length,
        "เรื่อง",
        "ตรวจดีล",
        { view: "deals", id: back[0]!.id },
      );
  }
  if (can("deal.income")) {
    const waiting = d.deals.filter(missingReceipt);
    if (waiting.length)
      add(
        1,
        "รอยืนยันรายรับจริง",
        "ตรวจยอดกับหลักฐานรับเงิน",
        waiting.length,
        "ดีล",
        "ตรวจยอด",
        {
          view: "deals",
          filter: "business-income",
          id: waiting.length === 1 ? waiting[0]!.id : undefined,
        },
      );
  }
  if (can("need.reassign") && !solo)
    add(
      0,
      "คำขอติดต่อที่ยังไม่มีผู้รับ",
      "มอบหมายให้ทีมดูแลคุยกับสมาชิก",
      d.needs.filter(
        (n) =>
          !n.owner &&
          !n.callback &&
          !["referred", "closed", "withdrawn"].includes(n.status),
      ).length,
      "เรื่อง",
      "มอบหมาย",
      { view: "needs", filter: "unassigned" },
    );
  if (can("notice.retry"))
    add(
      0,
      "การแจ้งเตือนส่งไม่ถึง",
      "ตรวจช่องทางและเลือกรายการที่จะส่งซ้ำ",
      d.notices.filter((n) => n.status === "failed").length,
      "รายการ",
      "ตรวจการส่ง",
      { view: "notices", filter: "failed" },
    );
  if (can("review.decide"))
    add(
      0,
      "คำร้องรอทบทวนผล",
      "ตรวจหลักฐานก่อนแจ้งผลให้สมาชิก",
      d.reviews.filter((r) => r.state === "pending" && r.by !== d.context.id)
        .length,
      "เรื่อง",
      "ทบทวน",
      { view: "reviews", filter: "pending" },
    );
  if (can("review.decide"))
    add(
      1,
      "รอผู้มีสิทธิ์อีกคนทบทวน",
      "รายการที่คุณแก้เองต้องให้ผู้มีสิทธิ์อีกคนตรวจ",
      d.reviews.filter((r) => r.state === "pending" && r.by === d.context.id)
        .length,
      "เรื่อง",
      "ดูรายการ",
      { view: "reviews", filter: "pending" },
    );
  const rmQueues = new Map(followUps.map((g) => [g.meeting.id, g.people]));
  const handoffs = assignableCalls(d);
  for (const m of d.meetings) {
    const event = m.id;
    const rows = d.invites.filter((i) => i.event === event);
    const detail = m.title + " · " + dateTime(m.starts) + " น.";
    if (
      d.context.role === "E" &&
      can("team.save") &&
      d.context.task === event &&
      (m.state === "done" || m.state === "published")
    ) {
      const marked = new Set(
        d.marks.filter((s) => s.event === event).map((s) => s.group),
      );
      add(
        Date.parse(m.starts) <= now ? 1 : 2,
        "กลุ่มที่คุณยังไม่ได้ประเมิน",
        detail,
        d.teams.filter((g) => g.published > 0 && !marked.has(g.id)).length,
        "กลุ่ม",
        "เปิดการประเมิน",
        { view: "scores", event, tab: "team", filter: "none" },
      );
    }
    if (m.state === "published") {
      if (
        portal &&
        can("attendance.open") &&
        !m.mirror &&
        d.cohort.state !== "alumni"
      ) {
        const remaining = rows.filter((i) => !i.attendance).length;
        const ended = Date.parse(m.ends) <= now;
        if (
          m.checkin === "waiting" &&
          m.required &&
          rows.length &&
          m.starts &&
          thaiDay(m.starts) <= thaiDay(d.now)
        )
          add(
            ended ? 0 : 1,
            ended ? "ยังไม่มีบันทึกเข้าเรียน" : "เตรียมเช็กชื่อวันนี้",
            detail,
            rows.length,
            "คน",
            "เปิดหน้าเช็กชื่อ",
            { view: "attendance", event },
          );
        if (m.checkin === "open" && !remaining)
          add(1, "เช็กชื่อครบแล้ว", detail, 1, "นัด", "ตรวจและปิดรอบ", {
            view: "attendance",
            event,
          });
        if (m.checkin === "closed" && remaining)
          add(
            0,
            "ปิดรอบแล้วแต่ยังมีคนไม่ระบุผล",
            detail,
            remaining,
            "คน",
            "ตรวจรายชื่อ",
            { view: "attendance", event, filter: "missing" },
          );
        if (m.paperDue)
          add(0, "รอตรวจยอดใบเช็กชื่อสำรอง", detail, 1, "นัด", "ตรวจยอด", {
            view: "attendance",
            event,
          });
        if (
          ended &&
          can("event.finish") &&
          m.checkin !== "open" &&
          !m.paperDue &&
          (!m.required || m.checkin === "closed") &&
          (m.checkin !== "closed" || !remaining)
        )
          add(1, "รอจบกิจกรรม", detail, 1, "นัด", "ตรวจกิจกรรม", {
            view: "schedule",
            id: event,
          });
      }
      if (can("attendance.mark") && m.checkin === "open")
        add(
          0,
          "กำลังเช็กชื่อ",
          detail,
          rows.filter((i) => !i.attendance).length,
          "คนที่ยังไม่เช็ก",
          "ลงชื่อ",
          { view: "attendance", event, filter: "missing" },
        );
      if (
        (can("call.assign") || can("call.log")) &&
        awaitingConfirmation(m, now)
      ) {
        const rm = d.context.role === "R";
        if (handoffs.size)
          add(
            d.cohort.operationsOwner ? 2 : 0,
            "มอบหมายคนโทรยืนยันการเข้าร่วม",
            detail,
            rows.filter((i) => handoffs.has(i.id)).length,
            "คน",
            "มอบหมายการโทร",
            { view: "queue", event, filter: "assignable" },
          );
        const rootCare = d.context.role === "X" && !!d.cohort.operationsOwner;
        if (can("call.log") && (d.context.grant || rootCare)) {
          const saved = rows.filter(
            (i) =>
              i.status === "unscheduled" &&
              !i.shadow &&
              !i.attendance &&
              (i.owner ? i.owner === d.context.grant : rootCare) &&
              i.rsvp === "pending" &&
              (!i.working || i.working.mine) &&
              eligible.some((p) => p.id === i.person && !p.paused),
          );
          add(
            1,
            "รอตามคำตอบ · ยังไม่นัดเวลา",
            detail,
            saved.length,
            "คน",
            "เปิดรายชื่อ",
            {
              view: "queue",
              event,
              filter: "unscheduled",
            },
          );
        }
        const due = rm
          ? (rmQueues.get(event) ?? []).map((row) => row.invite)
          : rows.filter(
              (i) =>
                !i.shadow &&
                !i.attendance &&
                i.rsvp === "pending" &&
                i.status === "due",
            );
        const late = due.filter((i) => i.attempts > 0);
        const waiting = rows.filter(
          (i) =>
            !i.shadow &&
            !i.attendance &&
            i.rsvp === "pending" &&
            i.status === "review",
        );
        add(0, "งานโทรที่ต้องตรวจข้อมูล", detail, waiting.length, "คน", "ตรวจคิว", {
          view: "queue",
          event,
          filter: "review",
        });
        add(
          late.length ? 0 : 1,
          rm ? "ตามยืนยันเข้าร่วม " + m.title : "ถึงเวลาติดตามคำตอบ",
          detail + (late.length ? " · นัดติดต่อซ้ำ " + late.length + " คน" : ""),
          due.length,
          "คน",
          "เปิดคิวโทร",
          { view: "queue", event, filter: "due" },
        );
      }
      if (
        can("event.roster") &&
        awaitingConfirmation(m, now) &&
        !can("call.assign")
      )
        add(
          1,
          "ยังไม่ตอบคำเชิญ",
          detail,
          rows.filter((i) => i.rsvp === "pending").length,
          "คน",
          "ดูรายชื่อ",
          { view: "invitations", event, filter: "pending" },
        );
    }
    if (m.state === "done" && can("score.publish")) {
      const marks = d.marks.filter((k) => k.event === event);
      add(
        1,
        "ร่างคะแนนรายบุคคล",
        detail,
        marks.filter(
          (k) =>
            k.person &&
            k.state === "draft" &&
            rows.some((i) => i.person === k.person),
        ).length,
        "คน",
        "ตรวจคะแนน",
        { view: "scores", event, filter: "ready" },
      );
      add(
        1,
        "คะแนนกลุ่มรอประกาศ",
        detail,
        marks.filter(
          (k) =>
            k.group &&
            k.state === "submitted" &&
            k.by !== d.context.id &&
            d.teams.some((t) => t.id === k.group && t.published),
        ).length,
        "กลุ่ม",
        "ตรวจคะแนน",
        { view: "scores", event, tab: "team", filter: "ready" },
      );
    }
  }
  if (can("member.review"))
    add(
      1,
      "ทะเบียนรอพิจารณา",
      "ตรวจสมาชิกเดิมก่อนอนุมัติรหัสผู้เรียน",
      d.people.filter((p) => p.status === "pending").length,
      "คน",
      "ตรวจทะเบียน",
      { view: "members", filter: "pending" },
    );
  if (can("grant.review"))
    add(
      1,
      "คำขอสิทธิ์เจ้าหน้าที่",
      "ตรวจขอบเขตและวันสิ้นสุดของสิทธิ์",
      d.grants.filter(
        (g) =>
          g.state === "requested" &&
          g.requesterId !== d.context.id &&
          g.user !== d.context.id,
      ).length,
      "คำขอ",
      "ตรวจสิทธิ์",
      { view: "permissions", filter: "requested" },
    );
  if (can("member.access")) {
    const inactive = eligible.filter((m) => !m.activated);
    if (d.context.role === "R" && d.cohort.state !== "alumni") {
      const mine = rmOnboarding(d);
      add(
        1,
        "ช่วยสมาชิกเข้า Portal ครั้งแรก",
        "ตรวจบันทึกการแจ้งก่อนติดต่อสมาชิก",
        mine.length,
        "คน",
        "ดูรายชื่อ",
        { view: "members", tab: "access", filter: "mine" },
      );
    } else if (portal) {
      const groups = [
        ["help", "สมาชิกขอความช่วยเหลือเข้า Portal", "ติดต่อกลับเพื่อตรวจปัญหา"],
        ["failed", "แจ้งวิธีเข้า Portal ไม่สำเร็จ", "ตรวจช่องทางติดต่อและแจ้งสมาชิกอีกครั้ง"],
        ["new", "ยังไม่มีบันทึกการแจ้งเข้า Portal", "แจ้งลิงก์ให้สมาชิก แล้วบันทึกช่องทางที่ใช้"],
        ["notified", "แจ้งแล้ว ยังไม่เข้า Portal", "ตรวจรายชื่อก่อนติดต่อซ้ำ"],
      ] as const;
      for (const [filter, title, description] of groups)
        add(
          filter === "new" || filter === "notified" ? 2 : 1,
          title,
          description,
          inactive.filter((m) => accessProgress(m) === filter).length,
          "คน",
          "ตรวจรายชื่อ",
          { view: "members", tab: "access", filter },
        );
    } else
      add(
        2,
        "สมาชิกยังไม่เข้าใช้งาน",
        "ตรวจอายุคำเชิญก่อนออกลิงก์ใหม่",
        inactive.length,
        "คน",
        "ดูคำเชิญ",
        { view: "members", tab: "access" },
      );
  }
  if (
    can("group.place") &&
    d.cohort.features.includes("groups") &&
    (!portal || d.teams.length > 0)
  )
    add(
      2,
      "รอจัดกลุ่มเรียน",
      "จัดทุกคนให้ครบก่อนเผยแพร่กลุ่ม",
      eligible.filter((m) => !m.group).length,
      "คน",
      "จัดกลุ่ม",
      { view: "groups", filter: "unassigned" },
    );
  if (can("event.publish"))
    add(
      2,
      "กิจกรรมฉบับร่าง",
      "ตรวจเวลา สถานที่ และรายชื่อผู้รับก่อนส่ง",
      d.meetings.filter((m) => m.state === "draft").length,
      "นัด",
      "ดูร่าง",
      { view: "schedule", filter: "draft" },
    );
  return tasks.sort((a, b) => a.priority - b.priority);
}

export type WorkAlert = {
  key: string;
  version: string;
  label: string;
  detail: string;
  to: WorkTarget;
  at?: string;
};

// A current-state inbox, not a second store of tasks or a feed of private chats.
export function workAlerts(
  d: OfficeData,
  followUps = rmFollowUps(d),
): WorkAlert[] {
  const alerts: WorkAlert[] = [];
  const { pages, actions } = d.context;
  const now = Date.parse(d.now);
  for (const { meeting, people } of followUps) {
    // One reminder per meeting. Completing a call must not alert the RM again.
    const latest = people.reduce(
      (last, { invite }) => (invite.due > last ? invite.due : last),
      "",
    );
    alerts.push({
      key: "rsvp:" + meeting.id,
      version:
        String(meeting.version) +
        (thaiDay(meeting.starts) === thaiDay(d.now) ? "-today" : ""),
      label: "ตามยืนยันเข้าร่วม " + people.length + " คน",
      detail: meeting.title + " · " + dateTime(meeting.starts) + " น.",
      at: latest || meeting.publishedAt,
      to: { view: "queue", event: meeting.id, filter: "due" },
    });
  }
  if (pages.includes("tasks")) {
    for (const t of d.tasks) {
      if (closed(t) || !(t.mine || t.offeredToMe)) continue;
      const due = taskDue(t);
      const assigned = assignment(t);
      const update = requested(t) && !t.offeredToMe;
      const actor = update ? t.history.at(-1)?.by : assigned;
      const late = Date.parse(due) < now;
      const title = update
        ? "ขอความคืบหน้า"
        : t.offeredToMe
          ? "ขอให้คุณรับช่วง"
          : t.state === "pending"
            ? "มอบหมายให้คุณ"
            : "งานของคุณ";
      alerts.push({
        key: "task:" + t.id,
        version: t.version + (late ? "-late" : ""),
        label: actor && title !== "งานของคุณ" ? actor + " " + title : title,
        detail: [
          t.name,
          t.subject,
          (late ? "เกินกำหนด " : "กำหนด ") + dateTime(due),
          title === "งานของคุณ" && actor && "มอบโดย " + actor,
        ]
          .filter(Boolean)
          .join(" · "),
        at: t.updated,
        to: { view: "tasks", id: t.id },
      });
    }
  }
  if (d.team && pages.includes("team")) {
    for (const job of assignedBoardJobs(d)) {
      const by = d.team.peers.find((p) => p.id === job.from)?.name;
      const late = !!job.due && Date.parse(job.due) < now;
      alerts.push({
        key: "board:" + job.id,
        version: job.state + (late ? "-late" : ""),
        label: by ? by + " มอบงานให้คุณ" : "งานที่ทีมมอบให้",
        detail: [
          job.state === "pending" ? "รอคุณรับงาน" : "กำลังทำ",
          job.due && (late ? "เกินกำหนด " : "กำหนด ") + dateTime(job.due),
        ]
          .filter(Boolean)
          .join(" · "),
        at: job.accepted || job.at,
        to: { view: "team", tab: "board", filter: "mine", id: job.id },
      });
    }
  }
  if (pages.includes("cases")) {
    for (const t of d.cases) {
      if (t.state === "resolved" || !(t.toMe || t.owner === d.context.grant))
        continue;
      const late = !!t.due && Date.parse(t.due) < now;
      if (!t.toMe && !late && t.priority !== "high") continue;
      alerts.push({
        key: "case:" + t.id,
        version: t.updated + (late ? "-late" : ""),
        label: t.toMe
          ? "เคสรอคุณรับช่วง"
          : late
            ? "เคสของคุณเกินกำหนด"
            : "เคสเร่งด่วนของคุณ",
        detail: [t.ref, t.canOpen && t.subject, t.due && dateTime(t.due)]
          .filter(Boolean)
          .join(" · "),
        at: t.updated,
        to: t.canOpen
          ? { view: "cases", id: t.id }
          : { view: "cases", filter: t.toMe ? "received" : "mine" },
      });
    }
  }
  const handoffs = handoffAlerts(d);
  for (const { key, at, title, detail, to } of handoffs)
    alerts.push({ key, at, label: title, version: at, detail, to });
  if (pages.includes("deals") && canSeeDealQueue(d)) {
    const handedOff = new Set(
      handoffs.filter((a) => a.to.view === "deals").map((a) => a.to.id),
    );
    const bd = d.context.role === "B";
    const next = bd && nextAppointment(d, now);
    for (const t of d.deals) {
      if (handedOff.has(t.id)) continue;
      const late = overdue(t, now);
      const fresh =
        bd &&
        t.stage === "new" &&
        t.awaitingAcceptance === undefined &&
        !t.paused;
      if (!late && !fresh && t !== next) continue;
      const today = t === next && thaiDay(t.due) === thaiDay(d.now);
      alerts.push({
        key: "deal:" + t.id,
        version: t.version + (late ? "-late" : today ? "-today" : ""),
        label: late
          ? "ดีลเกินนัด " + age(t.due, now)
          : fresh
            ? "ดีลใหม่ที่คุณรับผิดชอบ"
            : today
              ? "นัดติดตามดีลวันนี้"
              : "นัดติดตามดีลถัดไป",
        detail: [
          t.topic,
          d.context.role !== "B" && t.assigned,
          t.due && dateTime(t.due),
        ]
          .filter(Boolean)
          .join(" · "),
        at: late ? t.due : t.updated,
        to: { view: "deals", id: t.id },
      });
    }
  }
  if (
    actions.includes("member.assign") &&
    pages.includes("members") &&
    !rootCoversAll(d)
  ) {
    if (actions.includes("member.dispatch")) {
      const blocked = d.people.filter(
        (p) => delegatedToManager(p) && p.rmHandoff?.unstaffed,
      );
      if (blocked[0])
        alerts.push({
          key: "manager:unstaffed",
          version: blocked
            .map((p) => p.id + p.rmHandoff?.at)
            .sort()
            .join(","),
          label: "หัวหน้าทีมยังไม่มี RM ที่รับงานได้",
          detail:
            blocked[0].rmHandoff!.name + " · รอจัดคน " + blocked.length + " คน",
          at: blocked[0].rmHandoff!.at,
          to:
            blocked.length === 1
              ? { view: "members", id: blocked[0].id }
              : { view: "members", filter: "dispatched" },
        });
    }
    const rows = assignmentQueue(d);
    const directed = rows.filter(delegatedToManager);
    for (const person of directed) {
      const route = person.rmHandoff!;
      alerts.push({
        key: "manager:" + person.id,
        version: route.at + (route.unstaffed ? ":waiting" : ""),
        label: route.unstaffed ? "รอคุณประสานเพิ่ม RM" : "ส่งให้คุณจัด RM",
        detail: person.name + " · ส่งโดย " + route.by,
        at: route.at,
        to: { view: "members", id: person.id },
      });
    }
    const unclaimed = rows.filter((p) => !delegatedToManager(p));
    const m = unclaimed[0];
    if (m)
      alerts.push({
        key: "unassigned",
        version: unclaimed
          .map((p) => p.id)
          .sort()
          .join(","),
        label: d.cohort.operationsOwner
          ? "สมาชิกที่ Root ดูแลอยู่"
          : "ยังไม่ได้มอบหมาย RM",
        detail:
          m.name +
          (unclaimed.length > 1
            ? " และอีก " + (unclaimed.length - 1) + " คน"
            : ""),
        at: m.created,
        to: { view: "members", filter: "unassigned" },
      });
  }
  for (const person of rmGreetings(d)) {
    const intro = person.introduction!;
    alerts.push({
      key: "intro:" + person.id,
      version: intro.at,
      label: "แนะนำตัวกับสมาชิกที่รับดูแล",
      detail: person.name + " · มอบหมายโดย " + intro.by,
      at: intro.at,
      to: {
        view: "chats",
        tab: "direct",
        section: "introduction",
        id: "rm." + person.id,
      },
    });
  }
  const waiting = rmOnboarding(d);
  const latestAssignment = new Map<string, { id: string; at: string }>();
  if (waiting.length) {
    // History is newest first. Older records predate the owner field.
    for (const h of d.history) {
      if (
        h.type === "assignment" &&
        (!h.owner || h.owner === d.context.grant) &&
        !latestAssignment.has(h.person)
      )
        latestAssignment.set(h.person, h);
    }
  }
  for (const m of waiting) {
    const state = accessProgress(m);
    const assigned = latestAssignment.get(m.id);
    alerts.push({
      key: "access:" + m.id,
      version: [assigned?.id, state, m.accessAt].join("/"),
      label:
        state === "help"
          ? "สมาชิกต้องการความช่วยเหลือ"
          : state === "failed"
            ? "ตรวจช่องทางติดต่ออีกครั้ง"
            : state === "notified"
              ? "แจ้งแล้ว รอเข้าใช้ครั้งแรก"
              : "ช่วยสมาชิกเข้า Portal ครั้งแรก",
      detail: m.name + " · " + (m.student || m.code),
      at:
        assigned && assigned.at > (m.accessAt ?? "")
          ? assigned.at
          : m.accessAt || m.created,
      to: { view: "members", id: m.id, tab: "access", filter: "mine" },
    });
  }
  if (pages.includes("knowledge") && d.knowledge?.revision) {
    const { revision, updatedAt, updatedBy } = d.knowledge;
    alerts.push({
      key: "knowledge",
      version: String(revision),
      label: "แนวทางทีมฉบับที่ " + revision,
      detail: updatedBy ? "เผยแพร่โดย " + updatedBy : "เปิดอ่านแนวทางล่าสุด",
      at: updatedAt,
      to: { view: "knowledge" },
    });
  }
  return alerts.sort(
    (a, b) =>
      Number(b.key === "knowledge") - Number(a.key === "knowledge") ||
      (b.at || "").localeCompare(a.at || ""),
  );
}
