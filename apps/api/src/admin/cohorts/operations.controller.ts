import { trackDeal, writeBrief } from "../deal-record.js";
import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import {
  SessionScope,
  StaffId,
  StaffNeeds,
} from "../../access/session.guard.js";
import { Database } from "../../database/database.module.js";
import { parse } from "../../validation.js";
import { current, live, record, requireRight, type Tx } from "../policy.js";
import type { Permission } from "../catalog.js";

const id = z.string().min(1).max(128);
const version = z.number().int().nonnegative();
const session = { enrollmentId: id, sessionId: id, version };
const callInput = z
  .strictObject({
    ...session,
    outcome: z.enum(["confirmed", "unavailable", "retry"]),
    nextAt: z.iso
      .datetime({ offset: true })
      .transform((v) => new Date(v))
      .optional(),
  })
  .refine(
    (v) =>
      (v.outcome === "retry") === !!v.nextAt &&
      (!v.nextAt || v.nextAt > new Date()),
  );
const scoreInput = z.strictObject({
  ...session,
  points: z.number().int().min(0).max(100),
  publish: z.boolean(),
  reason: z.string().trim().min(3).max(300).optional(),
});
const referral = z.strictObject({
  enrollmentId: id,
  topic: z.string().trim().min(3).max(200),
  agreed: z.literal(true),
  agreedVia: z.enum(["call", "chat", "in_person", "email"]),
});
const update = z.discriminatedUnion("stage", [
  z.strictObject({
    version,
    stage: z.literal("transfer"),
    ownerId: id,
    reason: z.string().trim().min(2).max(250).optional(),
  }),
  z.strictObject({
    version,
    stage: z.enum(["new", "contacted", "negotiating", "won", "lost"]),
    nextStep: z.string().trim().min(2).max(250),
    brief: z.unknown().optional(),
    nextAt: z.iso
      .datetime({ offset: true })
      .transform((v) => new Date(v))
      .refine((v) => v > new Date())
      .optional(),
  }),
]);
async function actor(
  tx: Tx,
  staff: string,
  cohortId: string,
  enrollmentId: string,
  code: Permission,
) {
  const member = await tx.enrollment.findFirst({
    where: { id: enrollmentId, cohortId, status: "approved" },
    select: { team: true, rmGrantId: true },
  });
  if (!member) throw new ForbiddenException();
  return requireRight(await current(tx, staff), code, { cohortId, ...member });
}

@SessionScope("admin")
@Controller("admin/cohorts/:id")
export class OperationsController {
  constructor(private readonly db: Database) {}
  @Post("calls")
  @StaffNeeds(["REL02"])
  call(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { enrollmentId, sessionId, version, outcome, nextAt } = parse(
      callInput,
      body,
    );
    return this.db.$transaction(async (tx) => {
      const grant = await actor(tx, staff, cohortId, enrollmentId, "REL02");
      const event = await tx.programmeSession.findFirst({
        where: { id: sessionId, cohortId, publishedAt: { lte: new Date() } },
      });
      if (!event) throw new ForbiddenException();
      if (event.endsAt <= new Date() || (nextAt && nextAt >= event.endsAt))
        throw new ConflictException();
      const key = { enrollmentId, sessionId };
      const currentCall = await tx.supportCall.findUnique({
        where: { enrollmentId_sessionId: key },
      });
      if ((currentCall?.version ?? 0) !== version)
        throw new ConflictException();
      await tx.supportCall.upsert({
        where: { enrollmentId_sessionId: key },
        create: { ...key, outcome, nextAt },
        update: { outcome, nextAt: nextAt ?? null, version: { increment: 1 } },
      });
      await record(
        tx,
        grant,
        "REL02",
        "call." + outcome,
        enrollmentId,
        sessionId,
      );
      return { id: enrollmentId };
    });
  }
  @Post("marks")
  @StaffNeeds(["SCR05"])
  mark(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { enrollmentId, sessionId, version, points, publish, reason } = parse(
      scoreInput,
      body,
    );
    return this.db.$transaction(async (tx) => {
      const grant = await actor(tx, staff, cohortId, enrollmentId, "SCR05");
      if (grant.role !== "D") throw new ForbiddenException();
      if (publish) requireRight([grant], "SCR11", { cohortId });
      const event = await tx.programmeSession.findFirst({
        where: { id: sessionId, cohortId, publishedAt: { lte: new Date() } },
      });
      if (!event) throw new ForbiddenException();
      const key = { enrollmentId, sessionId };
      if (publish && event.endsAt > new Date()) throw new ConflictException();
      const roster = await tx.sessionRoster.findUnique({
        where: { sessionId },
      });
      if (
        roster &&
        !(JSON.parse(roster.enrollmentIds) as string[]).includes(enrollmentId)
      )
        throw new ForbiddenException();
      const existing = await tx.classMark.findUnique({
        where: { enrollmentId_sessionId: key },
      });
      if (
        (existing?.version ?? 0) !== version ||
        (existing?.published && (!publish || !reason))
      )
        throw new ConflictException();
      await tx.classMark.upsert({
        where: { enrollmentId_sessionId: key },
        create: { ...key, points, published: publish },
        update: { points, published: publish, version: { increment: 1 } },
      });
      await record(
        tx,
        grant,
        publish ? "SCR11" : "SCR05",
        publish ? "mark.published" : "mark.draft",
        enrollmentId,
        existing?.published
          ? JSON.stringify({
              sessionId,
              previous: existing.points,
              points,
              reason,
            })
          : sessionId,
      );
      return { id: enrollmentId };
    });
  }
  @Post("deals")
  @StaffNeeds(["BD01"])
  refer(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { enrollmentId, topic, agreedVia } = parse(referral, body);
    return this.db.$transaction(async (tx) => {
      const grant = await actor(tx, staff, cohortId, enrollmentId, "BD01");
      const duplicate = await tx.businessDeal.findFirst({
        where: {
          officeManaged: false,
          enrollmentId,
          topic,
          stage: { notIn: ["won", "lost"] },
        },
        select: { id: true },
      });
      if (duplicate)
        throw new ConflictException({
          code: "DEAL_EXISTS",
          reference: duplicate.id,
        });
      const deal = await tx.businessDeal.create({
        data: { officeManaged: false, enrollmentId, topic },
      });
      // Attested by staff, not an electronic signature by the member.
      await record(
        tx,
        grant,
        "BD01",
        "deal.referred",
        deal.id,
        JSON.stringify({
          evidence: "staff_attestation",
          via: agreedVia,
          scope: "cohort_bd_contact_v1",
          fields: ["name", "contact", "topic"],
        }),
      );
      await trackDeal(tx, staff, "deal.referred", null, deal);
      return { id: deal.id };
    });
  }
  @Patch("deals/:deal")
  @StaffNeeds(["BD03"])
  progress(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("deal") dealId: string,
    @Body() body: unknown,
  ) {
    const input = parse(update, body);
    const { version, stage } = input;
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "BD03", {
        cohortId,
      });
      const openDeal = {
        officeManaged: false,
        id: dealId,
        enrollment: { cohortId, status: "approved" as const },
        version,
        stage: { notIn: ["won" as const, "lost" as const] },
      };
      const deal = await tx.businessDeal.findFirst({ where: openDeal });
      if (!deal) throw new ConflictException();
      if (input.stage === "transfer") {
        if (!deal?.ownerId || deal.ownerId === input.ownerId)
          throw new ConflictException();
        const eligible = (administratorId: string) =>
          tx.staffGrant.findFirst({
            where: { ...live(), cohortId, role: "B", administratorId },
          });
        if (deal.ownerId !== staff && (await eligible(deal.ownerId)))
          throw new ForbiddenException();
        if (!(await eligible(input.ownerId))) throw new ForbiddenException();
        const moved = await tx.businessDeal.updateMany({
          where: { ...openDeal, ownerId: deal.ownerId },
          data: { ownerId: input.ownerId, version: { increment: 1 } },
        });
        if (!moved.count) throw new ConflictException();
        await record(
          tx,
          grant,
          "BD03",
          "deal.transferred",
          dealId,
          input.ownerId,
        );
        await trackDeal(
          tx,
          staff,
          "deal.transferred",
          deal,
          { ...deal, ownerId: input.ownerId, version: version + 1 },
          input.reason,
        );
        return { id: dealId };
      }
      if (deal.ownerId && deal.ownerId !== staff) throw new ConflictException();
      if (stage === "new" && deal.stage !== "new")
        throw new ConflictException();
      if (!deal.ownerId && stage !== deal.stage)
        throw new ConflictException("กรุณารับดีลก่อน");
      const change = {
        stage: input.stage,
        nextStep: input.nextStep,
        nextAt:
          stage === "won" || stage === "lost" ? null : (input.nextAt ?? null),
        ownerId: staff,
      };
      const changed = await tx.businessDeal.updateMany({
        where: { ...openDeal, ownerId: deal.ownerId },
        data: { ...change, version: { increment: 1 } },
      });
      if (!changed.count) throw new ConflictException();
      if (input.brief !== undefined) await writeBrief(tx, dealId, input.brief);
      const action = !deal.ownerId
        ? "deal.claimed"
        : deal.stage === stage
          ? "deal.updated"
          : "deal." + stage;
      await record(tx, grant, "BD03", action, dealId);
      await trackDeal(tx, staff, action, deal, {
        ...deal,
        ...change,
        version: version + 1,
      });
      return { id: dealId };
    });
  }
}
