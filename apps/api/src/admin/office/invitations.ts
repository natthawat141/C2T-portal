import {
  ConflictException,
  ForbiddenException,
  GoneException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mask } from "../../access/otp.service.js";
import type { VerifiedIdentity } from "../../access/identity-provider.js";
import { profileOf, registration } from "../../member/profile.js";
import type { NamedReview, OfficeContext, Person } from "@c2t/types/office";
import type { Tx } from "../policy.js";
import { allow, chooseScope, workSession } from "./access.js";
import { check, extra, Facts, found, fresh, now } from "./facts.js";
import { verifyEvidence } from "./identity.js";
import { localIssuer } from "./first-run.js";

export const invitationDigest = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export function createInvitationLink() {
  const token = randomBytes(32).toString("base64url");
  return {
    token,
    digest: invitationDigest(token),
    issuedAt: now(),
    expiresAt: new Date(Date.now() + 72 * 3600000).toISOString(),
  };
}
type Invitation = {
  enrollment: string;
  cohort: string;
  member: string;
  issuer: string;
  subject?: string;
  grant: string;
  by: string;
  role: string;
  digest: string;
  emailDigest: string;
  emailHint: string;
  issuedAt: string;
  expiresAt: string;
  acceptedAt?: string;
  revoked?: boolean;
};
export type Mode = { issuer: string; signup: boolean };
export type WelcomeProof = {
  digest: string;
  email: string;
  phone?: string;
  mode: Mode;
};

// One private row per enrollment and a reverse lookup by digest. No invitation
// secrets in course projections, URLs sent to the API, or command receipts.
const enrollmentPrefix = "welcome:enrollment:";
export const namedInvitationScope = (cohort: string) =>
  "welcome:named:" + cohort;
const record = (tx: Tx, enrollment: string) =>
  Facts.load(tx, enrollmentPrefix + enrollment);
export const invitationPointer = (tx: Tx, digest: string) =>
  Facts.load(tx, "welcome:link:" + digest);
const current = (f: Facts) => f.get<Invitation>("account", "invite");
type InvitationSummary = NonNullable<Person["portalInvitation"]>;
function summary(
  inv?: Pick<Invitation, "issuedAt" | "expiresAt" | "acceptedAt" | "revoked">,
): InvitationSummary {
  if (!inv) return { status: "none" };
  const { issuedAt, expiresAt } = inv;
  if (inv.acceptedAt) return { status: "accepted", issuedAt };
  if (inv.revoked) return { status: "revoked", issuedAt };
  return {
    status: Date.parse(expiresAt) <= Date.now() ? "expired" : "pending",
    issuedAt,
    expiresAt,
  };
}
function status(inv?: Invitation) {
  if (!inv) return summary();
  const { emailHint, issuedAt, expiresAt, acceptedAt } = inv;
  return {
    emailHint,
    issuedAt,
    expiresAt,
    acceptedAt,
    status: summary(inv).status,
  };
}

const invitationRole = (actor: OfficeContext) =>
  actor.role === "X" || actor.role === "P";

// A claim is separate from the roster until approval. Never project the link,
// OTP proof or claimed contact data into a dashboard response.
export async function pendingNamedReviews(tx: Tx, actor: OfficeContext) {
  if (
    !invitationRole(actor) ||
    !actor.pages.includes("members") ||
    !actor.actions.includes("member.add") ||
    !actor.actions.includes("member.review")
  )
    return;
  return tx.$queryRaw<NamedReview[]>`
    SELECT item AS id, body->>'version' AS version, body->>'name' AS name,
           body->>'verifiedAt' AS "verifiedAt"
    FROM "OfficeFact"
    WHERE scope = ${namedInvitationScope(actor.cohort)} AND kind = 'invite'
      AND body->>'claim' IS NOT NULL AND body->>'verifiedAt' IS NOT NULL
      AND body->>'acceptedAt' IS NULL AND body->>'revoked' IS NULL
    ORDER BY body->>'verifiedAt' ASC, item ASC`;
}

// A named invitation creates its enrollment on approval. Only that resulting
// ID can link it to the roster. Never match people by name or contact.
export async function projectInvitations(
  tx: Tx,
  actor: OfficeContext,
  people: Person[],
) {
  if (
    !invitationRole(actor) ||
    !actor.actions.includes("member.review") ||
    !people.some((p) => p.status === "approved")
  )
    return;
  type Row = {
    enrollment: string;
    issuedAt: string;
    expiresAt: string;
    acceptedAt: string | null;
    revoked: string | null;
    source: "named" | "direct";
  };
  // Read only the state fields in one query on both SQLite and PostgreSQL.
  const rows = await tx.$queryRaw<Row[]>`
    SELECT e.id AS enrollment, f.body->>'issuedAt' AS "issuedAt", f.body->>'expiresAt' AS "expiresAt",
           f.body->>'acceptedAt' AS "acceptedAt",
           CAST(f.body->>'revoked' AS TEXT) AS revoked, 'direct' AS source
    FROM "Enrollment" e JOIN "OfficeFact" f
      ON f.scope = ${enrollmentPrefix} || e.id AND f.kind = 'account' AND f.item = 'invite'
    WHERE e."cohortId" = ${actor.cohort} AND e.status = 'approved'
    UNION ALL
    SELECT body->>'enrollment', body->>'issuedAt', body->>'expiresAt', body->>'acceptedAt', NULL, 'named'
    FROM "OfficeFact"
    WHERE scope = ${namedInvitationScope(actor.cohort)} AND kind = 'invite'
      AND body->>'acceptedAt' IS NOT NULL`;
  const states = new Map<string, InvitationSummary>();
  for (const row of rows) {
    // An explicit link issued for an existing enrollment takes precedence.
    if (row.source === "named" && states.has(row.enrollment)) continue;
    states.set(
      row.enrollment,
      summary({
        issuedAt: row.issuedAt,
        expiresAt: row.expiresAt,
        acceptedAt: row.acceptedAt ?? undefined,
        revoked: row.revoked === "true" || row.revoked === "1",
      }),
    );
  }
  for (const person of people)
    if (person.status === "approved")
      person.portalInvitation = states.get(person.id) ?? summary();
}
async function persist(tx: Tx, f: Facts, inv: Invitation) {
  const old = current(f);
  if (old && !old.acceptedAt && !old.revoked) {
    const link = await invitationPointer(tx, old.digest);
    link.remove("account", "enrollment");
    await link.save(tx, false);
  }
  f.set("account", "invite", inv);
  await f.save(tx, false);
}
export async function invalidateInvitation(tx: Tx, id: string) {
  const f = await record(tx, id);
  const inv = current(f);
  if (inv && !inv.revoked && !inv.acceptedAt)
    await persist(tx, f, { ...inv, revoked: true });
}
export function authoriseInvitation(actor: OfficeContext) {
  check(invitationRole(actor));
  allow(actor, "member.review");
}
async function mapping(
  tx: Tx,
  mode: Mode,
  row: Awaited<ReturnType<typeof registration>>,
  email: string,
  role: string,
) {
  const { issuer, signup } = mode;
  const memberId = row.memberId;
  const identities = await tx.memberIdentity.findMany({
    where: { issuer, OR: [{ memberId }, { login: email }] },
  });
  const existing = identities.find(
    (i) => i.memberId === memberId && i.login === email,
  );
  if (existing) return existing.subject;
  fresh(
    !identities.length,
    "อีเมลหรือสมาชิกมีบัญชีที่ผูกไว้แล้ว กรุณาตรวจบัญชีกับ Root Admin",
  );
  fresh(signup, "ยังไม่ได้เตรียมบัญชีเข้าสู่ระบบ ให้ Root Admin ผูกบัญชีผู้เรียนก่อนสร้างลิงก์");
  // New links never turn a shared CRM value into an identity automatically.
  const [other, staff] = await Promise.all([
    tx.member.findFirst({
      where: { contact: email, id: { not: memberId } },
      select: { id: true },
    }),
    tx.staffIdentity.findFirst({
      where: { issuer, login: email },
      select: { subject: true },
    }),
  ]);
  fresh(!other && !staff, "อีเมลนี้ใช้กับบัญชีอื่นแล้ว กรุณาตรวจสอบกับ Root Admin");
  if (role !== "X") {
    fresh(
      row.member.contact?.trim().toLowerCase() === email &&
        !(await tx.enrollment.count({
          where: { memberId, id: { not: row.id } },
        })),
      "ให้ Root Admin ตรวจอีเมลหรือสมาชิกที่อยู่หลายรุ่นก่อนเชิญ",
    );
  }
  return undefined;
}

export async function manageInvitation(
  tx: Tx,
  actor: OfficeContext,
  id: string,
  mode: Mode,
  action: "read" | "revoke" | { email: string },
) {
  authoriseInvitation(actor);
  const e = found(
    await tx.enrollment.findFirst({
      where: { id, cohortId: actor.cohort, status: "approved" },
    }),
  );
  const f = await record(tx, id);
  const old = current(f);
  if (action === "read") return status(old);
  fresh(!old?.acceptedAt, "ผู้เรียนรับคำเชิญแล้ว ให้ลงชื่อเข้าใช้ด้วยบัญชีเดิม");
  const cohort = await Facts.load(tx, e.cohortId);
  let path: string | undefined;
  if (action === "revoke") {
    fresh(old && !old.revoked);
    await persist(tx, f, { ...old, revoked: true });
  } else {
    const subject = await mapping(
      tx,
      mode,
      await registration(tx, id),
      action.email,
      actor.role,
    );
    const { token, digest, issuedAt, expiresAt } = createInvitationLink();
    await persist(tx, f, {
      enrollment: id,
      cohort: e.cohortId,
      member: e.memberId,
      issuer: mode.issuer,
      subject,
      by: actor.id,
      grant: actor.grant,
      role: actor.role,
      digest,
      emailHint: mask(action.email),
      emailDigest: invitationDigest(token + ":" + action.email),
      issuedAt,
      expiresAt,
    });
    const link = await invitationPointer(tx, digest);
    link.set("account", "enrollment", id);
    await link.save(tx, false);
    // The previous contact log remains in history. A replacement link needs
    // fresh confirmation even from staff who cannot read invitation metadata.
    const person = extra(cohort, id);
    if (
      !person.activated &&
      ["notified", "sent", "expired"].includes(person.accessState ?? "")
    ) {
      cohort.set("person", id, {
        ...person,
        accessState: "new",
        accessAt: "",
        accessUntil: "",
      });
    }
    path = "/#invite=" + token;
  }
  // Invalidate open contact confirmations even when there is no previous log.
  await cohort.save(tx);
  await tx.staffAction.create({
    data: {
      administratorId: actor.id,
      cohortId: e.cohortId,
      entityId: id,
      action:
        action === "revoke" ? "member.invite.revoke" : "member.invite.issue",
      permission: actor.role,
    },
  });
  return { ...status(current(f)), path };
}

async function active(tx: Tx, digest: string, mode: Mode, link?: Facts) {
  const enrollment = (
    link ?? (await invitationPointer(tx, digest))
  ).get<string>("account", "enrollment");
  if (!enrollment) throw new GoneException();
  const f = await record(tx, enrollment);
  const inv = current(f);
  if (
    !inv ||
    inv.digest !== digest ||
    inv.issuer !== mode.issuer ||
    inv.enrollment !== enrollment ||
    status(inv).status !== "pending" ||
    (!mode.signup && !inv.subject)
  )
    throw new GoneException();
  const row = await tx.enrollment.findFirst({
    where: {
      id: enrollment,
      cohortId: inv.cohort,
      memberId: inv.member,
      status: "approved",
    },
    include: { member: true, cohort: true },
  });
  if (!row) throw new GoneException();
  await checkInviter(tx, inv);
  return { inv, f, row };
}
export async function checkInviter(
  tx: Tx,
  inv: Pick<Invitation, "by" | "cohort" | "grant" | "role">,
  requireAdd = false,
) {
  const staff = await tx.administrator.findUnique({
    where: { id: inv.by },
    select: { enabled: true },
  });
  if (!staff?.enabled) throw new GoneException();
  try {
    const session = await workSession(tx, await Facts.load(tx, "system"), {
      staff: inv.by,
    });
    const actor = chooseScope(session, inv.cohort, inv.grant);
    if (actor.role !== inv.role) throw new GoneException();
    authoriseInvitation(actor);
    if (requireAdd) allow(actor, "member.add");
  } catch (error) {
    if (error instanceof ForbiddenException) throw new GoneException();
    throw error;
  }
}
export async function inspectInvitation(
  tx: Tx,
  mode: Mode,
  token: string,
  email?: string,
  link?: Facts,
) {
  const { inv, row } = await active(tx, invitationDigest(token), mode, link);
  if (email !== undefined) {
    if (inv.emailDigest !== invitationDigest(token + ":" + email))
      throw new UnprocessableEntityException();
    fresh((await mapping(tx, mode, row, email, inv.role)) === inv.subject);
  }
  return {
    preview: {
      cohortName: row.cohort.label,
      emailHint: inv.emailHint,
      expiresAt: inv.expiresAt,
    },
    named: false,
    signup: !inv.subject,
    digest: inv.digest,
  };
}

// Called only after OTP and inside the session transaction, under the same
// write lock as revocation, suspension, reissue, and profile changes.
export async function activateInvitation(
  tx: Tx,
  proof: WelcomeProof,
  identity?: VerifiedIdentity,
) {
  const { digest, email, mode, phone } = proof;
  const { inv, f, row } = await active(tx, digest, mode);
  const { issuer } = mode;
  const subject = verifiedSubject(proof, identity);
  const existing = await mapping(tx, mode, row, email, inv.role);
  fresh(existing === inv.subject);
  const resolved = subject ?? existing ?? randomUUID();
  if (existing) check(existing === resolved);
  else await bindNewIdentity(tx, issuer, resolved, row.memberId, email);
  const details = profileOf(row).contactDetails;
  const contactDetails = { email, ...details, ...(phone ? { phone } : {}) };
  await tx.member.update({
    where: { id: row.memberId },
    data: { profile: { ...(row.member.profile as object), contactDetails } },
  });
  await persist(tx, f, { ...inv, acceptedAt: now() });
  return { id: row.id, member: true };
}

export function verifiedSubject(
  { email, mode: { issuer } }: WelcomeProof,
  identity?: VerifiedIdentity,
) {
  if (identity) {
    verifyEvidence(identity, issuer);
    check(identity.email?.trim().toLowerCase() === email);
  } else check(issuer === localIssuer);
  return identity?.subject;
}
export async function bindNewIdentity(
  tx: Tx,
  issuer: string,
  subject: string,
  memberId: string,
  email: string,
) {
  const used = await tx.staffIdentity.findUnique({
    where: { issuer_subject: { issuer, subject } },
  });
  if (used) throw new ConflictException();
  try {
    await tx.memberIdentity.create({
      data: { issuer, subject, memberId, login: email },
    });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "P2002")
      throw new ConflictException();
    throw error;
  }
}
