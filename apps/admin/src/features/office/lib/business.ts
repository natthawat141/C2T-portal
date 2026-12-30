import type { Deal, Need, OfficeData } from "@c2t/types/office";
import { label, type Query } from "./context";
import { activeDeal, missingReceipt } from "@c2t/types/office-work";
export { missingReceipt };

export const ticketRef = (deal: Deal) =>
  "BD-" + deal.id.slice(-8).toUpperCase();

// Home and the BD desk put overdue appointments first, followed by new
// handoffs and deals that still need a follow-up date.
export function dealPriority(deal: Deal, now: string) {
  if (!activeDeal(deal)) return deal.stage === "returned" ? 3 : 4;
  if (deal.due && Date.parse(deal.due) < Date.parse(now)) return 0;
  return deal.awaitingAcceptance || deal.stage === "new" || !deal.due ? 1 : 2;
}

export function orderedDeals(deals: Deal[], now: string) {
  return [...deals].sort(
    (a, b) =>
      dealPriority(a, now) - dealPriority(b, now) ||
      (activeDeal(a) && activeDeal(b)
        ? (a.due || "z").localeCompare(b.due || "z")
        : 0),
  );
}

export const amountIds = {
  open: "มูลค่าดีลเปิดที่ประเมินแล้ว",
  won: "มูลค่าดีลชนะที่ยืนยัน",
  income: "รายรับ C2T ที่ยืนยัน",
};
export const openDeal = (r: Pick<Deal, "stage">) =>
  !["won", "lost", "withdrawn"].includes(r.stage);
type Slice<T> = { id: string; name: string; match: (record: T) => boolean };
export const unownedCallbacks: Slice<Need> = {
  id: "business-noRm",
  name: "คำขอติดต่อที่ยังไม่มีผู้ดูแล",
  match: (r) =>
    r.callback &&
    !r.owner &&
    !["referred", "closed", "withdrawn"].includes(r.status),
};

// Report stages refer to the recorded deal stage, not the operational board's
// additional "paused" / "assigned but not contacted" groupings.
export function dealSlice(d: OfficeData, id: string): Slice<Deal> {
  const scope = (name: string, match: Slice<Deal>["match"]): Slice<Deal> => ({
    id,
    name,
    match: (r) => !(d.context.role === "B" && r.paused) && match(r),
  });
  switch (id) {
    case "business-missing":
      return scope(
        "ยังไม่นัดครั้งถัดไป",
        (r) =>
          (d.context.role === "B" ? activeDeal(r) : !r.paused && openDeal(r)) &&
          !r.due,
      );
    case "business-overdue":
      return scope(
        "เลยกำหนดนัดติดตาม",
        (r) =>
          !r.paused &&
          openDeal(r) &&
          !!r.due &&
          Date.parse(r.due) < Date.parse(d.now),
      );
    case "business-unassigned":
      return scope(
        "ยังไม่มอบหมาย BD",
        (r) => !r.paused && openDeal(r) && !r.owner,
      );
    case "business-new":
      return scope("รอ BD รับเรื่อง", (r) => !!r.awaitingAcceptance && !r.paused);
    case "business-estimate":
      return scope(
        "ยังไม่ประเมินมูลค่า",
        (r) => !r.paused && openDeal(r) && r.value === undefined,
      );
    case "business-wonValue":
      return scope(
        "ยังไม่ระบุมูลค่าดีลที่ชนะ",
        (r) => !r.paused && r.stage === "won" && r.value === undefined,
      );
    case "business-income":
      return scope("รอยืนยันรายรับ", missingReceipt);
  }
  const stage = d.insights?.stages.find(
    (s) => "business-stage-" + s.label === id,
  );
  return stage
    ? scope(
        stage.label === "new" ? "ยังไม่เริ่มติดต่อ" : label(stage.label),
        (r) => r.stage === stage.label,
      )
    : scope("ไม่มีรายการในกลุ่มนี้", () => false);
}

// An aggregate may include records withheld from this user's snapshot.
// Never open a misleading partial list or infer amounts from hidden fields.
export function reportTarget(
  d: OfficeData,
  id: string,
  count: number,
): Query | undefined {
  if (!count) return;
  if (id === unownedCallbacks.id) {
    if (
      d.context.pages.includes("needs") &&
      d.needs.filter(unownedCallbacks.match).length === count
    )
      return { view: "needs", filter: id, from: "overview" };
    return;
  }
  if (!d.context.pages.includes("deals")) return;
  const slice = dealSlice(d, id);
  if (d.deals.filter(slice.match).length === count)
    return { view: "deals", filter: id, from: "report" };
}
