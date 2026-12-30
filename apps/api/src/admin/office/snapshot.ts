import { canReadMeeting } from "./materials.js";
import { canRemind, contactIndex } from "./event-outreach.js";
import { sentByManager } from "./notifications.js";
import { readKnowledge } from "./knowledge.js";
import { pendingNamedReviews, projectInvitations } from "./invitations.js";
import { readBrief } from "../deal-record.js";
import { projectNetwork } from "./network.js";
import { dealThreads } from "./deal-conversation.js";
import { projectTeam } from "./team.js";
import { visiblePlans } from "./work-plans.js";
import { assistantDrafts } from "./assistant-drafts.js";
import { gradebook } from "./gradebook.js";
import { directThreads } from "./direct.js";
import { directory, roomSnapshot, roomMetrics } from "./rooms.js";
import { validGrant } from "../policy.js";
import { taskViews } from "./follow-ups.js";
import { readPolls, visiblePolls } from "./polls.js";
import { insights } from "./insights.js";
import type {
  OfficeData,
  OfficeContext,
  CaseItem,
  Course,
  Person,
  Invite,
  Meeting,
  Need,
  Notice,
  Timeline,
  Mark,
  Deal,
  Review,
  Post,
  Team,
  Metric,
  GrantRow,
} from "@c2t/types/office";
import {
  type Ctx,
  extra,
  now,
  eventMeta,
  assignedTo,
  fmtStudent,
  callClaim,
  holdsCall,
  statusFor,
  keyFor,
  found,
} from "./facts.js";
import { academicWrite, matrix, catalogue } from "./access.js";
import { courseIndex } from "./course-index.js";

import { caseAccess, caseSource, type CaseMeta } from "./case-access.js";
import {
  awaitingAcceptance,
  canJoinDealChat,
  contactAllowed,
  publicDeal,
  type DealMeta,
} from "./deal-access.js";
import { readReview } from "./deal-review.js";

export type SurveyMeta = { title: string; question: string; visible: boolean };
export type PersonalMark = {
  base: number;
  bonus: number;
  reason: string;
  by: string;
  published?: number;
};
const byTime = (a: { at: string }, b: { at: string }) =>
  b.at.localeCompare(a.at);
function activeCall(c: Ctx, i: Invite) {
  const claim = callClaim(c, i);
  return claim
    ? {
        working: {
          by: claim.by,
          until: claim.until,
          mine: holdsCall(c, claim),
        },
      }
    : {};
}
async function accessDetails(c: Ctx, d: OfficeData) {
  const { tx, sys, a, cohort } = c;
  if (!a.pages.includes("permissions")) return;
  d.matrix = matrix;
  d.catalogue = catalogue;
  const full = a.role === "X" || a.role === "S";
  const rows = await tx.staffGrant.findMany({
    where: {
      OR: [{ cohortId: cohort }, ...(full ? [{ cohortId: null }] : [])],
      ...(!full ? { requestedBy: a.id } : {}),
    },
    orderBy: { createdAt: "desc" },
  });
  const people = await tx.administrator.findMany({
    orderBy: { contact: "asc" },
  });
  const staffName = (id: string | null) =>
    id
      ? (sys.get<string>("name", id) ??
        people.find((p) => p.id === id)?.contact ??
        "เจ้าหน้าที่")
      : "";
  const effective = full
    ? (
        await tx.staffGrant.findMany({
          where: {
            state: "active",
            startsAt: { lte: new Date() },
            OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
            administrator: { enabled: true },
          },
        })
      ).filter(validGrant)
    : [];
  const roleSummary = full
    ? effective.filter((g) => !g.cohortId || g.cohortId === cohort)
    : await tx.staffGrant.findMany({
        where: {
          cohortId: cohort,
          state: "active",
          ...(a.role === "H" ? { team: a.team } : {}),
          startsAt: { lte: new Date() },
          OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
        },
      });
  d.accounts = people
    .filter((p) => full || p.enabled)
    .map((p) => {
      const special = sys.get<{
        role: "X" | "Y";
        cohort?: string;
        expires?: string;
      }>("trust", p.id);
      const roles: string[] = roleSummary
        .filter(
          (r) =>
            r.administratorId === p.id &&
            r.state === "active" &&
            r.startsAt <= new Date() &&
            (!r.endsAt || r.endsAt > new Date()),
        )
        .map((r) => r.role);
      if (
        full &&
        special &&
        (!special.expires || Date.parse(special.expires) > Date.now()) &&
        (special.role === "X" || special.cohort === cohort)
      )
        roles.push(special.role);
      return {
        id: p.id,
        name: staffName(p.id),
        protected: !!special,
        enabled: p.enabled,
        contact: full ? p.contact : "",
        roles: p.enabled ? [...new Set(roles)] : [],
        scopes:
          full && p.enabled
            ? effective
                .filter((g) => g.administratorId === p.id)
                .map((g) => ({
                  id: g.id,
                  role: g.role as GrantRow["role"],
                  cohort: g.cohortId || "",
                  team: g.team || "",
                  language: g.queue || "",
                  task: g.taskId || "",
                  from: g.startsAt.toISOString(),
                  until: g.endsAt?.toISOString() || "",
                  reviewer: staffName(g.reviewedBy),
                }))
            : undefined,
      };
    });
  d.grants = rows.map((g): GrantRow => ({
    id: g.id,
    user: g.administratorId,
    name: staffName(g.administratorId),
    role: g.role,
    team: g.team ?? "",
    language: g.queue ?? "",
    task: g.taskId ?? "",
    until: g.endsAt?.toISOString() ?? "",
    reason: g.reason,
    state: g.state,
    requester: staffName(g.requestedBy),
    reviewer: staffName(g.reviewedBy),
    requesterId: g.requestedBy ?? "",
    reviewerId: g.reviewedBy ?? "",
    appliedBy: staffName(g.appliedBy),
    from: g.startsAt.toISOString(),
    evidence: g.evidence ?? "",
  }));
  if (full) {
    const audit = await tx.staffAction.findMany({
      where: {
        cohortId: cohort,
        ...(a.role === "S"
          ? {
              OR: [
                { action: { startsWith: "staff." } },
                { action: { startsWith: "grant." } },
              ],
            }
          : {}),
      },
      orderBy: { occurredAt: "desc" },
      take: 500,
    });
    d.audit = audit.map((r) => ({
      id: r.id,
      who: staffName(r.administratorId),
      at: r.occurredAt.toISOString(),
      action: r.action,
      item: r.entityId,
      reason: r.reason ?? "",
      role: r.permission ?? "",
    }));
  }
}
export async function project(
  c: Ctx,
  contexts: OfficeContext[],
): Promise<OfficeData> {
  const { tx, a, f, cohort, sys } = c;
  const is = (...r: string[]) => r.includes(a.role);
  const can = (key: OfficeContext["pages"][number]) => a.pages.includes(key);
  const { courses: index, otherCohorts } = await courseIndex(
    tx,
    contexts.filter((x) => x.role === a.role),
    {
      current: f,
      history: can("report") && is("X", "V", "L", "P", "D"),
      network: can("network") && is("X"),
    },
  );
  const course = found(index.get(cohort));
  const courses: Course[] = [];
  for (const row of index.values()) {
    if (
      is("M") &&
      (row.scoreMode === "hidden" ||
        (row.scoreMode === "end" && !row.scoreReleased))
    )
      row.features = row.features.filter((v) => v !== "scores");
    if (is("M", "B", "Y")) delete row.operationsOwner;
    courses.push(
      is("S", "C", "R", "B", "H", "Y", "E", "M")
        ? {
            ...row,
            count: 0,
            events: 0,
            capacity: 0,
            coordinator: "",
            threshold: 0,
            maxBonus: 0,
          }
        : is("V")
          ? { ...row, coordinator: "" }
          : row,
    );
  }
  courses.sort((x, y) => x.number - y.number);
  const selected = found(courses.find((x) => x.id === cohort));
  const data: OfficeData = {
    tasks: [],
    eventStats: [],
    workloads: [],
    context:
      selected.state === "alumni"
        ? { ...a, actions: a.actions.filter((x) => !academicWrite(x)) }
        : a,
    cohort: selected,
    courses,
    now: now(),
    version: f.version,
    people: [],
    staff: [],
    meetings: [],
    invites: [],
    teams: [],
    history: [],
    cases: [],
    assistantDrafts: [],
    workDrafts: [],
    needs: [],
    deals: [],
    notices: [],
    surveys: [],
    marks: [],
    reviews: [],
    posts: [],
    accounts: [],
    grants: [],
    audit: [],
    metrics: [],
    matrix: [],
    catalogue: [],
  };
  if (can("knowledge")) data.knowledge = readKnowledge(sys);
  await accessDetails(c, data);
  if (is("S")) {
    data.workDrafts = visiblePlans(c, data);
    return data;
  }
  const enrolled = new Map<string, string[]>();
  if (is("P", "D", "X", "V", "L")) {
    const ids = courses.map((row) => row.id);
    const enrollments = await tx.enrollment.findMany({
      where: { cohortId: { in: ids }, status: "approved" },
      select: { memberId: true, cohortId: true },
    });
    if (is("X", "P", "L"))
      for (const entry of enrollments) {
        const previous = enrolled.get(entry.memberId) || [];
        previous.push(entry.cohortId);
        enrolled.set(entry.memberId, previous);
      }
    const published = await tx.programmeSession.findMany({
      where: { cohortId: { in: ids }, publishedAt: { not: null } },
      select: { id: true },
    });
    const distinctEvents = new Set(
      published.map(
        (row) =>
          sys.get<{ host: string }>("shared-event", row.id)?.host ?? row.id,
      ),
    );
    data.overall = {
      people: new Set(enrollments.map((e) => e.memberId)).size,
      enrollments: enrollments.length,
      events: distinctEvents.size,
      groups: await tx.publishedGroup.count({
        where: { cohortId: { in: ids } },
      }),
    };
  }
  const members = await tx.enrollment.findMany({
    where: { cohortId: cohort },
    select: {
      id: true,
      memberId: true,
      status: true,
      studentNumber: true,
      createdAt: true,
      team: true,
      rmGrantId: true,
      careCoverGrantId: true,
      careCoverUntil: true,
      careReadThrough: true,
      member: { select: { displayName: true, contact: true } },
      placement: { select: { groupId: true } },
    },
  });
  // A batch shares one timestamp. Keep the spreadsheet order stable across
  // reloads so the default approval preview matches the numbers assigned.
  members.sort(
    (left, right) =>
      (left.studentNumber ?? Number.MAX_SAFE_INTEGER) -
        (right.studentNumber ?? Number.MAX_SAFE_INTEGER) ||
      (right.createdAt?.getTime() ?? 0) - (left.createdAt?.getTime() ?? 0) ||
      (extra(f, left.id).importRow ?? 0) -
        (extra(f, right.id).importRow ?? 0) ||
      left.id.localeCompare(right.id),
  );
  const people = new Map(members.map((m) => [m.id, m]));
  const allowed = new Set(
    members.filter((m) => assignedTo(a, f, m)).map((e) => e.id),
  );
  const loaded = new Map(
    (
      await tx.publishedGroupMembership.findMany({
        where: { cohortId: cohort },
      })
    ).map((x) => [x.enrollmentId, x.groupId]),
  );
  const findName = (id: string) =>
    c.staff.find((x) => x.id === id || x.account === id)?.name ??
    sys.get<string>("name", id) ??
    "";
  const memberRole = is("M");
  const inviteRows = f.list<Invite>("invite");
  const calls = new Set(
    inviteRows.filter((i) => i.owner === a.grant).map((i) => i.person),
  );
  const eligible = (id: string) =>
    allowed.has(id) ||
    (is("C") && calls.has(id) && people.get(id)?.team === a.team);
  data.staff = c.staff.filter(
    (s) =>
      is("X", "L", "P") ||
      (is("H") && (s.team === a.team || s.role === "B")) ||
      (is("R") && (s.id === a.grant || s.role === "B")) ||
      (is("M") && s.id === people.get(a.id)?.rmGrantId) ||
      (is("B") && s.account === a.id) ||
      (is("C") && s.id === a.grant),
  );
  if (is("X"))
    for (const p of await tx.administrator.findMany({
      where: { enabled: true },
    })) {
      if (
        sys.get<{ role: string; cohort: string }>("trust", p.id)?.role ===
          "Y" &&
        sys.get<{ cohort: string }>("trust", p.id)?.cohort === cohort
      )
        data.staff.push({
          id: p.id,
          account: p.id,
          name: findName(p.id),
          role: "Y",
          team: "",
          language: "",
        });
    }
  data.people = members
    .filter((m) => eligible(m.id))
    .map((m): Person => {
      const p = extra(f, m.id);
      const restricted = is("D", "C");
      const route =
        !m.rmGrantId && is("X", "L", "H")
          ? f.get<Person["rmHandoff"]>("rmHandoff", m.id)
          : undefined;
      const manager =
        route &&
        c.staff.find(
          (s) => s.role === "H" && s.id === route.manager && s.team === m.team,
        );
      const introduction = f.get<Person["introduction"]>("introduction", m.id);
      return {
        id: m.id,
        memberId: restricted ? "" : m.memberId,
        enrolledCohorts: enrolled.get(m.memberId),
        code: restricted ? "" : (p.code ?? m.memberId),
        student: fmtStudent(m.studentNumber, course.number),
        name: m.member.displayName,
        contact: is("D") ? "" : (m.member.contact ?? ""),
        company: restricted ? "" : (p.company ?? ""),
        language: p.language ?? "zh",
        hours: p.hours ?? "",
        status: m.status,
        owner: is("C", "D") ? "" : (m.rmGrantId ?? ""),
        assigned: is("C", "D") ? "" : findName(m.rmGrantId ?? ""),
        group: is("M", "C") ? "" : (m.placement?.groupId ?? ""),
        liveGroup:
          is("C") ||
          (memberRole &&
            (!course.features.includes("groups") || !course.published))
            ? ""
            : (loaded.get(m.id) ?? ""),
        team: m.team,
        created: m.createdAt?.toISOString() ?? "",
        activated: !!p.activated,
        ...(!p.activated && a.actions.includes("member.access")
          ? {
              // Old demo invitations did not prove external delivery.
              accessState:
                process.env.C2T_POSTGRES_URL &&
                (p.accessState === "sent" || p.accessState === "expired")
                  ? "new"
                  : p.accessUntil && Date.parse(p.accessUntil) <= Date.now()
                    ? "expired"
                    : (p.accessState ?? "new"),
              accessUntil: process.env.C2T_POSTGRES_URL
                ? undefined
                : p.accessUntil,
              accessAt:
                process.env.C2T_POSTGRES_URL &&
                (p.accessState === "sent" || p.accessState === "expired")
                  ? undefined
                  : p.accessAt,
            }
          : {}),
        reason: is("P", "X", "L") ? (p.reason ?? "") : "",
        card: restricted ? "" : (p.card ?? ""),
        certificate: is("D", "P", "M", "X") ? (p.certificate ?? "") : "",
        certified: is("D", "P", "M", "X") && !!p.certified,
        preferred: p.preferred,
        ...(is("X", "L", "H", "R")
          ? {
              ...(route
                ? {
                    rmHandoff: {
                      ...route,
                      name: manager?.name ?? route.name,
                      inactive: !manager,
                      unstaffed:
                        !!manager &&
                        !c.staff.some(
                          (s) => s.role === "R" && s.team === m.team,
                        ),
                    },
                  }
                : {}),
              ...(introduction?.owner === m.rmGrantId ? { introduction } : {}),
              paused: p.paused,
              ...(p.coverage &&
              p.coverageTo &&
              p.coverageTo > now() &&
              c.staff.some((s) => s.id === p.coverage)
                ? { coverage: p.coverage, coverageTo: p.coverageTo }
                : {}),
              interests: p.interests,
              lastSeen: p.lastSeen,
              extraTo: p.extraTo,
            }
          : {}),
      };
    });
  await projectInvitations(tx, data.context, data.people);
  if (data.cohort.state !== "alumni")
    data.namedReviews = await pendingNamedReviews(tx, data.context);
  const sessions = await tx.programmeSession.findMany({
    where: { cohortId: cohort },
    orderBy: { startsAt: "asc" },
  });
  const sessionIds = sessions.map((s) => s.id);
  const meetings = sessions.map((e): Meeting => ({
    id: e.id,
    title: e.title,
    publishedAt: e.publishedAt?.toISOString(),
    venue: e.venue,
    description: e.description,
    starts: e.startsAt.toISOString(),
    ends: e.endsAt.toISOString(),
    ...eventMeta(f, e.id),
    ...(memberRole ? { followUpAt: undefined } : {}),
    ...(is("X", "P", "D") && f.get("paper", e.id) ? { paperDue: true } : {}),
  }));
  data.meetings = meetings.filter((e) => canReadMeeting(c, e.id, e.state));
  if (a.actions.includes("draft.save"))
    data.assistantDrafts = assistantDrafts(c, data.meetings, selected.count);
  const attendance = await tx.classAttendance.findMany({
    where: { sessionId: { in: sessionIds } },
  });
  const checked = new Map(
    attendance.map((x) => [keyFor(x.sessionId, x.enrollmentId), x.status]),
  );
  const contacts = can("queue") ? contactIndex(f) : undefined;
  const starts = new Map(sessions.map((s) => [s.id, s.startsAt.getTime()]));
  const tick = Date.now();
  function outreach(invite: Invite) {
    if (!contacts || invite.shadow) return {};
    const summary = contacts.get(invite.id);
    const ready =
      people.get(invite.person)?.status === "approved" &&
      !checked.has(invite.id) &&
      canRemind(c, invite, starts.get(invite.event) ?? 0, summary, tick);
    return summary || ready
      ? { outreach: { ...summary, ...(ready ? { canRemind: true } : {}) } }
      : {};
  }
  data.invites = inviteRows
    .filter((i) =>
      is("C")
        ? i.owner === a.grant && eligible(i.person)
        : allowed.has(i.person) && (!is("R") || i.owner === a.grant),
    )
    .map((i) => ({
      ...i,
      ...outreach(i),
      ...(a.actions.includes("call.log") ? activeCall(c, i) : {}),
      status: checked.has(i.id) && i.rsvp === "pending" ? "hold" : statusFor(i),
      assigned: i.owner
        ? findName(i.owner)
        : is("X", "L") && data.cohort.operationsOwner
          ? "Root ดูแลอยู่"
          : "",
      attendance: checked.get(i.id) ?? i.attendance,
      ...(is("P", "D", "M")
        ? {
            attempts: 0,
            last: "",
            outcome: "",
            note: undefined,
            owner: "",
            assigned: "",
            due: "",
          }
        : {}),
    }));
  const log = f.list<Timeline>("log").sort(byTime);
  if (can("history") || memberRole)
    data.history = log.filter(
      (h) =>
        !h.caseId &&
        !h.deal &&
        (memberRole
          ? h.visible &&
            h.person === a.id &&
            (course.features.includes("scores") || h.type !== "score")
          : is("C")
            ? h.owner === a.grant && eligible(h.person)
            : allowed.has(h.person) &&
              (!is("H") || h.type === "call" || h.type === "assignment")),
    );
  if (can("cases") || memberRole) {
    const cases = await tx.supportRequest.findMany({
      where: { enrollment: { cohortId: cohort } },
      include: { enrollment: true },
      orderBy: { createdAt: "desc" },
    });
    for (const t of cases) {
      const info = f.get<CaseMeta>("case", t.id) ?? {
        type: "general",
        priority: "normal",
        updated: t.createdAt.toISOString(),
      };
      const { show, canOpen, canAnswer, canTake, toMe } = caseAccess(
        a,
        info,
        t,
        t.enrollment,
        f,
      );
      if (!show || (!canOpen && t.status === "resolved")) continue;
      const messages = canOpen
        ? log
            .filter((l) => l.caseId === t.id && (!memberRole || l.visible))
            .reverse()
        : [];
      data.cases.push({
        id: t.id,
        ref: t.reference,
        ...(memberRole && canOpen && t.clientRequestId
          ? { clientRequestId: t.clientRequestId }
          : {}),
        person: canOpen ? t.enrollmentId : "",
        personName: canOpen
          ? (people.get(t.enrollmentId)?.member.displayName ?? "")
          : "",
        initiator: canOpen ? info.initiator : undefined,
        source:
          canOpen && !memberRole
            ? caseSource(info, t.clientRequestId)
            : undefined,
        event: canOpen ? info.event : undefined,
        answered: canOpen && !memberRole && !!t.answer,
        ...(!memberRole
          ? {
              emergencyUntil: canOpen ? info.takeoverUntil : undefined,
              offered: info.offered,
              offeredName: findName(info.offered ?? ""),
              toMe,
              waiting: info.offered
                ? "team"
                : (info.waiting ?? (t.answer ? "member" : "staff")),
              due: info.due,
            }
          : {}),
        subject: canOpen
          ? t.subject
          : info.type === "general"
            ? "เรื่องทั่วไป"
            : "ผู้ดูแลส่วนตัว",
        category: t.category,
        language: t.language,
        state: t.status,
        priority: info.priority,
        owner: memberRole ? "" : info.takeover || t.ownerGrantId || "",
        ownerName: info.takeover
          ? "Root Admin"
          : findName(t.ownerGrantId ?? ""),
        at: t.createdAt.toISOString(),
        updated: info.updated,
        description: canOpen ? t.description : "",
        type: info.type,
        parent: info.parent,
        messages,
        canOpen,
        canAnswer,
        canTake,
      } satisfies CaseItem);
    }
    data.cases.sort((x, y) => y.updated.localeCompare(x.updated));
  }
  const needs = f.list<Need>("need").sort(byTime);
  if (can("team")) data.team = await projectTeam(c, data.cases);
  if (can("needs") || memberRole)
    data.needs = needs
      .filter(
        (n) =>
          allowed.has(n.person) &&
          (!n.followUp || (is("R") && n.owner === a.grant)) &&
          (!is("H") || !!n.deal || !!readReview(f, n.id)) &&
          (!memberRole || n.callback || n.consent || n.status === "consent"),
      )
      .map((n) =>
        memberRole
          ? {
              ...n,
              description: "",
              owner: "",
              consentBy: undefined,
              recordedBy: undefined,
              recipient: undefined,
              review: undefined,
            }
          : {
              ...n,
              description: n.followUp
                ? (f.get<string>("rmMemo", n.id) ?? "")
                : is("H")
                  ? ""
                  : n.description,
              review:
                is("X", "L", "H") || (is("R") && n.owner === a.grant)
                  ? readReview(f, n.id)
                  : undefined,
            },
      );
  const deals = await tx.businessDeal.findMany({
    include: { brief: is("X", "B") },
    where: {
      officeManaged: true,
      enrollment: { cohortId: cohort },
      ...(is("B") ? { ownerId: a.id } : {}),
    },
    orderBy: { updatedAt: "desc" },
  });
  if (can("deals"))
    for (const t of deals) {
      const m = f.get<DealMeta>("deal", t.id);
      if (!m || !publicDeal(a, m, t.ownerId, allowed.has(t.enrollmentId)))
        continue;
      const need = f.get<Need>("need", m.need);
      if (!need || need.person !== t.enrollmentId || need.deal !== t.id)
        continue;
      const stage = m.stage ?? t.stage;
      const contact = contactAllowed(need, m, t.ownerId, stage);
      const person = people.get(t.enrollmentId);
      const partner = is("Y");
      if (
        (partner || is("B")) &&
        !contact &&
        !(
          is("B") &&
          need.consent &&
          need.status === "closed" &&
          ["won", "lost"].includes(m.stage ?? t.stage)
        )
      )
        continue;
      const paused = !!extra(f, t.enrollmentId).paused;
      if (person?.status !== "approved" || paused) {
        if (partner) continue;
        data.deals.push({
          id: t.id,
          person: "",
          name: paused ? "พักการติดต่อ" : "พักสิทธิ์การเรียน",
          contact: "",
          topic: "พักการติดตาม · " + t.id.slice(-8),
          description: paused
            ? "สมาชิกขอพักการติดต่อ รอสมาชิกอนุญาตให้ติดต่ออีกครั้งก่อนดำเนินการต่อ"
            : "จะติดตามต่อได้เมื่อสมาชิกกลับมาเรียนและยังอนุญาตให้ติดต่อ",
          contactAllowed: false,
          canJoinChat: false,
          awaitingAcceptance: false,
          owner: t.ownerId ?? "",
          assigned: findName(t.ownerId ?? ""),
          stage: m.stage ?? t.stage,
          next: "",
          due: "",
          updated: t.updatedAt.toISOString(),
          version: t.version,
          need: "",
          history: [],
          paused: true,
        });
        continue;
      }
      const privateDeal = is("X") || (is("B") && t.ownerId === a.id);
      const history = log.filter((h) => {
        if (h.deal !== t.id) return false;
        if (partner) return h.type === "partner" && h.owner === a.id;
        if (is("B") && m.assignment)
          return h.visible && h.dealAssignment === m.assignment.key;
        return privateDeal || h.visible;
      });
      data.deals.push({
        id: t.id,
        person: partner || is("B") ? "" : t.enrollmentId,
        name: partner
          ? ""
          : !is("B") || contact
            ? (person?.member.displayName ?? "")
            : "ปิดข้อมูลติดต่อ",
        contact: partner || !contact ? "" : (person?.member.contact ?? ""),
        topic: partner ? "งานที่ได้รับมอบหมาย" : t.topic,
        description: partner ? (m.partnerNote ?? "") : m.description,
        owner: partner ? "" : (t.ownerId ?? ""),
        assigned: partner ? "" : t.ownerId ? findName(t.ownerId) : "",
        stage,
        ...(!partner
          ? {
              openedAt: t.createdAt.toISOString(),
              assignedAt: t.ownerId ? m.assignment?.at : undefined,
              released: !t.ownerId && !is("B") ? m.released : undefined,
              acceptedAt: t.ownerId ? m.assignment?.acceptedAt : undefined,
              awaitingAcceptance:
                contact && awaitingAcceptance(m, t.ownerId, stage),
              rmName: person.rmGrantId ? findName(person.rmGrantId) : undefined,
              canJoinChat: canJoinDealChat(
                c,
                person,
                need,
                m,
                t.ownerId,
                stage,
              ),
              contactAllowed: contact,
            }
          : {}),
        next: partner ? "" : (t.nextStep ?? ""),
        due: partner ? "" : (t.nextAt?.toISOString() ?? ""),
        updated: t.updatedAt.toISOString(),
        version: t.version,
        need: partner ? "" : m.need,
        history,
        ...(privateDeal
          ? {
              brief:
                contact && (is("X") || !m.assignment || m.assignment.hasBrief)
                  ? readBrief(t.brief)
                  : undefined,
              partner: m.partner,
              partnerUntil: m.partnerUntil,
              partnerNote: m.partnerNote,
              value:
                is("X") || !m.assignment || m.assignment.hasEstimate
                  ? m.value
                  : undefined,
              income: is("X")
                ? f.get<{ amount: number }>("income", t.id)?.amount
                : undefined,
              receipts: is("X")
                ? f
                    .list<{
                      deal: string;
                      amount: number;
                      by: string;
                      at: string;
                      evidence: string;
                    }>("incomeLog")
                    .filter((r) => r.deal === t.id)
                    .map((r) => ({ ...r, by: findName(r.by) }))
                : undefined,
              loss: m.loss,
            }
          : partner
            ? { partnerUntil: m.partnerUntil }
            : {}),
      } satisfies Deal);
    }
  const notices = f.list<Notice>("notice").sort(byTime);
  if (can("notices") || memberRole)
    data.notices = notices.filter((n) =>
      memberRole
        ? n.person === a.id &&
          ["sent", "read"].includes(n.status) &&
          (n.type !== "score" || course.features.includes("scores"))
        : allowed.has(n.person) &&
          (!is("H") || sentByManager(c, n)) &&
          (is("X") ||
            !["message", "ticket", "need", "deal", "score"].includes(n.type)),
    );
  const groups = await tx.cohortGroup.findMany({
    where: { cohortId: cohort },
    orderBy: { name: "asc" },
  });
  const groupScores = f.list<Mark>("groupScore");
  const liveGroups = new Map(
    (await tx.publishedGroup.findMany({ where: { cohortId: cohort } })).map(
      (g) => [g.groupId, g.name],
    ),
  );
  const showLive = memberRole || is("E", "H", "R", "L");
  if (
    can("groups") ||
    can("scores") ||
    is("L") ||
    (memberRole &&
      course.features.includes("groups") &&
      course.published &&
      loaded.has(a.id))
  )
    data.teams = groups
      .filter((g) => !showLive || liveGroups.has(g.id))
      .map((g): Team => ({
        id: g.id,
        name: showLive ? liveGroups.get(g.id)! : g.name,
        count: is("P", "X", "D")
          ? members.filter(
              (e) => e.placement?.groupId === g.id && e.status === "approved",
            ).length
          : 0,
        limit: showLive ? 0 : (f.get<number>("limit", g.id) ?? 0),
        published: [...loaded.values()].filter((group) => group === g.id)
          .length,
        score:
          is("X", "D", "M") && course.features.includes("scores")
            ? groupScores
                .filter((r) => r.group === g.id)
                .reduce((n, r) => n + (r.published ?? 0), 0)
            : undefined,
      }));
  const marks = await tx.classMark.findMany({
    where: { sessionId: { in: sessionIds } },
  });
  if (can("scores") || (memberRole && course.features.includes("scores"))) {
    for (const m of marks) {
      if (!allowed.has(m.enrollmentId)) continue;
      const id = keyFor(m.sessionId, m.enrollmentId);
      const info = f.get<PersonalMark>("personalScore", id);
      const released = info?.published ?? (m.published ? m.points : undefined);
      if (memberRole && released === undefined) continue;
      data.marks.push({
        id,
        person: m.enrollmentId,
        event: m.sessionId,
        group: "",
        points: memberRole ? released! : (info?.base ?? m.points),
        bonus: memberRole ? 0 : (info?.bonus ?? 0),
        reason: memberRole ? "" : (info?.reason ?? ""),
        state: m.published || memberRole ? "released" : "draft",
        version: m.version,
        by: memberRole ? "" : (info?.by ?? ""),
        published: released,
      });
    }
    if (!memberRole)
      data.marks.push(
        ...groupScores.filter(
          (g) => !is("E") || (g.event === a.task && g.by === a.id),
        ),
      );
  }
  const surveys = await readPolls(c);
  data.surveys = visiblePolls(c, surveys, allowed);
  if (
    is("D", "X") ||
    (is("P") && can("scores")) ||
    (memberRole && course.features.includes("scores"))
  ) {
    data.gradebook = await gradebook(c, surveys);
    const board = data.gradebook.board;
    if (board)
      for (const g of data.teams)
        g.score = board.rows.find((x) => x.group === g.id)?.points;
    for (const t of data.gradebook.transcripts) {
      const person = data.people.find((x) => x.id === t.person);
      if (person) person.certified = t.certified;
    }
  }
  taskViews(c, people, data);
  if (can("reviews") || memberRole) {
    data.reviews = f
      .list<Review>("review")
      .filter((r) =>
        memberRole
          ? r.person === a.id &&
            (course.features.includes("scores") ||
              !["appeal", "score"].includes(r.kind))
          : is("P")
            ? !["appeal", "score"].includes(r.kind)
            : true,
      )
      .map((r) =>
        memberRole ? { ...r, details: undefined, newValue: undefined } : r,
      )
      .sort(byTime);
  }
  if (
    !process.env.C2T_POSTGRES_URL &&
    (can("community") || (memberRole && course.features.includes("community")))
  )
    data.posts = [...f.list<Post>("post"), ...sys.list<Post>("global")]
      .filter(
        (p) =>
          !memberRole ||
          (p.status === "published" &&
            (["cohort", "global"].includes(p.audience) ||
              (course.published &&
                course.features.includes("groups") &&
                p.audience === loaded.get(a.id)))),
      )
      .sort(byTime);
  if (can("report")) {
    const metrics: Metric[] = [];
    if (!is("B")) {
      const roster = is("H") ? data.invites : inviteRows;
      data.eventStats = meetings
        .filter((m) => m.state === "published" || m.state === "done")
        .map((m) => {
          const list = roster.filter((i) => i.event === m.id);
          const present = (i: Invite) =>
            ["late", "present"].includes(checked.get(i.id) ?? i.attendance);
          const answered = list.filter(
            (i) => !["pending", "info"].includes(i.rsvp),
          );
          const confirmed = list.filter((i) => i.rsvp === "yes");
          const due = list.filter(
            (i) => i.rsvp === "pending" && statusFor(i) === "due",
          );
          return {
            id: m.id,
            title: m.title,
            starts: m.starts,
            target: m.target === "all" ? "ทั้งรุ่น" : "เฉพาะกลุ่ม",
            invited: list.length,
            responded: answered.length,
            confirmed: confirmed.length,
            attendedConfirmed: confirmed.filter(present).length,
            present: list.filter(present).length,
            absent: list.filter(
              (i) => (checked.get(i.id) ?? i.attendance) === "absent",
            ).length,
            missing: list.filter((i) => !(checked.get(i.id) || i.attendance))
              .length,
            failed: list.filter((i) => i.delivery === "failed").length,
            due: due.length,
            later: list.filter(
              (i) => i.rsvp === "pending" && statusFor(i) === "later",
            ).length,
            review: list.filter((i) => i.status === "review").length,
            unassigned: due.filter((i) => !i.owner).length,
          };
        });
    }
    if (is("X", "L", "H")) {
      const operators = data.staff.filter(
        (s) => s.role === "R" || s.role === "C",
      );
      data.workloads = [
        ...operators,
        {
          id: "",
          name: data.cohort.operationsOwner ? "Root ดูแลอยู่" : "รอมอบหมาย",
        },
      ].map((s) => {
        const assigned = data.people.filter(
          (m) => m.status === "approved" && m.owner === s.id,
        );
        const rows = data.invites.filter(
          (i) => i.owner === s.id && i.rsvp === "pending",
        );
        const due = rows.filter((i) => i.status === "due");
        return {
          id: s.id || "unassigned",
          name: s.name,
          assigned: assigned.length,
          due: due.length,
          late: due.filter((i) => i.attempts && Date.parse(i.due) < Date.now())
            .length,
          unreached: assigned.filter(
            (p) =>
              !log.some(
                (h) =>
                  h.person === p.id && ["call", "message"].includes(h.type),
              ),
          ).length,
          waiting: data.cases.filter(
            (t) => t.state !== "resolved" && t.owner === s.id,
          ).length,
        };
      });
    }
    const add = (
      category: string,
      label: string,
      value: number,
      total?: number,
      page?: PageKeyMetric,
      filter?: string,
    ) =>
      metrics.push({
        category,
        label,
        value,
        total,
        page: !is("V") && page && can(page) ? page : undefined,
        filter: !is("V") ? filter : undefined,
      });
    const all = is("V", "X"),
      active = members.filter(
        (e) => e.status === "approved" && (!is("H") || e.team === a.team),
      );
    if (!is("B")) {
      add(
        "ทะเบียน",
        "ผู้เรียนที่อนุมัติแล้ว",
        active.length,
        is("H") ? undefined : course.capacity,
        "members",
        "approved",
      );
      add(
        "ทะเบียน",
        "ยังไม่เข้าใช้งาน",
        active.filter((m) => !extra(f, m.id).activated).length,
        active.length,
        "members",
        "inactive",
      );
      if (is("X", "P", "D", "V") && course.features.includes("groups"))
        add(
          "ทะเบียน",
          "รอจัดกลุ่ม",
          active.filter((m) => !m.placement).length,
          active.length,
          "groups",
          "unassigned",
        );
      if (is("P", "X", "V"))
        add(
          "ทะเบียน",
          "รอตรวจข้อมูล",
          members.filter((e) => e.status === "pending").length,
          undefined,
          "members",
          "pending",
        );
      if (all || is("H", "L", "P"))
        add(
          "การดูแล",
          "รอผู้ดูแลหลัก",
          active.filter((m) => !m.rmGrantId).length,
          active.length,
          "members",
          "unassigned",
        );
      if (!is("H")) {
        add(
          "กิจกรรม",
          "เผยแพร่แล้ว",
          meetings.filter((s) => s.state === "published").length,
          meetings.length,
          "schedule",
          "published",
        );
        add(
          "กิจกรรม",
          "ส่งไม่ถึง",
          notices.filter((n) => n.status === "failed").length,
          notices.length,
          "notices",
          "failed",
        );
        add(
          "การเรียน",
          "มาเรียนหรือมาสาย",
          attendance.filter((x) => ["present", "late"].includes(x.status))
            .length,
          attendance.length,
          "attendance",
        );
        add(
          "การเรียน",
          "ตอบแบบสำรวจรอบที่ปิดแล้ว",
          surveys
            .filter((s) => s.status === "closed")
            .reduce((sum, s) => sum + s.completed, 0),
          surveys
            .filter((s) => s.status === "closed")
            .reduce((sum, s) => sum + s.recipients, 0),
          "surveys",
        );
      }
      if (all || is("H", "L")) {
        const rows = is("H") ? data.invites : inviteRows;
        add(
          "การดูแล",
          "ต้องติดต่อทุกนัด",
          rows.filter((i) => i.rsvp === "pending" && statusFor(i) === "due")
            .length,
          undefined,
        );
        add(
          "การดูแล",
          "นัดโทรภายหลัง",
          rows.filter((i) => i.rsvp === "pending" && statusFor(i) === "later")
            .length,
          undefined,
        );
        add(
          "การดูแล",
          "ต้องให้หัวหน้าตรวจ",
          rows.filter((x) => x.status === "review").length,
          undefined,
        );
      }
      if (all || is("D"))
        add(
          "การเรียน",
          "รอทบทวน",
          f.list<Review>("review").filter((r) => r.state === "pending").length,
          undefined,
          "reviews",
          "pending",
        );
      if (all || is("D"))
        add(
          "การเรียน",
          "เผยแพร่คะแนนแล้ว",
          marks.filter((x) => x.published).length,
          marks.length,
          "scores",
        );
      if (all || is("L")) {
        add(
          "คุณภาพข้อมูล",
          "คำขอที่ยังไม่มีผู้ดูแล",
          needs.filter(
            (n) =>
              !n.owner &&
              !["referred", "closed", "withdrawn"].includes(n.status),
          ).length,
          undefined,
          "needs",
          "unassigned",
        );
        add(
          "คุณภาพข้อมูล",
          "งานโทรยังไม่มีผู้รับผิดชอบ",
          inviteRows.filter(
            (i) => !i.owner && i.rsvp === "pending" && i.status !== "hold",
          ).length,
        );
        add(
          "ธุรกิจ",
          "คำขอให้ติดต่อกลับ",
          needs.filter((n) => n.callback).length,
          needs.length,
          "needs",
        );
        add(
          "ธุรกิจ",
          "เรื่องที่รออนุญาต",
          needs.filter((n) => n.status === "consent").length,
          needs.length,
          "needs",
          "consent",
        );
        add(
          "ธุรกิจ",
          "พร้อมส่งต่อ",
          needs.filter(
            (n) =>
              n.status === "ready" &&
              !extra(f, n.person).paused &&
              (n.until ? Date.parse(n.until) > Date.now() : !!n.recipient),
          ).length,
          needs.length,
          "needs",
          "ready",
        );
      }
      if (all)
        add(
          "สมาชิกภาพ",
          "ผู้ที่กลับมาใช้ใน 30 วัน",
          active.filter(
            (e) =>
              Date.parse(extra(f, e.id).lastSeen ?? "") >
              Date.now() - 2592000000,
          ).length,
          active.length,
        );
    }
    if (all || is("B", "L")) {
      const rows = is("V")
        ? deals.map((t) => {
            const detail = f.get<DealMeta>("deal", t.id);
            const need = detail && f.get<Need>("need", detail.need);
            const stage = detail?.stage ?? t.stage;
            return {
              stage,
              owner: t.ownerId,
              awaitingAcceptance: !!(
                detail &&
                need &&
                contactAllowed(need, detail, t.ownerId, stage) &&
                awaitingAcceptance(detail, t.ownerId, stage)
              ),
              paused:
                people.get(t.enrollmentId)?.status !== "approved" ||
                !!extra(f, t.enrollmentId).paused,
              due: t.nextAt?.toISOString(),
            };
          })
        : data.deals;
      add(
        "ธุรกิจ",
        "ปิดไม่สำเร็จ",
        rows.filter((t) => t.stage === "lost").length,
        rows.length,
        "deals",
        "lost",
      );
      add(
        "ธุรกิจ",
        "เกินนัดติดตาม",
        rows.filter(
          (t) =>
            !t.paused &&
            t.due &&
            Date.parse(t.due) < Date.now() &&
            !["won", "lost", "withdrawn"].includes(t.stage),
        ).length,
        rows.length,
        "deals",
        "overdue",
      );
      add(
        "ธุรกิจ",
        "รอข้อมูลจาก RM",
        rows.filter((t) => !t.paused && t.stage === "returned").length,
        rows.length,
        "deals",
        "returned",
      );
      add("ธุรกิจ", "ส่งต่อแล้ว", rows.length, undefined, "deals");
      add(
        "ธุรกิจ",
        "ปิดสำเร็จ",
        rows.filter((t) => t.stage === "won").length,
        rows.length,
        "deals",
        "won",
      );
      add(
        "ธุรกิจ",
        "ยังไม่มอบหมาย BD",
        rows.filter(
          (t) =>
            !t.paused &&
            !t.owner &&
            !["won", "lost", "withdrawn"].includes(t.stage),
        ).length,
        rows.length,
        "deals",
        "new",
      );
      add(
        "ธุรกิจ",
        "รอ BD รับเรื่อง",
        rows.filter((t) => !t.paused && t.awaitingAcceptance).length,
        rows.length,
        "deals",
        "pickup",
      );
    }
    data.insights = await insights(
      c,
      data,
      meetings,
      inviteRows.map((i) => ({
        ...i,
        attendance: checked.get(i.id) || i.attendance,
      })),
      surveys,
      deals,
      new Set(members.filter((m) => m.status === "approved").map((m) => m.id)),
      liveGroups,
      loaded,
      otherCohorts,
    );
    for (const step of data.insights.journey?.waiting || []) {
      const visible = new Set(
        (step.key === "pickup" ? data.deals : data.needs).map((x) => x.id),
      );
      step.records = step.records?.filter((id) => visible.has(id));
    }
    data.metrics = metrics;
  }
  if (is("R", "B")) data.dealChats = dealThreads(c, people, deals);
  if (can("chats") || (data.insights && is("X", "D", "P", "L", "V"))) {
    const dir = await directory(c);
    if (can("chats"))
      data.chat = roomSnapshot(c, dir, await directThreads(c, people));
    if (memberRole && data.chat)
      data.chat.threads.push(...dealThreads(c, people, deals));
    if (data.insights && is("X", "D", "P", "L", "V"))
      data.insights.community = roomMetrics(c, dir);
  }
  if (can("network"))
    data.network = await projectNetwork(c, data, otherCohorts, enrolled);
  data.workDrafts = visiblePlans(c, data);
  return data;
}
type PageKeyMetric = NonNullable<Metric["page"]>;
