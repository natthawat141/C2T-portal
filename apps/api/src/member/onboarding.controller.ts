import { storeAvatar } from "./avatar.js";
import { progress } from "../tour-progress.js";
import type { Response } from "express";
import {
  Res,
  Controller,
  Get,
  Put,
  Post,
  HttpCode,
  Body,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import {
  draftOf,
  registration,
  draftSchema,
  profileSchema,
} from "./profile.js";
import { parse } from "../validation.js";

@Controller("onboarding")
export class OnboardingController {
  constructor(private readonly db: Database) {}
  @Get("guide")
  readTour(@CurrentAccess() access: Access) {
    return progress(this.db, {
      surface: "member",
      cohort: access.cohortId,
      actor: access.memberId,
      role: "M",
    });
  }
  @Post("guide")
  writeTour(@CurrentAccess() access: Access, @Body() body: unknown) {
    return progress(
      this.db,
      {
        surface: "member",
        cohort: access.cohortId,
        actor: access.memberId,
        role: "M",
      },
      body ?? null,
    );
  }
  @Get("draft")
  async read(
    @CurrentAccess() { enrollmentId: id }: Access,
    @Res() res: Response,
  ) {
    res.json(draftOf(await registration(this.db, id)));
  }
  @Put("draft")
  @HttpCode(204)
  async save(
    @CurrentAccess() { enrollmentId: id }: Access,
    @Body() body: unknown,
  ) {
    const draft = parse(draftSchema, body);
    if (draft.avatarUrl) {
      const row = await registration(this.db, id);
      if (row.completedAt || row.status !== "approved")
        throw new ConflictException();
      draft.avatarUrl = await storeAvatar(
        row.memberId,
        draft.avatarUrl,
        row.draft,
        row.member.profile,
      );
    }
    const saved = await this.db.enrollment.updateMany({
      where: { id, completedAt: null, status: "approved" },
      data: { draft },
    });
    if (!saved.count) throw new ConflictException();
  }
  @Post("complete")
  @HttpCode(200)
  async complete(
    @CurrentAccess() { enrollmentId: id }: Access,
    @Body() body: unknown,
  ) {
    const draft = parse(draftSchema, body);
    const values = draftSchema
      .omit({ step: true, updatedAt: true, pausedAtStep: true })
      .strip()
      .parse(draft);
    const profile = parse(profileSchema, {
      ...values,
      birthDate: values.birthDate || null,
      avatarUrl: values.avatarUrl ?? "",
    });
    if (profile.avatarUrl) {
      const row = await registration(this.db, id);
      if (row.completedAt) return { ok: true, completedAt: row.completedAt };
      if (row.status !== "approved") throw new ConflictException();
      profile.avatarUrl = await storeAvatar(
        row.memberId,
        profile.avatarUrl,
        row.draft,
        row.member.profile,
      );
    }
    return this.db.$transaction(async (tx) => {
      const row = await tx.enrollment.findUniqueOrThrow({
        where: { id },
        include: { member: true },
      });
      if (row.completedAt) return { ok: true, completedAt: row.completedAt };
      if (row.status !== "approved") throw new ConflictException();
      const cohort = await tx.cohort.update({
        where: { id: row.cohortId },
        data: { lastStudentNumber: { increment: 1 } },
      });
      if (!cohort.number) throw new UnprocessableEntityException();
      const completedAt = new Date();
      await tx.enrollment.update({
        where: { id, completedAt: null },
        data: {
          completedAt,
          draft: Prisma.DbNull,
          studentNumber: cohort.lastStudentNumber,
        },
      });
      const merged = profileSchema.parse({
        // Only a first registration gets new sharing defaults. Existing profiles
        // (including those with missing legacy fields) retain their audiences.
        ...(row.member.profile
          ? (row.member.profile as object)
          : {
              bioAudience: "members_only",
              socialAudience: "members_only",
              locationAudience: "members_only",
            }),
        ...profile,
      });
      await tx.member.update({
        where: { id: row.memberId },
        data: { profile: merged, displayName: profile.displayName },
      });
      return { ok: true, completedAt };
    });
  }
}
