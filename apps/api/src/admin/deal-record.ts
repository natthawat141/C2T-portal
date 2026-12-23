import { z } from "zod";
import { parse } from "../validation.js";
import type { BusinessDeal, DealBrief } from "../generated/prisma/client.js";
import type { Tx } from "./policy.js";

// Financial totals use THB elsewhere. This amount belongs to the customer's
// brief and must retain its own currency rather than be added to those totals.
const field = (max: number) => z.string().trim().max(max).optional();
const briefInput = z
  .strictObject({
    company: field(150),
    location: field(150),
    industry: field(100),
    opportunity: z
      .enum(["", "ลงทุน", "ซื้อขาย", "จัดตั้งบริษัท", "ที่ปรึกษา", "หาพันธมิตร", "อื่น ๆ"])
      .optional(),
    timeframe: field(120),
    decisionMaker: field(150),
    requirement: field(900),
    budget: z
      .string()
      .regex(/^\d{0,12}$/)
      .optional(),
    currency: z
      .enum(["", "THB", "CNY", "USD", "EUR", "JPY", "HKD", "SGD"])
      .optional(),
  })
  .refine((x) => Boolean(x.budget) === Boolean(x.currency));

export async function writeBrief(tx: Tx, dealId: string, raw: unknown) {
  const v = parse(briefInput, raw);
  const data = {
    company: v.company || null,
    industry: v.industry || null,
    location: v.location || null,
    opportunity: v.opportunity || null,
    timeframe: v.timeframe || null,
    requirement: v.requirement || null,
    decisionMaker: v.decisionMaker || null,
    budget: v.budget ? BigInt(v.budget) : null,
    currency: v.currency || null,
  };
  await tx.dealBrief.upsert({
    where: { dealId },
    create: { dealId, ...data },
    update: data,
  });
}

export function readBrief(row: DealBrief | null) {
  if (!row) return undefined;
  return {
    company: row.company ?? "",
    industry: row.industry ?? "",
    location: row.location ?? "",
    opportunity: row.opportunity ?? "",
    timeframe: row.timeframe ?? "",
    requirement: row.requirement ?? "",
    decisionMaker: row.decisionMaker ?? "",
    budget: row.budget?.toString() ?? "",
    currency: row.currency ?? "",
  };
}

export function trackDeal(
  tx: Tx,
  actorId: string,
  kind: string,
  before: BusinessDeal | null,
  after: BusinessDeal,
  outcome?: string,
) {
  return tx.dealActivity.create({
    data: {
      dealId: after.id,
      revision: after.version,
      actorId,
      kind,
      previousStage: before?.stage,
      stage: after.stage,
      previousOwner: before?.ownerId,
      ownerId: after.ownerId,
      outcome,
      nextAt: after.nextAt,
      nextStep: after.nextStep,
    },
  });
}
