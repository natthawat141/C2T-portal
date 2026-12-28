import type { OfficeContext } from "@c2t/types/office";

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
  return a.role === "X" || (["R", "L"].includes(a.role) && allowedPerson);
}
