import { ForbiddenException } from "@nestjs/common";
import { z } from "zod";
import type { Prisma, StaffGrant } from "../../generated/prisma/client.js";
import { SupportCategory } from "../../generated/prisma/enums.js";
import { allows, current, type Tx } from "../policy.js";
import { parse } from "../../validation.js";

const filters = z.strictObject({
  status: z.literal("resolved").default("resolved"),
  sort: z.literal("resolvedAt").default("resolvedAt"),
  search: z.string().trim().max(200).default(""),
  language: z.enum(["th", "en", "zh"]).optional(),
  category: z.enum(SupportCategory).optional(),
  openedOn: z.iso.date().optional(),
  resolvedOn: z.iso.date().optional(),
  offset: z.coerce.number().int().min(0).max(2147483647).default(0),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

// Only the current owner can search or count a closed thread. Match team,
// language and RM assignment in SQL before counting or applying the page size.
export function ownedTickets(
  grants: StaffGrant[],
  cohortId: string,
): Prisma.SupportRequestWhereInput[] {
  return grants.flatMap((g) => {
    if (
      !allows(g, "SUP03", {
        cohortId,
        team: g.team ?? undefined,
        queue: g.queue ?? undefined,
        ownerGrantId: g.id,
        rmGrantId: g.id,
      })
    )
      return [];
    return [
      {
        ownerGrantId: g.id,
        enrollment: {
          cohortId,
          ...(g.team && { team: g.team }),
          ...(g.role === "R" && { rmGrantId: g.id }),
        },
        ...(g.queue && { language: g.queue }),
      },
    ];
  });
}

function thailandDay(day: string) {
  const gte = new Date(day + "T00:00:00+07:00");
  return { gte, lt: new Date(gte.getTime() + 86400000) };
}

export async function ticketHistory(
  tx: Tx,
  staff: string,
  cohortId: string,
  query: unknown,
) {
  const input = parse(filters, query);
  const owners = ownedTickets(await current(tx, staff), cohortId);
  if (!owners.length) throw new ForbiddenException();
  const text = { contains: input.search };
  const where: Prisma.SupportRequestWhereInput = {
    status: input.status,
    OR: owners,
    ...(input.language && { language: input.language }),
    ...(input.category && { category: input.category }),
    ...(input.openedOn && { createdAt: thailandDay(input.openedOn) }),
    ...(input.resolvedOn && { resolvedAt: thailandDay(input.resolvedOn) }),
    ...(input.search && {
      AND: [
        {
          OR: [
            { reference: text },
            { subject: text },
            { description: text },
            { answer: text },
            { enrollment: { member: { displayName: text } } },
            { messages: { some: { text } } },
          ],
        },
      ],
    }),
  };
  const total = await tx.supportRequest.count({ where });
  const closed = await tx.supportRequest.findMany({
    where,
    skip: input.offset,
    take: input.limit,
    orderBy: [
      { resolvedAt: { sort: "desc", nulls: "last" } },
      { createdAt: "desc" },
      { id: "desc" },
    ],
    select: {
      id: true,
      reference: true,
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
      resolvedAt: true,
      enrollment: { select: { member: { select: { displayName: true } } } },
    },
  });
  const items = closed.map(({ enrollment, ...item }) => ({
    ...item,
    name: enrollment.member.displayName,
    canTake: false,
    canAssign: false,
  }));
  return { items, total };
}
