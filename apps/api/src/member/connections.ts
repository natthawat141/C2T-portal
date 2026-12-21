import { ConflictException, NotFoundException } from "@nestjs/common";
import type { MemberConnection } from "../generated/prisma/client.js";
import type { Tx } from "../admin/policy.js";
import type { Access } from "../access/session.guard.js";
import { profileOf } from "./profile.js";
import { z } from "zod";

export const transition = z.strictObject({
  action: z.enum([
    "request",
    "accept",
    "cancel",
    "decline",
    "block",
    "unblock",
    "unfriend",
  ]),
});
export function pair(a: string, b: string) {
  return a < b ? { firstId: a, secondId: b } : { firstId: b, secondId: a };
}
export function relationship(id: string, link?: MemberConnection | null) {
  if (!link) return "none";
  if (link.state === "blocked")
    return link.actorId === id ? "blocked" : "hidden";
  if (link.state === "friends") return "friends";
  return link.actorId === id ? "outgoing" : "incoming";
}
export async function changeConnection(
  tx: Tx,
  access: Access,
  memberId: string,
  action: z.infer<typeof transition>["action"],
) {
  const me = access.enrollmentId;
  const users = await tx.enrollment.findMany({
    where: {
      memberId: { in: [memberId, access.memberId] },
      status: "approved",
      completedAt: { not: null },
      cohortId: access.cohortId,
    },
    include: { member: true, cohort: true },
  });
  const other = users.find((row) => row.memberId === memberId && row.id !== me);
  const self = users.find((row) => row.id === me);
  if (!other || !self || profileOf(other).visibility !== "members_only")
    throw new NotFoundException();
  const key = pair(me, other.id);
  const where = { firstId_secondId: key };
  const link = await tx.memberConnection.findUnique({ where });
  const state = relationship(me, link);
  if (state === "hidden") throw new NotFoundException();
  if (
    (action === "request" || action === "accept") &&
    profileOf(self).visibility !== "members_only"
  )
    throw new ConflictException();
  const expected = {
    request: "none",
    cancel: "outgoing",
    accept: "incoming",
    decline: "incoming",
    unfriend: "friends",
    unblock: "blocked",
    block: state,
  };
  if (
    expected[action] !== state ||
    (state === "blocked" && action !== "unblock")
  )
    throw new ConflictException();
  if (action === "request" || action === "accept" || action === "block") {
    const data = {
      actorId: me,
      state:
        action === "request"
          ? "pending"
          : action === "accept"
            ? "friends"
            : "blocked",
    };
    await tx.memberConnection.upsert({
      where,
      create: { ...key, ...data },
      update: data,
    });
  } else await tx.memberConnection.delete({ where });
}
