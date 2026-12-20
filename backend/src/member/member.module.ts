import type { Response } from "express";
import {
  Res,
  Controller,
  Get,
  Put,
  Post,
  HttpCode,
  Body,
  Param,
  ConflictException,
  Module,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { Prisma } from "../generated/prisma/client.js";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";
import {
  profileOf,
  draftOf,
  registration,
  draftSchema,
  profileSchema,
  cardNumber,
} from "./profile.js";
import { parse } from "../validation.js";

@Controller("onboarding")
class OnboardingController {
  constructor(private readonly db: Database) {}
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
        ...(row.member.profile as object),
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

@Controller("community")
class MemberController {
  constructor(private readonly db: Database) {}
  @Get("profile")
  async get(@CurrentAccess() { enrollmentId }: Access) {
    return profileOf(await registration(this.db, enrollmentId));
  }
  @Put("profile")
  async update(@CurrentAccess() access: Access, @Body() body: unknown) {
    const row = await registration(this.db, access.enrollmentId);
    if (!row.completedAt) throw new ConflictException();
    const patch = parse(profileSchema, body);
    const profile = profileSchema.parse({
      ...(row.member.profile as object),
      ...patch,
    });
    await this.db.member.update({
      where: { id: access.memberId },
      data: { profile, displayName: profile.displayName },
    });
    return this.get(access);
  }
  @Get("membership-card")
  async card(@CurrentAccess() { enrollmentId }: Access) {
    const row = await registration(this.db, enrollmentId);
    const studentId = cardNumber(row);
    if (!studentId) return { status: "not_eligible" };
    const p = profileOf(row);
    return {
      status: "active",
      studentId,
      cardNumber: "F-" + studentId,
      membershipNumber: "C2T-" + row.memberId,
      displayName: p.displayName,
      position: p.position,
      avatarUrl: p.avatarUrl,
      cohortLabel: p.cohortLabel,
      tierLabel: p.tierLabel,
      cardAudience: "hidden",
    };
  }
  private async directory(access: Access, id?: string) {
    const rows = await this.db.enrollment.findMany({
      where: {
        cohortId: access.cohortId,
        status: "approved",
        completedAt: { not: null },
        memberId: { not: access.memberId, equals: id },
      },
      include: { member: true, cohort: true },
      orderBy: { studentNumber: "asc" },
    });
    return rows.flatMap((row) => {
      const p = profileOf(row);
      if (p.visibility !== "members_only") return [];
      return [
        {
          id: row.memberId,
          displayName: p.displayName,
          avatarUrl: p.avatarUrl,
          position: p.position,
          organization: p.organization,
          cohortLabel: p.cohortLabel,
          relationship: "none",
          canMessage: false,
          ...(p.bioAudience === "members_only"
            ? { profileBio: p.profileBio }
            : {}),
          ...(p.locationAudience === "members_only"
            ? { location: p.location }
            : {}),
        },
      ];
    });
  }
  @Get("members")
  list(@CurrentAccess() access: Access) {
    return this.directory(access);
  }
  @Get("members/:id")
  async detail(@CurrentAccess() access: Access, @Param("id") id: string) {
    const [member] = await this.directory(access, id);
    if (!member) throw new NotFoundException();
    return { ...member, recent: [] };
  }
}
@Module({
  imports: [DatabaseModule],
  controllers: [OnboardingController, MemberController],
})
export class MemberModule {}
