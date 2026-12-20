interface Score {
  title: string;
  groupId?: string;
  score: number;
}

interface Competition {
  id: string;
  title: string;
  leaderboard: readonly Score[];
  rankingStatus?: "pending" | "published";
}

// The API may still return name-only scores during migration. Never guess
// which team owns a duplicate name, or override a supplied ID with a name.
export function getStandings(group: Competition) {
  const published = group.rankingStatus === "published";
  const sorted = published
    ? [...group.leaderboard].sort((a, b) => b.score - a.score)
    : [];
  const matches = sorted.filter((row) => row.title === group.title);
  const owner =
    sorted.find((row) => row.groupId === group.id) ??
    (matches.length === 1 && !matches[0].groupId ? matches[0] : undefined);
  let rank = 0;
  const rows = sorted.map((row, index) => {
    if (row.score !== sorted[index - 1]?.score) rank = index + 1;
    return {
      ...row,
      rank,
      own: row === owner,
      tied:
        row.score === sorted[index - 1]?.score ||
        row.score === sorted[index + 1]?.score,
    };
  });
  const mine = rows.find((row) => row.own);
  const target = mine && rows[mine.rank - 2];
  const margin = mine && (target || rows[1]);
  return {
    rows,
    rank: mine?.rank ?? null,
    score: mine?.score ?? null,
    tied: mine?.tied ?? false,
    targetRank: target?.rank ?? null,
    gap:
      mine && margin
        ? Number(Math.abs(mine.score - margin.score).toPrecision(12))
        : null,
  };
}
