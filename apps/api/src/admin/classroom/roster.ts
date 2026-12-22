import { ConflictException } from "@nestjs/common";
import type { Tx } from "../policy.js";

// First roll call fixes the register. For untouched past classes the migration
// also captures the pre-change register when an enrollment changes.
export async function roster(
  tx: Tx,
  cohortId: string,
  sessionId: string,
): Promise<string[]> {
  const session = await tx.programmeSession.findFirst({
    where: { cohortId, id: sessionId, publishedAt: { lte: new Date() } },
    select: { id: true },
  });
  if (!session) throw new ConflictException();
  const saved = await tx.sessionRoster.findUnique({ where: { sessionId } });
  if (saved) return JSON.parse(saved.enrollmentIds);
  const members = await tx.enrollment.findMany({
    where: { cohortId, status: "approved" },
    select: { id: true },
  });
  const ids = members.map((m) => m.id);
  await tx.sessionRoster.create({
    data: { sessionId, enrollmentIds: JSON.stringify(ids) },
  });
  return ids;
}
