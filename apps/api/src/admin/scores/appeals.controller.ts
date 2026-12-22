import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import {
  CurrentAccess,
  SessionScope,
  StaffId,
  StaffNeeds,
  type Access,
} from "../../access/session.guard.js";
import { Database } from "../../database/database.module.js";
import { parse } from "../../validation.js";
import { current, record, requireRight } from "../policy.js";

const reason = z.string().trim().min(3).max(3000);
@Controller("programme/sessions/:session/appeals")
export class MemberAppealsController {
  constructor(private readonly db: Database) {}
  private async eligible(access: Access, sessionId: string) {
    const mark = await this.db.classMark.findFirst({
      where: {
        enrollmentId: access.enrollmentId,
        sessionId,
        published: true,
        session: {
          cohortId: access.cohortId,
          publishedAt: { lte: new Date() },
          endsAt: { lte: new Date() },
        },
      },
    });
    if (!mark) throw new ForbiddenException();
  }
  @Get()
  async list(
    @CurrentAccess() access: Access,
    @Param("session") sessionId: string,
  ) {
    await this.eligible(access, sessionId);
    return this.db.scoreAppeal.findMany({
      where: {
        enrollmentId: access.enrollmentId,
        cohortId: access.cohortId,
        sessionId,
      },
      select: {
        id: true,
        reason: true,
        state: true,
        response: true,
        createdAt: true,
        resolvedAt: true,
      },
      orderBy: { createdAt: "desc" },
    });
  }
  @Post()
  async create(
    @CurrentAccess() access: Access,
    @Param("session") sessionId: string,
    @Body() body: unknown,
  ) {
    const input = parse(z.strictObject({ reason }), body);
    return this.db.$transaction(async (tx) => {
      const mark = await tx.classMark.findFirst({
        where: {
          enrollmentId: access.enrollmentId,
          sessionId,
          published: true,
          session: {
            cohortId: access.cohortId,
            publishedAt: { lte: new Date() },
            endsAt: { lte: new Date() },
          },
        },
      });
      if (!mark) throw new ForbiddenException();
      if (
        await tx.scoreAppeal.findFirst({
          where: {
            enrollmentId: access.enrollmentId,
            sessionId,
            state: "open",
          },
        })
      )
        throw new ConflictException();
      try {
        return await tx.scoreAppeal.create({
          data: {
            cohortId: access.cohortId,
            enrollmentId: access.enrollmentId,
            sessionId,
            reason: input.reason,
          },
        });
      } catch (error) {
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "P2002"
        )
          throw new ConflictException();
        throw error;
      }
    });
  }
}
@SessionScope("admin")
@Controller("admin/cohorts/:cohort/appeals")
export class StaffAppealsController {
  constructor(private readonly db: Database) {}
  @Get()
  @StaffNeeds(["SCR05"])
  async list(@StaffId() staff: string, @Param("cohort") cohortId: string) {
    const grant = requireRight(await current(this.db, staff), "SCR05", {
      cohortId,
    });
    if (grant.role !== "D") throw new ForbiddenException();
    const items = await this.db.scoreAppeal.findMany({
      where: { cohortId },
      orderBy: { createdAt: "desc" },
    });
    const members = await this.db.enrollment.findMany({
      where: { cohortId, id: { in: items.map((a) => a.enrollmentId) } },
      select: {
        id: true,
        member: { select: { displayName: true, registeredName: true } },
      },
    });
    const sessions = await this.db.programmeSession.findMany({
      where: { cohortId, id: { in: items.map((a) => a.sessionId) } },
      select: { id: true, title: true },
    });
    const marks = await this.db.classMark.findMany({
      where: {
        enrollmentId: { in: items.map((a) => a.enrollmentId) },
        sessionId: { in: items.map((a) => a.sessionId) },
      },
      select: {
        enrollmentId: true,
        sessionId: true,
        points: true,
        version: true,
        published: true,
      },
    });
    return items.map((item) => ({
      ...item,
      name:
        members.find((m) => m.id === item.enrollmentId)?.member
          .registeredName ??
        members.find((m) => m.id === item.enrollmentId)?.member.displayName ??
        "ผู้เรียน",
      session:
        sessions.find((s) => s.id === item.sessionId)?.title ?? "คาบเรียน",
      mark:
        marks.find(
          (m) =>
            m.enrollmentId === item.enrollmentId &&
            m.sessionId === item.sessionId &&
            m.published,
        ) ?? null,
    }));
  }
  @Patch(":appeal")
  @StaffNeeds(["SCR05"])
  async resolve(
    @StaffId() staff: string,
    @Param("cohort") cohortId: string,
    @Param("appeal") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(
      z.strictObject({
        version: z.number().int().positive(),
        markVersion: z.number().int().positive(),
        response: reason,
        points: z.number().int().min(0).max(100).optional(),
      }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "SCR05", {
        cohortId,
      });
      if (grant.role !== "D") throw new ForbiddenException();
      const appeal = await tx.scoreAppeal.findFirst({
        where: { id, cohortId, state: "open", version: input.version },
      });
      if (!appeal) throw new ConflictException();
      const mark = await tx.classMark.findFirst({
        where: {
          enrollmentId: appeal.enrollmentId,
          sessionId: appeal.sessionId,
          published: true,
          version: input.markVersion,
          session: {
            cohortId,
            publishedAt: { lte: new Date() },
            endsAt: { lte: new Date() },
          },
        },
      });
      if (!mark) throw new ConflictException();
      if (input.points !== undefined) {
        requireRight([grant], "SCR11", { cohortId });
        const changed = await tx.classMark.updateMany({
          where: {
            enrollmentId: appeal.enrollmentId,
            sessionId: appeal.sessionId,
            published: true,
            version: input.markVersion,
          },
          data: { points: input.points, version: { increment: 1 } },
        });
        if (!changed.count) throw new ConflictException();
      }
      const updated = await tx.scoreAppeal.updateMany({
        where: { id, cohortId, version: input.version, state: "open" },
        data: {
          state: "resolved",
          response: input.response,
          resolvedAt: new Date(),
          version: { increment: 1 },
        },
      });
      if (!updated.count) throw new ConflictException();
      await record(
        tx,
        grant,
        "SCR05",
        input.points === undefined ? "appeal.resolved" : "appeal.corrected",
        id,
        input.points === undefined
          ? undefined
          : `${mark.points} -> ${input.points}`,
      );
      return { id };
    });
  }
}
