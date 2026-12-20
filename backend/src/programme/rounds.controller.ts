import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import {
  CurrentAccess,
  SessionScope,
  StaffId,
  StaffNeeds,
  type Access,
} from "../access/session.guard.js";
import { current, record, requireRight } from "../admin/policy.js";
import { Database } from "../database/database.module.js";
import { parse } from "../validation.js";

const change = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("open"),
    version: z.literal(0),
    closesAt: z.iso
      .datetime({ offset: true })
      .transform((v) => new Date(v))
      .refine((d) => d > new Date()),
  }),
  z.strictObject({
    action: z.enum(["pause", "resume", "close"]),
    version: z.number().int().positive(),
  }),
]);
function completed(cohortId: string) {
  const now = new Date();
  return { cohortId, publishedAt: { lte: now }, endsAt: { lte: now } };
}

@SessionScope("admin")
@Controller("admin/cohorts/:id/rounds")
export class RoundsController {
  constructor(private readonly db: Database) {}
  @Get()
  @StaffNeeds(["FBK04"])
  list(@StaffId() staff: string, @Param("id") cohortId: string) {
    return this.db.$transaction(async (tx) => {
      requireRight(await current(tx, staff), "FBK04", { cohortId });
      const enrollment = { cohortId, status: "approved" as const };
      const eligible = await tx.enrollment.count({ where: enrollment });
      const result = await tx.reflectionRound.findMany({
        where: { session: completed(cohortId) },
        select: {
          sessionId: true,
          state: true,
          version: true,
          closesAt: true,
          _count: {
            select: { replies: { where: { status: "submitted", enrollment } } },
          },
        },
      });
      return {
        eligible,
        rounds: result.map(({ _count, ...row }) => ({
          ...row,
          state: row.closesAt <= new Date() ? "closed" : row.state,
          submitted: _count.replies,
        })),
      };
    });
  }
  @Post(":session")
  @StaffNeeds(["FBK03"])
  change(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("session") sessionId: string,
    @Body() body: unknown,
  ) {
    const input = parse(change, body);
    return this.db.$transaction(async (tx) => {
      const grants = await current(tx, staff);
      const grant = requireRight(grants, "FBK03", { cohortId });
      const found = await tx.programmeSession.findFirst({
        where: { id: sessionId, ...completed(cohortId) },
        select: { id: true, round: { select: { version: true } } },
      });
      if (!found) throw new NotFoundException();
      if (input.action === "open") {
        requireRight(grants, "FBK01", { cohortId });
        requireRight(grants, "FBK02", { cohortId });
        if (found.round) throw new ConflictException();
        await tx.reflectionRound.create({
          data: { sessionId, closesAt: input.closesAt },
        });
      } else {
        const action = input.action;
        const changed = await tx.reflectionRound.updateMany({
          where: {
            sessionId,
            version: input.version,
            closesAt: { gt: new Date() },
            state:
              action === "close"
                ? { not: "closed" }
                : action === "pause"
                  ? "open"
                  : "paused",
          },
          data: {
            state:
              action === "close"
                ? "closed"
                : action === "pause"
                  ? "paused"
                  : "open",
            version: { increment: 1 },
            ...(action === "close" ? { closesAt: new Date() } : {}),
          },
        });
        if (!changed.count) throw new ConflictException();
      }
      await record(tx, grant, "FBK03", "reflection." + input.action, sessionId);
      return { sessionId };
    });
  }
}

const field = z.string().max(1000).trim();
const answer = z
  .strictObject({
    learning: field,
    support: field,
    improvement: field.default(""),
    questions: field.default(""),
    rating: z.number().int().min(1).max(5).nullable().default(null),
    contactRequested: z.boolean(),
    status: z.enum(["draft", "submitted"]),
  })
  .refine(
    (v) =>
      v.status === "draft" ||
      !!(
        v.learning ||
        v.support ||
        v.improvement ||
        v.questions ||
        v.rating ||
        v.contactRequested
      ),
  );

@Controller("programme/sessions/:id/reflection")
export class ReflectionController {
  constructor(private readonly db: Database) {}
  @Get()
  async get(
    @CurrentAccess() access: Access,
    @Param("id") sessionId: string,
    @Res() res: Response,
  ) {
    const round = await this.db.reflectionRound.findFirst({
      where: { sessionId, session: completed(access.cohortId) },
      select: {
        replies: {
          where: { enrollmentId: access.enrollmentId },
          select: { answers: true },
        },
      },
    });
    if (!round) throw new NotFoundException();
    // The member client expects a JSON null for a round with no saved answers.
    res.json(round.replies[0]?.answers ?? null);
  }
  @Put()
  async save(
    @CurrentAccess() access: Access,
    @Param("id") sessionId: string,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    const input = parse(answer, body);
    const { enrollmentId, cohortId } = access;
    const result = await this.db.$transaction(async (tx) => {
      const round = await tx.reflectionRound.findFirst({
        where: { sessionId, session: completed(cohortId) },
        select: {
          state: true,
          closesAt: true,
          replies: {
            where: { enrollmentId },
            select: { answers: true, status: true },
          },
        },
      });
      if (!round) throw new NotFoundException();
      const previous = round.replies[0];
      if (previous?.status === "submitted")
        return isDeepStrictEqual(previous.answers, input)
          ? null
          : "reflection_submitted";
      if (round.state !== "open" || round.closesAt <= new Date())
        return "reflection_closed";
      const data = { answers: input, status: input.status };
      await tx.reflectionReply.upsert({
        where: { enrollmentId_sessionId: { enrollmentId, sessionId } },
        create: { ...data, enrollmentId, sessionId },
        update: data,
      });
      return null;
    });
    if (result)
      res
        .status(409)
        .type("application/problem+json")
        .json({ code: result, status: 409 });
    else res.json(input);
  }
}
