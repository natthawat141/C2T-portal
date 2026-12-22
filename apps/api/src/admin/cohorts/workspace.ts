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
  const requests = await Promise.all(
    queued.map(async ({ ownerGrantId, enrollment, ...item }) => {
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
      const details = mine
        ? await tx.supportRequest.findUniqueOrThrow({
            where: { id: item.id },
            select: {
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
        : null;
      return {
        ...item,
        expectedOwner: ownerGrantId ?? "",
        canAssign:
          manage &&
          rmOptions.some(
            (r) => r.id === enrollment.rmGrantId && r.id !== ownerGrantId,
          ),
        canTake: manage && !mine && item.status === "in_progress",
        ...(details
          ? {
              subject: details.subject,
              description: details.description,
              messages: details.messages,
              name: details.enrollment.member.displayName,
            }
          : {}),
      };
    }),
  );
  // Show replies only to the current holder of the original permission, in the same scope.
  const closed = cases.length
    ? await tx.supportRequest.findMany({
        where: {
          status: "resolved",
          enrollment: { cohortId },
          ownerGrantId: { in: cases.map((g) => g.id) },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          reference: true,
          ownerGrantId: true,
          category: true,
          language: true,
          subject: true,
          description: true,
          answer: true,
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
          status: true,
          createdAt: true,
          enrollment: {
            select: {
              team: true,
              rmGrantId: true,
              member: { select: { displayName: true } },
            },
          },
        },
      })
    : [];
  const resolved = closed.flatMap(({ ownerGrantId, enrollment, ...item }) =>
    cases.some(
      (g) =>
        g.id === ownerGrantId &&
        (g.role !== "R" || g.id === enrollment.rmGrantId) &&
        allows(g, "SUP03", {
          cohortId,
          ownerGrantId,
          team: enrollment.team,
          rmGrantId: enrollment.rmGrantId,
          queue: item.language,
        }),
    )
      ? [
          {
            ...item,
            name: enrollment.member.displayName,
            canTake: false,
            canAssign: false,
          },
        ]
      : [],
  );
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
        where: { enrollmentId: { in: visible } },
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
        where: { enrollment: { cohortId, status: "approved" } },
        orderBy: { updatedAt: "desc" },
        select: {
          id: true,
          stage: true,
          topic: true,
          nextStep: true,
          nextAt: true,
          createdAt: true,
          version: true,
          ownerId: true,
          updatedAt: true,
          enrollment: {
            select: {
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
    deals: deals.map(({ enrollment, ownerId, ...deal }) => ({
      ...deal,
      ...enrollment.member,
      canEdit: !ownerId || ownerId === staff,
      mine: ownerId === staff,
      owner: ownerId ? (byId.get(ownerId) ?? "ผู้ดูแลเดิมพ้นสิทธิ์") : null,
      canTransfer:
        !!ownerId &&
        (ownerId === staff || !byId.has(ownerId)) &&
        !["won", "lost"].includes(deal.stage),
      history: timeline.get(deal.id) ?? [],
    })),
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
    sessions,
    requests,
    resolved,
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
