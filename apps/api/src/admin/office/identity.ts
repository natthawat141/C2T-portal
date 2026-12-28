import { ForbiddenException, UnauthorizedException } from "@nestjs/common";
import type { VerifiedIdentity } from "../../access/identity-provider.js";
import type { Tx } from "../policy.js";
import { workSession } from "./access.js";
import { Facts } from "./facts.js";
import { initialRoot, portalAccount } from "./first-run.js";
import { staffAccount } from "./staff-auth.js";

export type Scope = "admin" | "member";
export interface LoginTarget {
  subject: string;
  owner: string;
  bootstrap?: boolean;
  enrollUntil?: number;
}
export interface Exchange {
  scope: Scope;
  identity: VerifiedIdentity;
  contact?: string;
  target?: LoginTarget;
  enrolled?: boolean;
}
const latest = (tx: Tx, memberId: string) =>
  tx.enrollment.findFirst({
    where: { memberId, status: "approved" },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true },
  });
export function inWindow(until?: number) {
  const now = Date.now();
  return !!until && until > now && until <= now + 15 * 60 * 1000;
}

// A login address is provisioned separately from CRM data. This lookup
// authorizes delivery; it is never sufficient evidence to open a session.
export async function loginTarget(
  tx: Tx,
  issuer: string,
  scope: Scope,
  contact: string,
): Promise<LoginTarget | undefined> {
  const login = { issuer, login: contact };
  if (scope === "member") {
    const row = await tx.memberIdentity.findUnique({
      where: contact.includes("@")
        ? { issuer_login: login }
        : { issuer_phone: { issuer, phone: contact } },
    });
    if (row && (await latest(tx, row.memberId)))
      return { owner: row.memberId, subject: row.subject };
    return;
  }
  const row = await tx.staffIdentity.findUnique({
    where: { issuer_login: login },
    include: { administrator: true },
  });
  if (row) {
    if (!row.administrator.enabled) return;
    try {
      await workSession(tx, await Facts.load(tx, "system"), {
        staff: row.administratorId,
      });
    } catch (error) {
      if (error instanceof ForbiddenException) return;
      throw error;
    }
    return {
      owner: row.administratorId,
      subject: row.subject,
      enrollUntil: row.enrollUntil?.getTime(),
    };
  }
  const subject = process.env.C2T_FIRST_ROOT_SUBJECT?.toLowerCase();
  const enrollUntil = Date.parse(process.env.C2T_FIRST_ROOT_ENROLL_UNTIL ?? "");
  if (
    subject &&
    initialRoot(contact) &&
    inWindow(enrollUntil) &&
    !(await tx.administrator.count()) &&
    !(await tx.cohort.count())
  )
    return { subject, owner: "", bootstrap: true, enrollUntil };
}

export function verifyEvidence(
  identity: VerifiedIdentity,
  issuer: string,
  contact?: string,
  target?: LoginTarget,
) {
  if (
    !identity.subject?.trim() ||
    identity.issuer !== issuer ||
    !(identity.expiresAt?.getTime() > Date.now()) ||
    ![1, 2].includes(identity.assurance) ||
    (contact !== undefined &&
      (!target ||
        target.subject !== identity.subject ||
        (contact.includes("@")
          ? identity.email?.trim().toLowerCase()
          : identity.phone) !== contact))
  )
    throw new UnauthorizedException();
}

export async function currentTarget(tx: Tx, step: Exchange) {
  const { contact, target, identity, scope } = step;
  if (!contact || !target) throw new ForbiddenException();
  const fresh = await loginTarget(tx, identity.issuer, scope, contact);
  if (
    !fresh ||
    fresh.subject !== identity.subject ||
    fresh.owner !== target.owner ||
    fresh.bootstrap !== target.bootstrap
  )
    throw new ForbiddenException();
  return fresh;
}

// Called inside the same locked transaction as session rotation, audit and
// first-Root setup. OAuth and passkeys also require an exact provisioned ID.
export async function exchangeAccount(tx: Tx, step: Exchange) {
  const { identity, scope, contact, target } = step;
  const { issuer, subject } = identity;
  verifyEvidence(identity, issuer, contact, target);
  if (scope === "member") {
    const mapped = await tx.memberIdentity.findUnique({
      where: { issuer_subject: { issuer, subject } },
    });
    if (
      !mapped ||
      (target && mapped.memberId !== target.owner) ||
      (contact && mapped.login !== contact && mapped.phone !== contact)
    )
      throw new ForbiddenException();
    const enrollment = await latest(tx, mapped.memberId);
    if (!enrollment) throw new ForbiddenException();
    return { member: true, id: enrollment.id };
  }
  if (identity.assurance !== 2) throw new UnauthorizedException();
  const current = await currentTarget(tx, step);
  if (
    step.enrolled &&
    (!inWindow(current.enrollUntil) ||
      current.enrollUntil !== target?.enrollUntil)
  )
    throw new ForbiddenException();
  if (current.bootstrap) {
    const admin = await portalAccount(tx, contact!, "admin");
    await tx.staffIdentity.create({
      data: { issuer, subject, login: contact, administratorId: admin.id },
    });
    return admin;
  }
  const id = await staffAccount(tx, identity);
  if (current.enrollUntil)
    await tx.staffIdentity.update({
      where: { issuer_subject: { issuer, subject } },
      data: { enrollUntil: null },
    });
  return { member: false, id };
}
