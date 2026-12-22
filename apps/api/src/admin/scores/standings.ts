import type { Tx } from "../policy.js";
export type TeamPoint = { groupId: string; score: number };
export async function publishedStandings(
  tx: Tx,
  cohortId: string,
  groupId: string,
) {
  const now = new Date();
  const sessions = await tx.programmeSession.findMany({
    where: { cohortId, endsAt: { lte: now }, publishedAt: { lte: now } },
    select: { id: true, title: true },
  });
  const rounds = await tx.teamResult.findMany({
    where: {
      sessionId: { in: sessions.map((s) => s.id) },
      releasedAt: { lte: now },
    },
    orderBy: { releasedAt: "desc" },
  });
  const totals = new Map<string, number>();
  const history: {
    reason: string;
    title: string;
    delta: number;
    occurredAt: Date | null;
  }[] = [];
  for (const r of rounds) {
    for (const p of JSON.parse(r.releasedResults!) as TeamPoint[]) {
      totals.set(p.groupId, (totals.get(p.groupId) ?? 0) + p.score);
      if (p.groupId === groupId)
        history.push({
          reason: "opening",
          title: sessions.find((s) => s.id === r.sessionId)!.title,
          delta: p.score,
          occurredAt: r.releasedAt,
        });
    }
  }
  const groups = await tx.publishedGroup.findMany({
    where: { cohortId },
    select: { groupId: true, name: true },
  });
  const leaderboard = groups
    .flatMap((g) =>
      totals.has(g.groupId)
        ? [{ groupId: g.groupId, title: g.name, score: totals.get(g.groupId)! }]
        : [],
    )
    .sort((a, b) => b.score - a.score);
  return {
    rankingStatus: leaderboard.length ? "published" : "pending",
    rankingUpdatedAt: rounds[0]?.releasedAt ?? undefined,
    leaderboard,
    history,
  };
}
