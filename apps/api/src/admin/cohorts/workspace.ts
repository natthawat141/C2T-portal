import { sessionImpacts } from "../session-impact.js";
import { ownedTickets } from "./ticket-history.js";
import { readBrief } from "../deal-record.js";
import { ForbiddenException, NotFoundException } from "@nestjs/common";
import { cardNumber } from "../../member/profile.js";
import { allows, current, live, inRole, type Tx } from "../policy.js";

export async function workspace(tx: Tx, staff: string, cohortId: string) {
  const gs = (await current(tx, staff)).filter((g) => g.cohortId === cohortId);
  if (!gs.length) throw new ForbiddenException();
  const cohort = await tx.cohort.findUnique({
    where: { id: cohortId },
    select: { id: true, number: true, label: true },
  });
  if (!cohort) throw new NotFoundException();
  const full = gs.some((g) => allows(g, "MEM02", { cohortId }));
  const lead = inRole(gs, "L");
  const teams = gs.flatMap((g) => (g.role === "H" && g.team ? [g.team] : []));
  const rms = gs.filter((g) => g.role === "R").map((g) => g.id);
  const members =
    full || teams.length || rms.length
      ? await tx.enrollment.findMany({
          where: {
            cohortId,
            ...(full
              ? {}
              : { OR: [{ team: { in: teams } }, { rmGrantId: { in: rms } }] }),
          },
          select: {
            id: true,
            team: true,
            rmGrantId: true,
            status: true,
            studentNumber: true,
            member: {
              select: {
                registeredName: true,
                displayName: true,
                contact: true,
              },
            },
          },
          orderBy: { createdAt: "desc" },
        })
      : [];
  const rmOptions =
    lead || teams.length
      ? await tx.staffGrant.findMany({
          where: {
            ...live(),
            role: "R",
            cohortId,
            ...(lead ? {} : { team: { in: teams } }),
          },
          select: {
            id: true,
            team: true,
            administrator: { select: { contact: true } },
          },
        })
      : [];
  const tasks = gs.flatMap((g) =>
    g.role === "E" && g.taskId ? [g.taskId] : [],
  );
  const timetable = gs.some((g) =>
    ["P", "L", "H", "R", "C", "D"].includes(g.role),
  );
  const sessions =
    timetable || tasks.length
      ? await tx.programmeSession.findMany({
          where: {
            cohortId,
            ...(lead || inRole(gs, "P")
              ? {}
              : { publishedAt: { lte: new Date() } }),
            ...(timetable ? {} : { id: { in: tasks } }),
          },
          orderBy: { startsAt: "asc" },
        })
      : [];
  const impacts =
    lead || inRole(gs, "P") || inRole(gs, "D")
      ? await sessionImpacts(
          tx,
          cohortId,
          sessions.filter((s) => s.publishedAt).map((s) => s.id),
        )
      : undefined;
  const openCaseCounts =
    lead || teams.length
      ? await tx.supportRequest.groupBy({
          by: ["enrollmentId"],
          where: {
            enrollmentId: { in: members.map((m) => m.id) },
            status: { not: "resolved" },
          },
          _count: { _all: true },
        })
      : [];
  const openCasesByMember = new Map(
    openCaseCounts.map((row) => [row.enrollmentId, row._count._all]),
  );
  const cases = gs.filter((g) => ["L", "H", "C", "R"].includes(g.role));
  const queued = await tx.supportRequest.findMany({
    where: {
      enrollment: { cohortId },
      status: { not: "resolved" },
      OR: cases.map((g) => {
        if (g.role === "L") return { enrollment: { cohortId } };
        if (g.role === "H") return { enrollment: { team: g.team! } };
        if (g.role === "C")
          return {
            enrollment: { team: g.team! },
            language: g.queue!,
            OR: [{ status: "received" as const }, { ownerGrantId: g.id }],
          };
        return {
          enrollment: { rmGrantId: g.id, team: g.team! },
          OR: [{ status: "received" as const }, { ownerGrantId: g.id }],
        };
      }),
    },
    select: {
      id: true,
      category: true,
      reference: true,
      status: true,
      language: true,
      createdAt: true,
      ownerGrantId: true,
      enrollment: { select: { team: true, rmGrantId: true } },
    },
    orderBy: { createdAt: "asc" },
  });
  const owners = ownedTickets(cases, cohortId);
  // Fetch permitted threads together and recheck current ownership in SQL.
  const active = queued
    .filter((item) => item.status === "in_progress")
    .map((item) => item.id);
  const threads =
    owners.length && active.length
      ? await tx.supportRequest.findMany({
          where: { id: { in: active }, status: "in_progress", OR: owners },
          select: {
            id: true,
            ownerGrantId: true,
            subject: true,
            description: true,
            messages: {
              select: {
                id: true,
                author: true,
                authorName: true,
                text: true,
                createdAt: true,
              },
              orderBy: [{ createdAt: "asc" }, { id: "asc" }],
            },
            enrollment: {
              select: { member: { select: { displayName: true } } },
            },
          },
        })
      : [];
  const ownedById = new Map(threads.map((thread) => [thread.id, thread]));
  const requests = queued.map(({ ownerGrantId, enrollment, ...item }) => {
    const proof = {
      cohortId,
      team: enrollment.team,
      queue: item.language,
      ownerGrantId,
      rmGrantId: enrollment.rmGrantId,
    };
    const mine =
      item.status === "in_progress" &&
      gs.some((g) => allows(g, "SUP03", proof));
    const manage = gs.some((g) => allows(g, "SUP13", proof));
    const details = mine ? ownedById.get(item.id) : undefined;
    return {
      ...item,
      expectedOwner: ownerGrantId ?? "",
      canAssign:
        manage &&
        rmOptions.some(
          (r) => r.id === enrollment.rmGrantId && r.id !== ownerGrantId,
        ),
      canTake: manage && !mine && item.status === "in_progress",
      ...(details && details.ownerGrantId === ownerGrantId
        ? {
            subject: details.subject,
            description: details.description,
            messages: details.messages,
            name: details.enrollment.member.displayName,
          }
        : {}),
    };
  });
  const resolvedCount = owners.length
    ? await tx.supportRequest.count({
        where: { status: "resolved", OR: owners },
      })
    : 0;
  const reviews = full
    ? await tx.changeReview.findMany({
        where: { cohortId, state: { in: ["requested", "approved"] } },
        select: {
          id: true,
          kind: true,
          entityId: true,
          reason: true,
          state: true,
          requestedBy: true,
          reviewedBy: true,
        },
        orderBy: { createdAt: "asc" },
      })
    : [];
  const history = await tx.staffAction.findMany({
    where: {
      cohortId,
      ...(full
        ? { NOT: { permission: { startsWith: "ACC" } } }
        : { grantId: { in: gs.map((g) => g.id) } }),
    },
    select: { id: true, occurredAt: true, action: true, permission: true },
    orderBy: { occurredAt: "desc" },
    take: 30,
  });
  const summary =
    lead || inRole(gs, "D") || inRole(gs, "V")
      ? {
          learners: await tx.enrollment.count({ where: { cohortId } }),
          classes: await tx.programmeSession.count({
            where: { cohortId, publishedAt: { not: null } },
          }),
          open: await tx.supportRequest.count({
            where: { enrollment: { cohortId }, status: { not: "resolved" } },
          }),
        }
      : undefined;
  const visible = members
    .filter(
      (m) =>
        m.status === "approved" &&
        gs.some((g) =>
          allows(g, "REL02", {
            cohortId,
            team: m.team,
            rmGrantId: m.rmGrantId,
          }),
        ),
    )
    .map((m) => m.id);
  const calls = visible.length
    ? await tx.supportCall.findMany({
        where: {
          enrollmentId: { in: visible },
          session: {
            cohortId,
            publishedAt: { lte: new Date() },
            endsAt: { gt: new Date() },
          },
        },
      })
    : [];
  const pastCalls = visible.length
    ? await tx.staffAction.findMany({
        where: {
          cohortId,
          entityId: { in: visible },
          action: { in: ["call.retry", "call.confirmed", "call.unavailable"] },
        },
        select: {
          id: true,
          entityId: true,
          occurredAt: true,
          action: true,
          reason: true,
        },
        orderBy: { occurredAt: "desc" },
      })
    : [];
  const sessionNames = new Map(sessions.map((s) => [s.id, s.title]));
  const callHistory = pastCalls.flatMap((c) =>
    c.reason && sessionNames.has(c.reason)
      ? [
          {
            id: c.id,
            enrollmentId: c.entityId,
            session: sessionNames.get(c.reason),
            at: c.occurredAt,
            outcome: c.action.slice(5),
          },
        ]
      : [],
  );
  const marks = inRole(gs, "D")
    ? await tx.classMark.findMany({
        where: {
          session: { cohortId, publishedAt: { lte: new Date() } },
          enrollment: { cohortId, status: "approved" },
        },
      })
    : [];
  // Support sees only the referral reference, stage and responsible person for
  // members within their existing contact scope; deal terms stay with BD.
  const referrals = visible.length
    ? await tx.businessDeal.findMany({
        where: { officeManaged: false, enrollmentId: { in: visible } },
        select: {
          id: true,
          enrollmentId: true,
          stage: true,
          nextAt: true,
          ownerId: true,
        },
        orderBy: { createdAt: "desc" },
      })
    : [];
  const referralOwnerIds = [
    ...new Set(referrals.flatMap((r) => (r.ownerId ? [r.ownerId] : []))),
  ];
  const referralOwners = referralOwnerIds.length
    ? await tx.administrator.findMany({
        where: { id: { in: referralOwnerIds } },
        select: { id: true, contact: true },
      })
    : [];
  const referralOwnerById = new Map(
    referralOwners.map((owner) => [owner.id, owner.contact]),
  );
  const deals = inRole(gs, "B")
    ? await tx.businessDeal.findMany({
        where: {
          officeManaged: false,
          enrollment: { cohortId, status: { in: ["approved", "suspended"] } },
        },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          stage: true,
          topic: true,
          brief: true,
          activities: { orderBy: { revision: "desc" } },
          nextStep: true,
          nextAt: true,
          createdAt: true,
          version: true,
          ownerId: true,
          updatedAt: true,
          enrollment: {
            select: {
              status: true,
              member: { select: { displayName: true, contact: true } },
            },
          },
        },
      })
    : [];
  const dealOwners = inRole(gs, "B")
    ? await tx.administrator.findMany({
        where: { grants: { some: { ...live(), cohortId, role: "B" } } },
        select: { id: true, contact: true },
        orderBy: { contact: "asc" },
      })
    : [];
  const byId = new Map(dealOwners.map((o) => [o.id, o.contact]));
  const timeline = new Map<string, { action: string; occurredAt: Date }[]>();
  if (deals.length) {
    const rows = await tx.staffAction.findMany({
      where: {
        cohortId,
        entityId: { in: deals.map((d) => d.id) },
        action: { startsWith: "deal." },
      },
      select: { entityId: true, action: true, occurredAt: true },
      orderBy: { occurredAt: "desc" },
    });
    for (const { entityId, ...event } of rows) {
      const list = timeline.get(entityId) ?? [];
      list.push(event);
      timeline.set(entityId, list);
    }
  }
  return {
    ...cohort,
    dealOwners,
    referrals: referrals.map(({ ownerId, ...referral }) => ({
      ...referral,
      owner: ownerId ? (referralOwnerById.get(ownerId) ?? "ผู้ดูแลเดิม") : null,
    })),
    calls,
    callHistory,
    scoringRosters: inRole(gs, "D")
      ? (
          await tx.sessionRoster.findMany({
            where: { sessionId: { in: sessions.map((s) => s.id) } },
          })
        ).map((r) => ({
          ...r,
          enrollmentIds: JSON.parse(r.enrollmentIds) as string[],
        }))
      : [],
    openAppeals: inRole(gs, "D")
      ? await tx.scoreAppeal.count({ where: { cohortId, state: "open" } })
      : 0,
    pendingTeamScores: inRole(gs, "D")
      ? (
          await tx.teamResult.findMany({
            where: {
              sessionId: {
                in: sessions
                  .filter((s) => s.publishedAt && s.publishedAt <= new Date())
                  .map((s) => s.id),
              },
              publishedAt: null,
              returned: false,
              submittedBy: { not: staff },
            },
            select: { sessionId: true },
          })
        ).map((s) => s.sessionId)
      : [],
    marks,
    deals: deals.map(({ enrollment, ownerId, brief, activities, ...deal }) => {
      const paused = enrollment.status !== "approved";
      const mine = ownerId === staff;
      const canEdit = !paused && (!ownerId || mine);
      const previous = timeline.get(deal.id) ?? [];
      const changes = activities.map((a) => ({
        action: a.kind,
        occurredAt: a.occurredAt,
        who:
          byId.get(a.actorId) ??
          (a.kind === "deal.referred" ? "ทีมดูแล" : "เจ้าหน้าที่เดิม"),
        previousOwner: a.previousOwner
          ? (byId.get(a.previousOwner) ?? "ผู้ดูแลเดิม")
          : undefined,
        owner: a.ownerId ? (byId.get(a.ownerId) ?? "ผู้ดูแลเดิม") : undefined,
        stage: a.stage,
        previousStage: a.previousStage,
        outcome: a.outcome,
        nextStep: a.nextStep,
        nextAt: a.nextAt,
      }));
      return {
        ...deal,
        ...(paused
          ? {
              displayName: "พักสิทธิ์การเรียน",
              contact: "",
              topic: "พักการติดตาม · " + deal.id.slice(-8),
              nextStep: null,
              nextAt: null,
            }
          : mine
            ? enrollment.member
            : {
                displayName: enrollment.member.displayName,
                contact: "",
                nextStep: null,
                nextAt: null,
              }),
        paused,
        brief: !paused && mine ? readBrief(brief) : undefined,
        canEdit,
        mine,
        owner: ownerId ? (byId.get(ownerId) ?? "ผู้ดูแลเดิมพ้นสิทธิ์") : null,
        canTransfer:
          !paused &&
          !!ownerId &&
          (ownerId === staff || !byId.has(ownerId)) &&
          !["won", "lost"].includes(deal.stage),
        history:
          !paused && mine
            ? [...changes, ...previous.slice(changes.length)]
            : [],
      };
    }),
    roles: [...new Set(gs.map((g) => g.role))],
    members: members.map(
      ({ member, id, status, studentNumber, team, rmGrantId }) => {
        const proof = { cohortId, team, rmGrantId };
        return {
          id,
          ...(lead || teams.includes(team)
            ? { openCases: openCasesByMember.get(id) ?? 0 }
            : {}),
          canContact: visible.includes(id),
          status,
          studentId: cardNumber({ cohort, studentNumber }),
          name: member.registeredName ?? member.displayName,
          ...(gs.some((g) => allows(g, "MEM03", proof))
            ? { contact: member.contact }
            : {}),
          ...(lead || teams.includes(team) ? { team, rmGrantId } : {}),
        };
      },
    ),
    sessions: impacts
      ? sessions.map((s) => ({ ...s, impact: impacts.get(s.id) }))
      : sessions,
    requests,
    resolvedCount,
    history: inRole(gs, "V") && gs.every((g) => g.role === "V") ? [] : history,
    rmOptions,
    summary,
    reviews: reviews.map(({ requestedBy, reviewedBy, ...r }) => ({
      ...r,
      canReview:
        r.state === "requested" && inRole(gs, "D") && requestedBy !== staff,
      canApply:
        r.state === "approved" &&
        (lead || inRole(gs, "P")) &&
        reviewedBy !== staff,
    })),
  };
}
