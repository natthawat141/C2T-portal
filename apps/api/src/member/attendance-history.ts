import type { AttendanceRecord, AttendanceState } from "@c2t/types";
import type { Access } from "../access/session.guard.js";
import type { Tx } from "../admin/policy.js";

export function attendanceHistory(
  sessions: {
    id: string;
    title: string;
    startsAt: Date;
    attendance: { status: AttendanceState }[];
  }[],
  rosters: { sessionId: string; enrollmentIds: string }[],
  enrollmentId: string,
  now: Date,
): AttendanceRecord[] {
  const eligibility = new Map(
    rosters.map((r) => {
      const ids: unknown = JSON.parse(r.enrollmentIds);
      return [r.sessionId, Array.isArray(ids) && ids.includes(enrollmentId)];
    }),
  );
  return sessions.flatMap(({ id, title, startsAt, attendance }) => {
    if (eligibility.get(id) === false) return [];
    return [
      {
        sessionId: id,
        title,
        startsAt: startsAt.toISOString(),
        status:
          attendance[0]?.status ?? (startsAt > now ? "upcoming" : "pending"),
      },
    ];
  });
}

// Reading a member's history must never create a new roster snapshot.
export async function readAttendance(
  tx: Tx,
  { cohortId, enrollmentId }: Access,
) {
  const now = new Date();
  const sessions = await tx.programmeSession.findMany({
    where: { cohortId, publishedAt: { lte: now } },
    orderBy: [{ startsAt: "desc" }, { id: "asc" }],
    select: {
      id: true,
      title: true,
      startsAt: true,
      attendance: { where: { enrollmentId }, select: { status: true } },
    },
  });
  const rosters = await tx.sessionRoster.findMany({
    where: { sessionId: { in: sessions.map((s) => s.id) } },
    select: { sessionId: true, enrollmentIds: true },
  });
  return attendanceHistory(sessions, rosters, enrollmentId, now);
}
