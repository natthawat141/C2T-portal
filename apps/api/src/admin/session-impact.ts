import type { SessionImpact } from "@c2t/types";
import type { Tx } from "./policy.js";

// Counts are aggregated here so the timetable never carries learners' names,
// individual grades, attendance records or survey answers.
export async function sessionImpacts(tx: Tx, cohortId: string, ids: string[]) {
  const impacts = new Map<string, SessionImpact>();
  if (!ids.length) return impacts;
  const sessions = await tx.programmeSession.findMany({
    where: { id: { in: ids }, cohortId, publishedAt: { not: null } },
    select: {
      id: true,
      startsAt: true,
      endsAt: true,
      _count: {
        select: {
          attendance: true,
          marks: true,
          calls: { where: { outcome: "confirmed" } },
        },
      },
      round: {
        select: {
          _count: { select: { replies: { where: { status: "submitted" } } } },
        },
      },
    },
  });
  const sessionId = { in: sessions.map((s) => s.id) };
  // A transaction has one connection. Keep its queries sequential.
  const rosters = await tx.sessionRoster.findMany({
    where: { sessionId },
    select: { sessionId: true, enrollmentIds: true },
  });
  const eligible = await tx.enrollment.count({
    where: { cohortId, status: "approved" },
  });
  const teams = await tx.teamResult.findMany({
    where: { sessionId },
    select: { sessionId: true },
  });
  const appeals = await tx.scoreAppeal.findMany({
    where: { cohortId, sessionId },
    select: { sessionId: true },
  });
  const sizes = new Map(
    rosters.map((r) => [
      r.sessionId,
      (JSON.parse(r.enrollmentIds) as string[]).length,
    ]),
  );
  const assessed = new Set([...teams, ...appeals].map((s) => s.sessionId));
  const now = new Date();
  for (const { id, startsAt, endsAt, _count, round } of sessions) {
    const stage =
      now >= endsAt ? "completed" : now >= startsAt ? "active" : "planned";
    impacts.set(id, {
      eligible: sizes.get(id) ?? eligible,
      confirmed: _count.calls,
      attendance: _count.attendance,
      replies: round?._count.replies ?? 0,
      marks: _count.marks,
      stage,
      locked:
        stage !== "planned" ||
        !!(_count.attendance || _count.marks || round || assessed.has(id)),
    });
  }
  return impacts;
}
