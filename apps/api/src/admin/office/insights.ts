import { journeys } from "./business-journey.js";
import { responseStats } from "./service-times.js";
import type {
  Dimension,
  FollowUp,
  Insight,
  Invite,
  LessonResult,
  LessonRule,
  Post,
  Meeting,
  Need,
  OfficeData,
  Poll,
  Pulse,
  Scale,
  Timeline,
} from "@c2t/types/office";
import { type Ctx, type Facts, extra, eventMeta } from "./facts.js";
import {
  awaitingAcceptance,
  contactAllowed,
  type DealMeta,
} from "./deal-access.js";
import type { CaseMeta } from "./case-access.js";
import { historicalResponses } from "./polls.js";
import { finished } from "./follow-ups.js";

type DealFact = {
  id: string;
  createdAt: Date;
  updatedAt: Date;
  stage: string;
  ownerId: string | null;
  nextAt: Date | null;
  enrollmentId: string;
};
export function percentiles(values: number[], p: number) {
  const v = values.slice().sort((a, b) => a - b);
  if (!v.length) return undefined;
  const i = (v.length - 1) * p;
  return Math.round(
    v[Math.floor(i)]! + (v[Math.ceil(i)]! - v[Math.floor(i)]!) * (i % 1),
  );
}
export function rollups(
  meetings: Meeting[],
  rows: Invite[],
  polls: Poll[],
): LessonResult[] {
  return meetings
    .filter((m) => ["published", "done"].includes(m.state))
    .map((m) => {
      const roster = rows.filter((r) => r.event === m.id);
      const absent = roster.filter((i) => i.attendance === "absent").length;
      const here = roster.filter((i) =>
        ["present", "late"].includes(i.attendance),
      );
      const unknown = roster.filter((i) => !i.attendance).length;
      const forms = polls.filter(
        (r) =>
          r.event === m.id && ["open", "paused", "closed"].includes(r.status),
      );
      const closed = forms.filter((r) => r.status === "closed");
      return {
        id: m.id,
        title: m.title,
        starts: m.starts,
        type: m.type,
        required: m.required,
        state:
          m.checkin === "closed" && (unknown || m.paperDue)
            ? "review"
            : m.checkin,
        eligible: roster.length,
        present: here.length,
        late: roster.filter((i) => i.attendance === "late").length,
        leave: roster.filter((i) => i.attendance === "excused").length,
        absent,
        unknown,
        confirmed: roster.filter((i) => i.rsvp === "yes").length,
        missed: roster.filter(
          (i) => i.rsvp === "yes" && i.attendance === "absent",
        ).length,
        kept: here.filter((i) => i.rsvp === "yes").length,
        survey: sum(
          closed,
          (r) => r.completed,
          (r) => r.recipients,
        ),
        rounds: forms.length,
        closedRounds: closed.length,
      };
    })
    .sort((a, b) => a.starts.localeCompare(b.starts));
}
const sum = <T>(
  rows: T[],
  count: (x: T) => number,
  base: (x: T) => number,
): Scale =>
  rows.reduce(
    (s, x) => ({ count: s.count + count(x), base: s.base + base(x) }),
    { count: 0, base: 0 },
  );
export function activityStats(lessons: LessonResult[], rows: Invite[]) {
  const ids = new Set(
    lessons.filter((x) => x.required && x.state === "closed").map((x) => x.id),
  );
  const runs = new Map<string, { present: number; missed: number }>();
  for (const e of ids)
    for (const i of rows.filter((v) => v.event === e)) {
      const s = runs.get(i.person) || { present: 0, missed: 0 };
      if (["late", "present"].includes(i.attendance)) s.present++;
      s.missed = i.attendance === "absent" ? s.missed + 1 : 0;
      runs.set(i.person, s);
    }
  const values = Array.from(runs.values());
  return {
    learnerCount: values.length,
    attended: values.filter((v) => v.present).length,
    noVisits: values.filter((v) => !v.present).length,
    repeat: values.filter((v) => v.present > 1).length,
    absentTwice: values.filter((v) => v.missed >= 2).length,
  };
}
const hour = 3600000,
  day = 24 * hour;
function taskStats(tasks: FollowUp[], time: number) {
  const rows = tasks.filter((j) => j.state !== "cancelled");
  const due = rows.filter((j) => Date.parse(j.firstDue) <= time);
  const closed = due.filter(
    (j) => j.state === "done" && j.ended && j.ended <= j.firstDue,
  );
  const open = rows.filter((j) => !finished(j));
  const waiting = open.filter(
    (j) => j.state === "pending" || j.state === "returned",
  );
  const waits = rows
    .filter((j) => j.accepted)
    .map((j) =>
      Math.max(0, (Date.parse(j.accepted!) - Date.parse(j.created)) / 60000),
    );
  const late = due.filter(
    (j) => j.state === "done" && j.ended && j.ended > j.firstDue,
  );
  const result: Dimension[] = [
    {
      id: "onTime",
      name: "ปิดทันกำหนดเดิม",
      value: closed.length,
      total: due.length,
      unit: "งาน",
      note: "รวมงานเลยกำหนดที่ยังไม่ปิด ตัดงานยกเลิกออก",
    },
    { id: "lateFinish", name: "ปิดล่าช้า", value: late.length, unit: "งาน" },
    {
      id: "dueOpen",
      name: "เลยกำหนดเดิมและยังไม่ปิด",
      value: due.filter((j) => !finished(j)).length,
      unit: "งาน",
      note: "รวมงานที่เลื่อนนัดแล้ว",
    },
    {
      id: "waiting",
      name: "รอรับหรือถูกส่งคืน",
      value: waiting.length,
      unit: "งาน",
    },
    {
      id: "overdue",
      name: "เกินนัดล่าสุด",
      value: open.filter((j) => Date.parse(j.due) < time).length,
      unit: "งาน",
    },
    {
      id: "reopened",
      name: "งานที่เปิดซ้ำ",
      value: rows.filter((t) =>
        t.history.some((h) => h.action === "เปิดงานอีกครั้ง"),
      ).length,
      unit: "งาน",
    },
  ];
  if (waiting.length)
    result.push({
      id: "age",
      name: "งานรอรับที่เก่าที่สุด",
      value: Math.floor(
        (time - Math.min(...waiting.map((j) => Date.parse(j.updated)))) / 60000,
      ),
      unit: "นาที",
    });
  if (waits.length)
    result.push({
      id: "median",
      name: "เวลามัธยฐานถึงรับงาน",
      value: percentiles(waits, 0.5)!,
      unit: "นาที",
      note: "จาก " + waits.length + " งาน ตั้งแต่มอบหมายครั้งแรกถึงการรับครั้งล่าสุด",
    });
  return result;
}

export function pipeline(
  f: Facts,
  rows: DealFact[],
  time: number,
  showRequests: boolean,
  scope: string = "X",
) {
  const needs = f.list<Need>("need");
  const deals = rows.map((row) => {
    const m = f.get<DealMeta>("deal", row.id);
    return {
      ...row,
      stage: m?.stage ?? row.stage,
      meta:
        !m || (scope === "B" && !row.ownerId)
          ? undefined
          : {
              ...m,
              value:
                scope === "B" && m.assignment && !m.assignment.hasEstimate
                  ? undefined
                  : m.value,
              income:
                scope === "X"
                  ? f.get<{ amount: number }>("income", row.id)?.amount
                  : undefined,
            },
    };
  });
  const unique = (xs: string[]) => new Set(xs).size;
  const active = deals.filter(
    (x) =>
      !extra(f, x.enrollmentId).paused &&
      !["won", "lost", "withdrawn"].includes(x.stage),
  );
  const settled = deals.filter((x) => ["won", "lost"].includes(x.stage));
  const won = deals.filter((x) => x.stage === "won");
  const incoming = active.filter((x) => {
    const need = x.meta && f.get<Need>("need", x.meta.need);
    return (
      x.meta &&
      need &&
      need.person === x.enrollmentId &&
      need.deal === x.id &&
      contactAllowed(need, x.meta, x.ownerId, x.stage, time) &&
      awaitingAcceptance(x.meta, x.ownerId, x.stage)
    );
  });
  const business: Dimension[] = [];
  if (showRequests) {
    const callbacks = needs.filter((n) => n.callback);
    business.push(
      {
        id: "requests",
        name: "สมาชิกขอติดต่อ",
        value: unique(callbacks.map((x) => x.person)),
        unit: "คน",
        note: callbacks.length + " คำขอ",
      },
      {
        id: "noRm",
        name: "คำขอที่ไม่มีเจ้าของ",
        value: callbacks.filter(
          (n) =>
            !n.owner && !["referred", "closed", "withdrawn"].includes(n.status),
        ).length,
        unit: "เรื่อง",
      },
      {
        id: "permission",
        name: "รอยืนยันขอบเขตส่งต่อ",
        value: needs.filter((x) => x.status === "consent").length,
        unit: "เรื่อง",
      },
      {
        id: "sources",
        name: "ขอให้ติดต่อจากแบบสำรวจ",
        value: callbacks.filter((n) => n.source === "survey").length,
        unit: "เรื่อง",
      },
    );
  }
  business.push(
    {
      id: "all",
      name: "ส่งให้ BD",
      value: deals.length,
      unit: "ดีล",
      note: unique(deals.map((x) => x.enrollmentId)) + " คนไม่ซ้ำ",
    },
    {
      id: "unassigned",
      name: "ยังไม่มอบหมาย BD",
      value: active.filter((x) => !x.ownerId).length,
      unit: "ดีล",
    },
    { id: "new", name: "รอ BD รับเรื่อง", value: incoming.length, unit: "ดีล" },
    {
      id: "missing",
      name: "ยังไม่นัดครั้งต่อไป",
      value: active.filter((x) => !x.nextAt).length,
      unit: "ดีล",
    },
    {
      id: "overdue",
      name: "เกินนัดติดตาม",
      value: active.filter((x) => x.nextAt && x.nextAt.getTime() < time).length,
      unit: "ดีล",
    },
    {
      id: "won",
      name: "ปิดสำเร็จในดีลที่ทราบผล",
      value: won.length,
      total: settled.length,
      unit: "ดีล",
      note: "นับเฉพาะชนะและแพ้ แยกดีลเปิดและถอนความยินยอม",
    },
  );
  if (incoming.length)
    business.push({
      id: "age",
      name: "รอรับนานที่สุด",
      value: Math.floor(
        (time -
          Math.min(
            ...incoming.map((d) =>
              d.meta?.assignment
                ? Date.parse(d.meta.assignment.at)
                : d.createdAt.getTime(),
            ),
          )) /
          hour,
      ),
      unit: "ชม.",
    });
  const closedDays = settled
    .filter((d) => d.meta?.closedAt)
    .map((d) => (Date.parse(d.meta!.closedAt!) - d.createdAt.getTime()) / day);
  if (closedDays.length)
    business.push({
      id: "cycle",
      name: "เวลาปิดดีลมัธยฐาน",
      value: percentiles(closedDays, 0.5)!,
      unit: "วัน",
      note: "จาก " + closedDays.length + " ดีลที่มีเวลาปิด",
    });
  for (const [field, name, items] of [
    ["value", "มูลค่าดีลเปิดที่ประเมินแล้ว", active],
    ["value", "มูลค่าดีลชนะที่ยืนยัน", won],
    ["income", "รายรับ C2T ที่ยืนยัน", won],
  ] as const) {
    const known = items.filter((x) => typeof x.meta?.[field] === "number");
    if (scope === "L" || (field === "income" && scope !== "X")) continue;
    if (known.length)
      business.push({
        id: name,
        name,
        value: known.reduce((total, x) => total + x.meta![field]!, 0),
        unit: "บาท",
        note: "มีข้อมูล " + known.length + " จาก " + items.length + " ดีล",
      });
    if (items.length > known.length)
      business.push({
        id: name + "-unknown",
        name: "ยังไม่ระบุ" + name,
        value: items.length - known.length,
        unit: "ดีล",
      });
  }
  const counts = (keys: string[]) =>
    [...new Set(keys)]
      .map((label) => ({
        label,
        count: keys.filter((x) => x === label).length,
      }))
      .sort((a, b) => b.count - a.count);
  return {
    business,
    journey: showRequests
      ? journeys(f, needs, deals, time, scope === "V")
      : undefined,
    stages: counts(deals.map((d) => d.stage)),
    losses: counts(
      deals
        .filter((d) => d.stage === "lost")
        .map((d) => d.meta?.loss || "ไม่ระบุสาเหตุ"),
    ),
  };
}

export function waves(polls: Poll[]): Pulse[] {
  return polls
    .filter((p) => !["draft", "scheduled"].includes(p.status))
    .map((p) => ({
      id: p.id,
      event: p.event,
      title: p.title,
      state: p.status,
      until: p.deadline,
      sent: p.recipients,
      completed: p.completed,
      callback: p.callback,
      ratings: (p.questions || [])
        .filter((q) => q.type === "rating")
        .flatMap((q) => {
          if (p.confidential && p.status !== "closed") return [];
          const depends = q.condition;
          const shown = p.answers.filter(
            (a) => !depends || a.values?.[depends.id]?.includes(depends.value),
          );
          const values = shown
            .flatMap((a) => a.values?.[q.id] || [])
            .map(Number)
            .filter((x) => x >= 1 && x <= 5);
          if (values.length < 5) return [];
          return [
            {
              name: q.title,
              shown: shown.length,
              distribution: [1, 2, 3, 4, 5].map(
                (v) => values.filter((x) => x === v).length,
              ),
              count: values.length,
              sum: values.reduce((a, b) => a + b, 0),
              max: 5,
            },
          ];
        }),
    }));
}

function afterCourse(
  c: Ctx,
  d: OfficeData,
  rows: Invite[],
  meetings: Meeting[],
  time: number,
  members: Set<string>,
) {
  const end = Date.parse(d.cohort.ends);
  if (!Number.isFinite(end) || d.cohort.state !== "alumni") return [];
  const evidence: { person: string; at: string }[] = [
    ...c.f.list<Need>("need").filter((n) => n.callback),
    ...c.f
      .list<Post>("post")
      .flatMap((x) =>
        x.member && x.status === "published"
          ? [{ person: x.member, at: x.at }]
          : [],
      ),
    ...c.f
      .list<{
        at: string;
        room: string;
        staff: boolean;
        hidden?: boolean;
        by: string;
      }>("chatPost")
      .flatMap((x) =>
        !x.staff &&
        !x.hidden &&
        (x.room.startsWith("class.") || x.room.startsWith("main."))
          ? [{ person: x.by, at: x.at }]
          : [],
      ),
  ];
  for (const i of rows)
    if (["late", "present"].includes(i.attendance)) {
      const e = meetings.find((x) => x.id === i.event);
      if (
        e &&
        ["published", "done"].includes(e.state) &&
        e.checkin === "closed" &&
        !c.f.get("paper", e.id)
      )
        evidence.push({ person: i.person, at: e.starts });
    }
  function plusMonths(m: number) {
    const date = new Date(end + 7 * hour),
      day = date.getUTCDate();
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + m);
    const month = date.getUTCMonth();
    date.setUTCDate(day);
    if (date.getUTCMonth() !== month) date.setUTCDate(0);
    return date.getTime() - 7 * hour;
  }
  return [3, 6, 12]
    .filter((m) => plusMonths(m) <= time)
    .map((month) => ({
      month,
      people: members.size,
      returned: new Set(
        evidence
          .filter(
            (e) =>
              members.has(e.person) &&
              Date.parse(e.at) >= plusMonths(month - 1) &&
              Date.parse(e.at) < plusMonths(month),
          )
          .map((e) => e.person),
      ).size,
    }));
}

export async function insights(
  c: Ctx,
  d: OfficeData,
  meetings: Meeting[],
  invites: Invite[],
  polls: Poll[],
  deals: DealFact[],
  members: Set<string>,
  live: Map<string, string>,
  membership: Map<string, string>,
  otherCohorts: Map<string, Facts>,
) {
  const { f, a } = c,
    time = Date.parse(d.now);
  const all = ["X", "V", "L"].includes(a.role);
  const seeDelivery = all || a.role === "P" || a.role === "D";
  const rows = a.role === "H" ? d.invites : a.role === "B" ? [] : invites;
  const validPolls = seeDelivery
    ? polls.filter((p) => eventMeta(f, p.event).state !== "cancelled")
    : [];
  const lessons = rollups(
    a.role === "B"
      ? []
      : meetings.map((m) => ({ ...m, paperDue: !!f.get("paper", m.id) })),
    rows,
    validPolls,
  );
  const stats = activityStats(lessons, rows);
  const events = new Set(
    lessons.filter((e) => e.state === "closed").map((e) => e.id),
  );
  const engagement: Dimension[] = [];
  const history: Insight["history"] = [];
  if (seeDelivery) {
    const used = [...members].filter((id) => extra(f, id).activated);
    engagement.push(
      {
        id: "activated",
        name: "เปิดใช้บัญชีแล้ว",
        value: used.length,
        total: members.size,
        unit: "คน",
      },
      {
        id: "active",
        name: "เข้าใช้ใน 30 วัน",
        value: used.filter(
          (id) => Date.parse(extra(f, id).lastSeen || "") >= time - 30 * day,
        ).length,
        total: members.size,
        unit: "คน",
      },
    );
    const attended = new Set(
      rows
        .filter(
          (i) =>
            events.has(i.event) && ["present", "late"].includes(i.attendance),
        )
        .map((i) => i.person),
    );
    const replies = new Set(
      validPolls
        .filter((p) => !p.confidential)
        .flatMap((p) => p.answers.map((ans) => ans.person)),
    );
    engagement.push({
      id: "silent",
      name: "เคยมาแต่ไม่เคยตอบแบบที่ได้รับ",
      value: [...attended].filter(
        (id) =>
          !replies.has(id) &&
          validPolls.some(
            (p) =>
              !p.confidential &&
              p.status === "closed" &&
              p.eligible?.includes(id),
          ),
      ).length,
      unit: "คน",
      note: "เฉพาะรอบที่ระบุตัวและปิดแล้ว",
    });
    const sessions = otherCohorts.size
      ? await c.tx.programmeSession.findMany({
          where: { cohortId: { in: [...otherCohorts.keys()] } },
          select: {
            id: true,
            cohortId: true,
            title: true,
            startsAt: true,
            endsAt: true,
            venue: true,
            description: true,
            attendance: { select: { enrollmentId: true, status: true } },
            round: {
              select: {
                eligibleIds: true,
                state: true,
                closesAt: true,
                replies: {
                  where: { status: "submitted" },
                  select: { enrollmentId: true },
                },
              },
            },
          },
        })
      : [];
    const byCourse = new Map<string, typeof sessions>();
    for (const session of sessions) {
      const group = byCourse.get(session.cohortId) ?? [];
      group.push(session);
      byCourse.set(session.cohortId, group);
    }
    for (const course of d.courses) {
      let list = lessons;
      let answers: Scale;
      const other = otherCohorts.get(course.id);
      if (other) {
        const ms = byCourse.get(course.id) ?? [];
        const checked = new Map(
          ms.flatMap((e) =>
            e.attendance.map(
              (a) => [e.id + ":" + a.enrollmentId, a.status] as const,
            ),
          ),
        );
        list = rollups(
          ms.map((e) => ({
            id: e.id,
            title: e.title,
            starts: e.startsAt.toISOString(),
            ends: e.endsAt.toISOString(),
            venue: e.venue,
            description: e.description,
            ...eventMeta(other, e.id),
            paperDue: !!other.get("paper", e.id),
          })),
          other.list<Invite>("invite").map((i) => ({
            ...i,
            attendance: checked.get(i.id) || i.attendance,
          })),
          [],
        );
        const totals = historicalResponses(other, ms);
        answers = { count: totals.completed, base: totals.sent };
      } else {
        answers = sum(
          validPolls.filter((p) => p.status === "closed"),
          (p) => p.completed,
          (p) => p.recipients,
        );
      }
      const mandatory = list.filter((e) => e.required && e.state === "closed");
      history.push({
        id: course.id,
        name: "รุ่น " + course.number + " · " + course.label,
        started: course.starts,
        approved: course.count,
        lessons: mandatory.length,
        returns: sum(
          mandatory,
          (r) => r.present,
          (r) => r.eligible,
        ),
        answers,
      });
    }
  }
  const tasks =
    all || a.role === "H"
      ? taskStats(a.role === "H" ? d.tasks : f.list<FollowUp>("follow"), time)
      : [];
  if (all) {
    const cases = await c.tx.supportRequest.findMany({
      where: {
        enrollment: { cohortId: c.cohort },
        status: { not: "resolved" },
      },
    });
    const open = cases.filter(
      (t) => (f.get<CaseMeta>("case", t.id)?.waiting || "staff") === "staff",
    );
    tasks.push({
      id: "cases",
      name: "เคสรอเจ้าหน้าที่",
      value: open.length,
      unit: "เคส",
    });
    if (open.length)
      tasks.push({
        id: "oldest",
        name: "เคสรอทีมที่เก่าที่สุด",
        value: Math.max(
          0,
          Math.floor(
            (time -
              Math.min(
                ...open.map((t) =>
                  Date.parse(
                    f.get<CaseMeta>("case", t.id)?.updated ||
                      t.createdAt.toISOString(),
                  ),
                ),
              )) /
              60000,
          ),
        ),
        unit: "นาที",
      });
    const calls = f.list<Timeline>("log").filter((x) => x.type === "call");
    tasks.push({
      id: "calls",
      name: "บันทึกการติดตาม",
      value: calls.length,
      unit: "ครั้ง",
      note: new Set(calls.map((x) => x.person)).size + " คนไม่ซ้ำ",
    });
  }
  const allowedDeals =
    a.role === "B"
      ? deals.filter((t) => d.deals.some((x) => !x.paused && x.id === t.id))
      : deals;
  const publicPolls = waves(validPolls);
  if (a.role === "D") publicPolls.forEach((p) => (p.callback = 0));
  return {
    lessons,
    service: all ? await responseStats(c, time, percentiles) : undefined,
    ...stats,
    responses: publicPolls,
    answered: new Set(
      validPolls
        .filter((p) => p.status === "closed" && !p.confidential)
        .flatMap((x) => x.answers.map((y) => y.person)),
    ).size,
    tasks,
    ...(all || a.role === "B"
      ? pipeline(f, allowedDeals, time, all, a.role)
      : { stages: [], losses: [], business: [] }),
    engagement,
    community: [],
    history,
    groups: !seeDelivery
      ? []
      : [...live].flatMap(([id, name]) => {
          const size = [...membership].filter(
            ([person, group]) => group === id && members.has(person),
          ).length;
          const list = rows.filter(
            (s) =>
              s.cohortGroup === id &&
              events.has(s.event) &&
              eventMeta(f, s.event).required,
          );
          const visits = list.filter((i) =>
            ["late", "present"].includes(i.attendance),
          );
          const hosted = meetings.flatMap((m) => {
            if (!events.has(m.id)) return [];
            const hosts =
              f
                .get<LessonRule>("lessonRule", m.id)
                ?.hosts.map((h) => h.group) ??
              (m.hostGroup ? [m.hostGroup] : []);
            if (!hosts.includes(id)) return [];
            return [
              new Set(
                rows
                  .filter(
                    (i) =>
                      i.event === m.id &&
                      i.cohortGroup &&
                      !hosts.includes(i.cohortGroup) &&
                      ["present", "late"].includes(i.attendance),
                  )
                  .map((i) => i.person),
              ).size,
            ];
          });
          if (a.role === "V" && new Set(list.map((x) => x.person)).size < 5)
            return [];
          return [
            {
              id,
              name,
              size,
              presence: { count: visits.length, base: list.length },
              visitors: new Set(visits.map((x) => x.person)).size,
              hosts: hosted.length,
              external: hosted.reduce((v, t) => v + t, 0),
            },
          ];
        }),
    alumni: seeDelivery ? afterCourse(c, d, rows, meetings, time, members) : [],
  } satisfies Insight;
}
