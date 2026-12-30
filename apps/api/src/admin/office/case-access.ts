import { z } from "zod";
import type { CaseItem, OfficeContext } from "@c2t/types/office";
import { assignedTo, type Facts } from "./facts.js";
export type CaseMeta = {
  type: string;
  priority: string;
  updated: string;
  parent?: string;
  contact?: string;
  initiator?: string;
  source?: "chat" | "member" | "staff";
  waiting?: "member" | "team" | "staff";
  offered?: string;
  due?: string;
  takeover?: string;
  takeoverUntil?: string;
  previous?: string;
  event?: string;
};
// Existing member requests use a UUID. Survey callbacks have a separate prefix.
// Seeded or imported rows may have no evidence of who started the case.
export function caseSource(
  meta: CaseMeta,
  request: string | null,
): CaseItem["source"] {
  if (meta.parent) return "split";
  if (meta.source) return meta.source;
  if (request?.startsWith("reflection:")) return "reflection";
  if (z.uuid().safeParse(request).success) return "member";
}

export function caseAccess(
  a: OfficeContext,
  info: CaseMeta,
  row: { ownerGrantId: string | null; language: string },
  e: { rmGrantId: string | null; team: string; id: string },
  f: Facts,
) {
  const actualOwner = info.takeover || row.ownerGrantId;
  const owned = !!actualOwner && actualOwner === a.grant;
  const central =
    a.role === "C" &&
    row.language === a.language &&
    e.team === a.team &&
    info.type === "general";
  const lead = a.role === "H" && e.team === a.team;
  const rm = a.role === "R" && assignedTo(a, f, e);
  const member = a.role === "M" && a.id === e.id;
  const full = ["X", "L"].includes(a.role);
  const toMe = info.offered === a.grant && (central || rm || lead || full);
  const canOpen =
    full ||
    member ||
    (owned && (central || lead || rm)) ||
    (rm && info.type === "private" && !actualOwner && !info.offered);
  const canTake = !actualOwner && !info.offered && (central || full || lead);
  const canAnswer =
    canOpen &&
    !member &&
    (owned || (!info.takeover && (a.role === "L" || (rm && !actualOwner))));
  return {
    show: canOpen || canTake || lead || toMe,
    canOpen,
    canTake,
    canAnswer,
    toMe,
  };
}
