import { GoneException, UnprocessableEntityException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import type { VerifiedIdentity } from "../../access/identity-provider.js";
import type { Tx } from "../policy.js";
import { portalDb } from "../../database/postgres.js";
import type { OfficeContext } from "@c2t/types/office";
import { allow } from "./access.js";
import { type Ctx, Facts, assert, found, fresh, meta, now } from "./facts.js";
import {
  type Mode,
  type WelcomeProof,
  authoriseInvitation,
  bindNewIdentity,
  checkInviter,
  createInvitationLink,
  inspectInvitation,
  invitationDigest,
  invitationPointer,
  namedInvitationScope as scopeOf,
  verifiedSubject,
} from "./invitations.js";
import { enrolNewInvitee } from "./programme.js";

type Claim = {
  email: string;
  subject: string;
  phone?: string;
  language: "en" | "th" | "zh";
};
type Entry = {
  id: string;
  name: string;
  cohort: string;
  by: string;
  grant: string;
  role: string;
  version: string;
  issuer: string;
  digest: string;
  issuedAt: string;
  expiresAt: string;
  verifiedAt?: string;
  claim?: Claim;
  revoked?: boolean;
  acceptedAt?: string;
  enrollment?: string;
};
type Ref = { id: string; cohort: string };
export type NamedAction =
  | { action: "create"; name: string }
  | { action: "approve" | "reissue" | "revoke"; id: string; version: string };

// Private queue, separate from roster projections and AI context. Only a verified
// claim needs contact data. Drop it from the queue on approval or cancellation.
function state(entry: Entry) {
  if (entry.acceptedAt) return "accepted";
  if (entry.revoked) return "revoked";
  if (entry.claim) return "review";
  return Date.parse(entry.expiresAt) <= Date.now() ? "expired" : "pending";
}
function present(entry: Entry) {
  const {
    id,
    name,
    issuedAt,
    expiresAt,
    verifiedAt,
    acceptedAt,
    version,
    enrollment,
    claim,
  } = entry;
  return {
    id,
    name,
    issuedAt,
    expiresAt,
    verifiedAt,
    acceptedAt,
    version,
    enrollment,
    status: state(entry),
    email: claim?.email,
    phone: claim?.phone,
  };
}
async function unlink(tx: Tx, entry: Entry) {
  const link = await invitationPointer(tx, entry.digest);
  link.remove("account", "named");
  await link.save(tx, false);
}

// A verified email proves inbox access only. Never attach this claimant
// to an existing account, even when a name or CRM contact matches.
async function requireNewAccount(tx: Tx, issuer: string, claim: Claim) {
  const { email, subject } = claim;
  const where = { OR: [{ login: email }, { issuer, subject }] };
  const taken =
    (await tx.memberIdentity.findFirst({ where, select: { subject: true } })) ||
    (await tx.staffIdentity.findFirst({ where, select: { subject: true } })) ||
    (await tx.member.findUnique({
      where: { contact: email },
      select: { id: true },
    })) ||
    (await tx.administrator.findUnique({
      where: { contact: email },
      select: { id: true },
    }));
  fresh(!taken, "อีเมลหรือบัญชีนี้มีในระบบแล้ว กรุณาตรวจทะเบียนเดิมก่อนดำเนินการ");
}
async function approve(c: Ctx, entry: Entry) {
  const claim = entry.claim;
  fresh(claim && state(entry) === "review", "ผู้รับต้องยืนยันอีเมลก่อนอนุมัติ");
  await checkInviter(c.tx, entry, true);
  await requireNewAccount(c.tx, entry.issuer, claim);
  const { email, phone, subject, language } = claim;
  const id = await enrolNewInvitee(c, entry.name, email, language);
  const row = await c.tx.enrollment.findUniqueOrThrow({ where: { id } });
  await bindNewIdentity(c.tx, entry.issuer, subject, row.memberId, email);
  await c.tx.member.update({
    where: { id: row.memberId },
    data: {
      profile: {
        preferredLanguage: language,
        contactDetails: { email, ...(phone ? { phone } : {}) },
      },
    },
  });
  await c.f.save(c.tx);
  await c.sys.save(c.tx, false);
  return {
    ...entry,
    claim: undefined,
    acceptedAt: now(),
    enrollment: id,
    version: randomUUID(),
  };
}

export async function readNamed(
  tx: Tx,
  actor: OfficeContext,
  countOnly: boolean,
  selected?: { id: string; version: string },
) {
  authoriseInvitation(actor);
  allow(actor, "member.add");
  const scope = scopeOf(actor.cohort);
  if (selected) {
    const entry = (
      await Facts.single(tx, scope, "invite", selected.id)
    ).get<Entry>("invite", selected.id);
    fresh(
      entry &&
        entry.cohort === actor.cohort &&
        entry.version === selected.version &&
        state(entry) === "review",
      "คำเชิญนี้เปลี่ยนแปลงแล้ว กรุณาตรวจรายการรออนุมัติอีกครั้ง",
    );
    return present(entry);
  }
  if (countOnly) {
    const [row] = portalDb()
      ? await tx.$queryRaw<
          { total: bigint }[]
        >`SELECT count(*) AS total FROM "OfficeFact" WHERE scope=${scope} AND kind='invite' AND body->>'claim' IS NOT NULL`
      : await tx.$queryRaw<
          { total: bigint }[]
        >`SELECT count(*) AS total FROM "OfficeFact" WHERE scope=${scope} AND kind='invite' AND json_extract(body,'$.claim') IS NOT NULL`;
    return { count: Number(row?.total ?? 0) };
  }
  return (await Facts.load(tx, scope))
    .list<Entry>("invite")
    .sort((a, b) => b.issuedAt.localeCompare(a.issuedAt))
    .map(present);
}

export async function manageNamed(c: Ctx, mode: Mode, input: NamedAction) {
  const { tx, a, cohort } = c;
  authoriseInvitation(a);
  allow(a, "member.add");
  const id = input.action === "create" ? randomUUID() : input.id;
  const group = await Facts.single(tx, scopeOf(cohort), "invite", id);

  const previous =
    input.action === "create"
      ? undefined
      : found(group.get<Entry>("invite", input.id));
  if (input.action !== "create") {
    fresh(previous?.version === input.version && previous.cohort === cohort);
    fresh(!previous.acceptedAt, "อนุมัติคำเชิญแล้ว ให้จัดการสิทธิ์จากทะเบียนผู้เรียน");
  }
  if (input.action !== "revoke") {
    fresh(mode.signup, "ยังไม่ได้เปิดการสร้างบัญชีใหม่ด้วยคำเชิญ กรุณาติดต่อผู้ดูแลระบบ");
    assert(meta(c.f).state !== "alumni", "ปิดรับรายชื่อของรุ่นนี้แล้ว");
  }
  let path: string | undefined;
  let entry: Entry;
  if (input.action === "approve") {
    fresh(previous && previous.issuer === mode.issuer);
    entry = await approve(c, previous);
  } else if (input.action === "revoke") {
    fresh(previous && !previous.revoked);
    await unlink(tx, previous);
    entry = {
      ...previous,
      revoked: true,
      claim: undefined,
      version: randomUUID(),
    };
  } else {
    if (previous) {
      fresh(!previous.claim, "กรุณาตรวจหรือยกเลิกข้อมูลที่ผู้รับยืนยันแล้วก่อนออกลิงก์ใหม่");
      await unlink(tx, previous);
    }
    assert(
      (await tx.enrollment.count({
        where: { cohortId: cohort, status: { not: "suspended" } },
      })) < meta(c.f).capacity,
      "จำนวนรายชื่อเต็มความจุของรุ่นแล้ว",
    );
    const name = input.action === "create" ? input.name : found(previous).name;
    const { token, ...link } = createInvitationLink();
    entry = {
      ...link,
      name,
      cohort,
      id,
      version: randomUUID(),
      by: a.id,
      grant: a.grant,
      role: a.role,
      issuer: mode.issuer,
    };
    const index = await invitationPointer(tx, entry.digest);
    index.set<Ref>("account", "named", { id: entry.id, cohort });
    await index.save(tx, false);
    path = "/#invite=" + token;
  }
  group.set("invite", entry.id, entry);
  await group.save(tx, false);
  await tx.staffAction.create({
    data: {
      administratorId: a.id,
      cohortId: cohort,
      grantId: a.grant,
      action: "member.invite.named." + input.action,
      entityId: entry.enrollment ?? entry.id,
      permission: a.role,
    },
  });
  return { ...present(entry), path };
}

async function activeNamed(tx: Tx, mode: Mode, digest: string, ref: Ref) {
  const group = await Facts.single(tx, scopeOf(ref.cohort), "invite", ref.id);
  const entry = group.get<Entry>("invite", ref.id);
  if (
    !mode.signup ||
    !entry ||
    entry.digest !== digest ||
    entry.issuer !== mode.issuer ||
    entry.cohort !== ref.cohort ||
    state(entry) !== "pending"
  )
    throw new GoneException();
  await checkInviter(tx, entry, true);
  if (
    meta(await Facts.single(tx, ref.cohort, "cohort", "main")).state ===
    "alumni"
  )
    throw new GoneException();
  return { group, entry };
}
export async function inspectWelcome(
  tx: Tx,
  mode: Mode,
  token: string,
  email?: string,
) {
  const digest = invitationDigest(token);
  const link = await invitationPointer(tx, digest);
  const ref = link.get<Ref>("account", "named");
  if (!ref) return inspectInvitation(tx, mode, token, email, link);
  if (email && email.length > 150) throw new UnprocessableEntityException();
  const { entry } = await activeNamed(tx, mode, digest, ref);
  const cohort = found(
    await tx.cohort.findUnique({
      where: { id: entry.cohort },
      select: { label: true },
    }),
  );
  return {
    named: true,
    signup: true,
    digest,
    preview: {
      kind: "named",
      cohortName: cohort.label,
      nameHint: Array.from(entry.name)[0] + "•••",
      expiresAt: entry.expiresAt,
    },
  };
}

// Re-read the link under the same write lock as reissue, revocation and
// approval. No enrollment, account grant or login cookie is created here.
export async function claimNamed(
  tx: Tx,
  proof: WelcomeProof,
  language: Claim["language"],
  identity?: VerifiedIdentity,
) {
  const { mode, digest, email, phone } = proof;
  const ref = (await invitationPointer(tx, digest)).get<Ref>(
    "account",
    "named",
  );
  if (!ref) throw new GoneException();
  const { group, entry } = await activeNamed(tx, mode, digest, ref);
  const claim = {
    subject: verifiedSubject(proof, identity) ?? randomUUID(),
    email,
    phone,
    language,
  };
  await requireNewAccount(tx, mode.issuer, claim);
  await unlink(tx, entry);
  group.set<Entry>("invite", entry.id, {
    ...entry,
    claim,
    verifiedAt: now(),
    version: randomUUID(),
  });
  await group.save(tx, false);
  return { pendingReview: true };
}
