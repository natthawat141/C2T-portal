import type { Course, OfficeContext } from "@c2t/types/office";
import type { Tx } from "../policy.js";
import { Facts, found, meta } from "./facts.js";

/** One metadata query and one count query even when an account has multiple
 * grants per cohort. The current transaction may have unsaved facts. */
export async function courseIndex(
  tx: Tx,
  scopes: Pick<OfficeContext, "cohort">[],
  {
    current,
    history = false,
    network = false,
  }: { current?: Facts; history?: boolean; network?: boolean } = {},
) {
  const ids = [...new Set(scopes.map((s) => s.cohort))];
  const otherCohorts = await Facts.courseIndex(
    tx,
    ids.filter((id) => id !== current?.scope),
    history,
    network,
  );
  const rows = await tx.cohort.findMany({
    where: { id: { in: ids } },
    select: {
      id: true,
      label: true,
      number: true,
      groupsPublished: true,
      _count: {
        select: {
          enrollments: { where: { status: "approved" } },
          sessions: true,
        },
      },
    },
  });
  const courses = new Map<string, Course>();
  for (const row of rows) {
    const facts =
      current?.scope === row.id ? current : found(otherCohorts.get(row.id));
    courses.set(row.id, {
      ...meta(facts),
      id: row.id,
      label: row.label,
      number: row.number ?? 0,
      count: row._count.enrollments,
      events: row._count.sessions,
      published: row.groupsPublished,
      version: facts.version,
    });
  }
  return { courses, otherCohorts };
}
