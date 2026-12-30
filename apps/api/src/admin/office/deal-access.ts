import type { Need, OfficeContext } from "@c2t/types/office";
import { check, extra, type Ctx } from "./facts.js";

export type DealMeta = {
  need: string;
  description: string;
  contactAllowed: boolean;
  stage?: string;
  partner?: string;
  partnerUntil?: string;
  partnerNote?: string;
  value?: number;
  income?: number;
  loss?: string;
  closedAt?: string;
  released?: { at: string; by: string; reason: string };
  // Each transfer starts a fresh invitation, even if the same BD returns.
  assignment?: {
    key: string;
    at: string;
    acceptedAt?: string;
    hasBrief?: boolean;
    hasEstimate?: boolean;
  };
};

export function publicDeal(
  a: OfficeContext,
  meta: DealMeta,
  owner: string | null,
  allowedPerson: boolean,
) {
  if (a.role === "Y")
    return (
      meta.partner === a.id &&
      !!meta.partnerUntil &&
      Date.parse(meta.partnerUntil) > Date.now()
    );
  if (a.role === "B") return !!owner && owner === a.id;
  return a.role === "X" || (["R", "L", "H"].includes(a.role) && allowedPerson);
}

export function awaitingAcceptance(
  meta: DealMeta | undefined,
  owner: string | null | undefined,
  stage: string,
) {
  if (!owner || ["won", "lost", "withdrawn"].includes(stage)) return false;
  // Older records had no acceptance timestamp. Existing activity is preserved
  // without inventing a time or treating ownership as an acknowledgement.
  return meta?.assignment ? !meta.assignment.acceptedAt : stage === "new";
}

export function contactAllowed(
  need: Need,
  meta: DealMeta,
  owner: string | null,
  stage: string,
  time = Date.now(),
) {
  return !!(
    need.consent &&
    meta.contactAllowed &&
    !["won", "lost", "withdrawn"].includes(stage) &&
    (!need.recipient || need.recipient === owner) &&
    (need.until ? Date.parse(need.until) > time : !!need.recipient)
  );
}

type Party = { id: string; status: string; rmGrantId: string | null };

export function canJoinDealChat(
  c: Ctx,
  person: Party,
  need: Need,
  meta: DealMeta,
  owner: string | null,
  stage: string,
) {
  if (
    person.status !== "approved" ||
    !person.rmGrantId ||
    !owner ||
    extra(c.f, person.id).paused ||
    !contactAllowed(need, meta, owner, stage) ||
    awaitingAcceptance(meta, owner, stage) ||
    !c.staff.some((s) => s.role === "R" && s.id === person.rmGrantId) ||
    !c.staff.some((s) => s.role === "B" && s.account === owner)
  )
    return false;
  const { a } = c;
  return (
    (a.role === "R" && a.grant === person.rmGrantId) ||
    (a.role === "B" && a.id === owner) ||
    (a.role === "M" && a.id === person.id)
  );
}

export function dealRoomScope(
  meta: DealMeta,
  ownerId: string,
  rmGrantId: string,
) {
  return JSON.stringify([meta.assignment?.key ?? "legacy", ownerId, rmGrantId]);
}

// All reads, attachment downloads and sends re-check the current assignment.
// No private RM chat, cover or supervisor access carries over to this room.
export async function dealChatAccess(c: Ctx, id: string) {
  const row = await c.tx.businessDeal.findFirst({
    where: { id, officeManaged: true, enrollment: { cohortId: c.cohort } },
    select: {
      ownerId: true,
      topic: true,
      stage: true,
      version: true,
      enrollment: { select: { id: true, status: true, rmGrantId: true } },
    },
  });
  const meta = c.f.get<DealMeta>("deal", id);
  const need = meta && c.f.get<Need>("need", meta.need);
  check(
    row?.ownerId &&
      row.enrollment.rmGrantId &&
      meta &&
      need &&
      need.deal === id &&
      need.person === row.enrollment.id &&
      canJoinDealChat(
        c,
        row.enrollment,
        need,
        meta,
        row.ownerId,
        meta.stage ?? row.stage,
      ),
  );
  return {
    person: row.enrollment.id,
    owner: row.ownerId,
    rmGrantId: row.enrollment.rmGrantId,
    title: row.topic,
    version: row.version,
    chatScope: dealRoomScope(meta, row.ownerId, row.enrollment.rmGrantId),
  };
}
