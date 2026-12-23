import type { Deal } from "@/api/cohortTypes";

export type DealBucket = Deal["stage"] | "paused" | "other-new";
export type DealFilter = DealBucket | "" | "closed" | "due";
export function closed(stage: Deal["stage"]) {
  return stage === "won" || stage === "lost";
}

// A suspension masks details, but cannot turn completed business back into work.
export function dealBucket(deal: Deal): DealBucket {
  if (closed(deal.stage)) return deal.stage;
  if (deal.paused) return "paused";
  if (deal.stage === "new" && !deal.canEdit) return "other-new";
  return deal.stage;
}

export function matchesDeal(deal: Deal, filter: DealFilter, now: number) {
  switch (filter) {
    case "":
      return true;
    case "closed":
      return closed(deal.stage);
    case "due":
      return (
        !closed(deal.stage) &&
        !deal.paused &&
        deal.canEdit &&
        !!deal.nextAt &&
        Date.parse(deal.nextAt) <= now
      );
    default:
      return dealBucket(deal) === filter;
  }
}
