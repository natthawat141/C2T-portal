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
import { SessionScope, StaffId, StaffNeeds } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import { parse } from "../validation.js";
import { current, record, requireRight, type Tx } from "./policy.js";
import type { Permission } from "./catalog.js";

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
});
const referral = z.strictObject({
  enrollmentId: id,
  topic: z.string().trim().min(3).max(200),
  agreed: z.literal(true),
});
const update = z.strictObject({
  version,
  stage: z.enum(["contacted", "negotiating", "won", "lost"]),
  nextStep: z.string().trim().min(2).max(250),
});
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
    const { enrollmentId, sessionId, version, points, publish } = parse(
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
      const existing = await tx.classMark.findUnique({
        where: { enrollmentId_sessionId: key },
      });
      if (
        (existing?.version ?? 0) !== version ||
        (existing?.published && !publish)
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
        sessionId,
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
    const { enrollmentId, topic } = parse(referral, body);
    return this.db.$transaction(async (tx) => {
      const grant = await actor(tx, staff, cohortId, enrollmentId, "BD01");
      if (
        await tx.businessDeal.findFirst({
          where: { enrollmentId, topic, stage: { notIn: ["won", "lost"] } },
        })
      )
        throw new ConflictException();
      const deal = await tx.businessDeal.create({
        data: { enrollmentId, topic },
        select: { id: true },
      });
      await record(tx, grant, "BD01", "deal.referred", deal.id);
      return deal;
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
    const { version, stage, nextStep } = parse(update, body);
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "BD03", {
        cohortId,
      });
      const changed = await tx.businessDeal.updateMany({
        where: {
          id: dealId,
          enrollment: { cohortId, status: "approved" },
          version,
          stage: { notIn: ["won", "lost"] },
          OR: [{ ownerId: null }, { ownerId: staff }],
        },
        data: { stage, nextStep, ownerId: staff, version: { increment: 1 } },
      });
      if (!changed.count) throw new ConflictException();
      await record(tx, grant, "BD03", "deal." + stage, dealId);
      return { id: dealId };
    });
  }
}
