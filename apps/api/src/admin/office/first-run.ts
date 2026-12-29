import { ForbiddenException } from "@nestjs/common";

import { contactSchema } from "../../validation.js";
import type { Tx } from "../policy.js";
import { Facts, courseDefaults } from "./facts.js";

export const localIssuer = "c2t:local-member";
export function initialRoot(contact: string) {
  const allowed = contactSchema.safeParse(process.env.C2T_FIRST_ROOT);
  return allowed.success && allowed.data === contact;
}
export async function portalAccount(
  tx: Tx,
  contact: string,
  scope: "admin" | "member",
) {
  if (scope === "member") {
    const account = await tx.memberIdentity.findUnique({
      where: { issuer_login: { issuer: localIssuer, login: contact } },
    });
    if (!account && !process.env.C2T_POSTGRES_URL)
      throw new ForbiddenException();
    const enrollment = await tx.enrollment.findFirst({
      where: {
        ...(account
          ? { memberId: account.memberId }
          : {
              member: {
                contact,
                identities: { none: { issuer: localIssuer } },
              },
            }),
        status: "approved",
      },
      orderBy: { createdAt: "desc" },
    });
    if (!enrollment) throw new ForbiddenException();
    return { id: enrollment.id, member: true };
  }
  const account = await tx.administrator.findUnique({ where: { contact } });
  if (account?.enabled) return { id: account.id, member: false };
  if (
    account ||
    !initialRoot(contact) ||
    (await tx.administrator.count()) ||
    (await tx.cohort.count())
  )
    throw new ForbiddenException();
  const admin = await tx.administrator.create({ data: { contact } });
  const cohort = await tx.cohort.create({ data: { label: "C2T", number: 1 } });
  const sys = await Facts.load(tx, "system");
  sys.set("trust", admin.id, { role: "X" });
  sys.set("name", admin.id, "Root Admin");
  await sys.save(tx, false);
  const f = await Facts.load(tx, cohort.id);
  f.set("cohort", "main", {
    ...courseDefaults,
    features: ["groups", "surveys", "cards", "scores", "community"],
    operationsOwner: admin.id,
    scoreMode: "during",
  });
  await f.save(tx);
  await tx.staffAction.create({
    data: {
      administratorId: admin.id,
      cohortId: cohort.id,
      action: "portal.initialize",
      entityId: cohort.id,
    },
  });
  return { id: admin.id, member: false };
}
