import { randomUUID } from "node:crypto";
import { callbackLabels, callbackTopics } from "@c2t/types";
import { Prisma } from "../generated/prisma/client.js";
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
import { roster } from "../admin/classroom/roster.js";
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
      const grants = await current(tx, staff);
      requireRight(grants, "FBK04", { cohortId });
      const showRatings = grants.some(
        (g) => g.cohortId === cohortId && ["L", "P", "D"].includes(g.role),
      );
      const enrollment = { cohortId, status: "approved" as const };
      const eligible = await tx.enrollment.count({ where: enrollment });
      const result = await tx.reflectionRound.findMany({
        where: { session: completed(cohortId) },
        select: {
          sessionId: true,
          state: true,
          version: true,
          closesAt: true,
          legacy: true,
          eligibleIds: true,
          replies: {
            where: { status: "submitted" },
            select: { answers: true },
          },
        },
      });
      return {
        eligible,
        rounds: result.map(({ eligibleIds, replies, ...row }) => {
          const closed = row.state === "closed" || row.closesAt <= new Date();
          const ratings = replies
            .map((r) => (r.answers as { rating?: number } | null)?.rating)
            .filter(
              (v): v is number => typeof v === "number" && v >= 1 && v <= 5,
            );
          return {
            ...row,
            state: closed ? "closed" : row.state,
            eligible: eligibleIds
              ? (JSON.parse(eligibleIds) as string[]).length
              : eligible,
            submitted: replies.length,
            ...(closed && showRatings && ratings.length >= 5
              ? {
                  ratings: {
                    count: ratings.length,
                    average:
                      Math.round(
                        (10 * ratings.reduce((n, v) => n + v, 0)) /
                          ratings.length,
                      ) / 10,
                  },
                }
              : {}),
          };
        }),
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
        const ids = await roster(tx, cohortId, sessionId);
        const eligible = await tx.enrollment.findMany({
          where: { cohortId, status: "approved", id: { in: ids } },
          select: { id: true },
        });
        if (!eligible.length) throw new ConflictException();
        await tx.reflectionRound.create({
          data: {
            sessionId,
            closesAt: input.closesAt,
            eligibleIds: JSON.stringify(eligible.map((e) => e.id)),
          },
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
    callbackTopic: z.enum(callbackTopics).optional(),
    contactLanguage: z.enum(["th", "en", "zh"]).optional(),
    status: z.enum(["draft", "submitted"]),
  })
  .refine((v) =>
    v.contactRequested
      ? !!(v.callbackTopic && v.contactLanguage)
      : !(v.callbackTopic || v.contactLanguage),
  )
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
        eligibleIds: true,
        replies: {
          where: { enrollmentId: access.enrollmentId },
          select: { answers: true },
        },
      },
    });
    if (
      !round ||
      !round.eligibleIds ||
      !(JSON.parse(round.eligibleIds) as string[]).includes(access.enrollmentId)
    )
      throw new NotFoundException();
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
    const result = await this.db
      .$transaction(async (tx) => {
        const round = await tx.reflectionRound.findFirst({
          where: { sessionId, session: completed(cohortId) },
          select: {
            state: true,
            closesAt: true,
            eligibleIds: true,
            session: { select: { title: true } },
            replies: {
              where: { enrollmentId },
              select: { answers: true, status: true },
            },
          },
        });
        if (
          !round ||
          !round.eligibleIds ||
          !(JSON.parse(round.eligibleIds) as string[]).includes(
            access.enrollmentId,
          )
        )
          throw new NotFoundException();
        const previous = round.replies[0];
        if (previous?.status === "submitted")
          return isDeepStrictEqual(previous.answers, input)
            ? null
            : "reflection_submitted";
        if (round.state !== "open" || round.closesAt <= new Date())
          return "reflection_closed";
        const data = { answers: input, status: input.status };
        if (previous) {
          const saved = await tx.reflectionReply.updateMany({
            where: { enrollmentId, sessionId, status: "draft" },
            data,
          });
          if (!saved.count) return "reflection_submitted";
        } else {
          await tx.reflectionReply.create({
            data: { ...data, enrollmentId, sessionId },
          });
        }
        // The service queue must never receive the reflection text or rating.
        if (
          input.status === "submitted" &&
          input.contactRequested &&
          input.callbackTopic &&
          input.contactLanguage
        ) {
          const language = input.contactLanguage;
          const source = {
            th: "ขอติดต่อกลับจากแบบประเมิน",
            en: "Survey callback",
            zh: "问卷回电请求",
          }[language];
          await tx.supportRequest.create({
            data: {
              enrollmentId,
              category: "programme",
              language,
              reference:
                "C2T-" +
                randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase(),
              clientRequestId: "reflection:" + sessionId,
              subject: callbackLabels[input.callbackTopic][language],
              description: source + " · " + round.session.title,
            },
          });
        }
        return null;
      })
      .catch(async (error: unknown) => {
        if (
          !(error instanceof Prisma.PrismaClientKnownRequestError) ||
          error.code !== "P2002"
        )
          throw error;
        // Two first submissions can race on the unique enrollment/session key.
        const winner = await this.db.reflectionReply.findUnique({
          where: { enrollmentId_sessionId: { enrollmentId, sessionId } },
          select: { answers: true, status: true },
        });
        if (!winner) throw error;
        return isDeepStrictEqual(winner.answers, input)
          ? null
          : "reflection_submitted";
      });
    if (result)
      res
        .status(409)
        .type("application/problem+json")
        .json({ code: result, status: 409 });
    else res.json(input);
  }
}
