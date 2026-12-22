import { createHash } from "node:crypto";
import { ConflictException, NotFoundException } from "@nestjs/common";
import { live, validGrant, type Tx } from "../admin/policy.js";
import type { StaffGrant } from "../generated/prisma/client.js";

export const rmRoom = "rm-concierge";
type Assignment = {
  team: string;
  cohortId: string;
  rmGrantId: string | null;
  careCoverGrantId: string | null;
  careCoverUntil: Date | null;
};

function publicName(grant: StaffGrant, label?: string | null) {
  const clean = label?.trim();
  if (clean && !clean.includes("@") && !/\d{7}/.test(clean)) return clean;
  // A stable public label for legacy accounts without a display name.
  return (
    (grant.role === "R" ? "RM" : "C2T") +
    " · " +
    createHash("sha256")
      .update(grant.administratorId)
      .digest("hex")
      .slice(0, 6)
      .toUpperCase()
  );
}

export async function staffDisplayName(tx: Tx, grant: StaffGrant) {
  const { displayName } = await tx.administrator.findUniqueOrThrow({
    where: { id: grant.administratorId },
    select: { displayName: true },
  });
  return publicName(grant, displayName);
}

export async function agentsInCohort(tx: Tx, cohortId: string, ids?: string[]) {
  const grants = await tx.staffGrant.findMany({
    where: {
      ...live(),
      cohortId,
      role: { in: ["R", "H", "L"] },
      ...(ids && { id: { in: ids } }),
    },
    include: { administrator: { select: { displayName: true } } },
  });
  return new Map(
    grants
      .filter(validGrant)
      .map((g) => [
        g.id,
        {
          id: g.id,
          role: g.role,
          team: g.team,
          name: publicName(g, g.administrator.displayName),
        },
      ]),
  );
}
type Agents = Awaited<ReturnType<typeof agentsInCohort>>;
type Agent = NonNullable<ReturnType<Agents["get"]>>;

export function routing(row: Assignment, agents: Agents) {
  const grant = row.rmGrantId && agents.get(row.rmGrantId);
  const primary =
    grant && grant.role === "R" && grant.team === row.team ? grant : null;
  const cover =
    row.careCoverGrantId &&
    row.careCoverUntil &&
    row.careCoverUntil > new Date() &&
    agents.get(row.careCoverGrantId);
  const temporary =
    cover &&
    (cover.role === "L" || (cover.role === "H" && cover.team === row.team))
      ? cover
      : null;
  return { primary, temporary, owner: temporary ?? primary };
}

export async function currentCare(tx: Tx, row: Assignment) {
  const ids = [row.rmGrantId, row.careCoverGrantId].filter(
    (id): id is string => !!id,
  );
  if (!ids.length) return null;
  return routing(row, await agentsInCohort(tx, row.cohortId, ids)).owner;
}

export async function notifyCare(
  tx: Tx,
  enrollmentId: string,
  agent: Agent | null,
  coverUntil?: Date,
) {
  const notice = !agent ? "waiting" : coverUntil ? "handover" : "assigned";
  const text = !agent
    ? "Your member care team will arrange a new contact here."
    : coverUntil
      ? agent.name + " is handling this conversation temporarily."
      : agent.name + " is now your member care contact.";
  await tx.careMessage.create({
    data: {
      enrollmentId,
      author: "system",
      authorGrantId: agent?.id,
      authorName: agent?.name ?? "",
      notice,
      text,
      createdAt: new Date(),
      coverUntil,
    },
  });
}

// A permanent reassignment ends temporary cover, but never closes or copies a room.
export async function reassignCare(
  tx: Tx,
  member: {
    id: string;
    team: string;
    cohortId: string;
    rmGrantId: string | null;
  },
  nextId: string | null,
) {
  if (member.rmGrantId === nextId) return;
  const next = await currentCare(tx, {
    ...member,
    rmGrantId: nextId,
    careCoverGrantId: null,
    careCoverUntil: null,
  });
  if (nextId && !next) throw new ConflictException();
  await tx.enrollment.updateMany({
    where: { id: member.id, careCoverGrantId: { not: null } },
    data: { careCoverGrantId: null, careCoverUntil: null },
  });
  await notifyCare(tx, member.id, next);
}

export async function releaseCare(tx: Tx, grantIds: string[]) {
  const affected = await tx.enrollment.findMany({
    where: {
      OR: [
        { rmGrantId: { in: grantIds } },
        { careCoverGrantId: { in: grantIds } },
      ],
    },
    select: {
      id: true,
      cohortId: true,
      team: true,
      rmGrantId: true,
      careCoverGrantId: true,
      careCoverUntil: true,
    },
  });
  await tx.enrollment.updateMany({
    where: { careCoverGrantId: { in: grantIds } },
    data: { careCoverGrantId: null, careCoverUntil: null },
  });
  for (const member of affected) {
    const wasCover =
      member.careCoverGrantId && grantIds.includes(member.careCoverGrantId);
    const owner = await currentCare(tx, {
      ...member,
      rmGrantId:
        member.rmGrantId && grantIds.includes(member.rmGrantId)
          ? null
          : member.rmGrantId,
      careCoverGrantId: wasCover ? null : member.careCoverGrantId,
    });
    if (!owner || owner.id !== member.careCoverGrantId)
      await notifyCare(tx, member.id, owner);
  }
}

export async function sequence(tx: Tx, enrollmentId: string, id: string) {
  const found = await tx.careMessage.findFirst({
    where: { enrollmentId, id },
    select: { seq: true },
  });
  if (!found) throw new NotFoundException();
  return found.seq;
}
