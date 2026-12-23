import { z } from "zod";
import type { Tx } from "./admin/policy.js";
import { parse } from "./validation.js";

type Owner = { surface: string; cohort: string; actor: string; role: string };
const mark = z
  .object({
    topic: z.string().regex(/^(start|page|practice|lesson)-[a-z0-9_-]{1,60}$/),
    step: z.number().int().min(0).max(50),
    state: z.enum(["active", "skipped", "stuck", "done"]),
  })
  .strict();

export async function progress(tx: Tx, owner: Owner, body?: unknown) {
  if (body !== undefined) {
    const input = parse(mark, body);
    const key = { ...owner, topic: input.topic };
    const values = {
      step: input.step,
      state: input.state,
      ...(input.state === "done" ? { completed: true } : {}),
    };
    await tx.tourProgress.upsert({
      where: { surface_cohort_actor_role_topic: key },
      create: { ...key, ...values },
      update: values,
    });
    return { ok: true };
  }
  const rows = await tx.tourProgress.findMany({
    where: owner,
    select: { topic: true, step: true, state: true, completed: true },
  });
  return { rows };
}

// Counts describe the last known step per account. No member or form fields.
export async function tourSummary(tx: Tx, cohort: string) {
  const entries = await tx.tourProgress.groupBy({
    where: {
      cohort,
      surface: { in: ["office", "inbox"] },
      topic: { startsWith: "start-" },
    },
    by: ["surface", "role", "topic", "state", "step", "completed"],
    _count: { _all: true },
  });
  return entries.map(({ _count, ...row }) => ({ ...row, count: _count._all }));
}
