import { changeConnection, relationship, transition } from "./connections.js";
import { z } from "zod";
import { publishedStandings } from "../admin/standings.js";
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
  ForbiddenException,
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
  @Get("group")
  async group(@CurrentAccess() access: Access, @Res() res: Response) {
    const result = await this.db.$transaction(async (tx) => {
      const { enrollmentId, cohortId } = access;
      const enrollment = await tx.enrollment.findFirst({
        where: {
          id: enrollmentId,
          cohortId,
          status: "approved",
          completedAt: { not: null },
          cohort: { groupsPublished: true },
        },
        include: { cohort: true },
      });
      if (!enrollment) return null;
      const snapshots = await tx.publishedGroup.findMany({
        where: { cohortId },
      });
      const group = snapshots.find((row) =>
        (JSON.parse(row.enrollmentIds) as string[]).includes(enrollmentId),
      );
      if (!group) return null;
      const members = await this.directory(
        access,
        undefined,
        undefined,
        tx,
        JSON.parse(group.enrollmentIds) as string[],
      );
      return {
        id: group.groupId,
        title: group.name,
        memberCount: (JSON.parse(group.enrollmentIds) as string[]).length,
        cohortLabel: enrollment.cohort.label,
        ...(await publishedStandings(tx, cohortId, group.groupId)),
        chatThreadId: "",
        description: "",
        members,
      };
    });
    res.json(result);
  }
  @Get("group/:groupId/messages")
  async messages(
    @CurrentAccess() access: Access,
    @Param("groupId") groupId: string,
    @Res() res: Response,
  ) {
    const result = await this.db.$transaction(async (tx) => {
      const eligible = await tx.enrollment.findFirst({
        where: {
          id: access.enrollmentId,
          cohortId: access.cohortId,
          status: "approved",
          completedAt: { not: null },
          cohort: { groupsPublished: true },
        },
      });
      const group = await tx.publishedGroup.findUnique({
        where: { cohortId_groupId: { cohortId: access.cohortId, groupId } },
      });
      if (
        !eligible ||
        !group ||
        !(JSON.parse(group.enrollmentIds) as string[]).includes(
          access.enrollmentId,
        )
      )
        throw new ForbiddenException();
      const membership = await tx.publishedGroupMembership.findUnique({
        where: {
          cohortId_groupId_enrollmentId: {
            cohortId: access.cohortId,
            groupId,
            enrollmentId: access.enrollmentId,
          },
        },
      });
      if (!membership) throw new ForbiddenException();
      const rows = await tx.publishedGroupMessage.findMany({
        where: {
          cohortId: access.cohortId,
          groupId,
          createdAt: { gte: membership.joinedAt },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      });
      const authors = await tx.enrollment.findMany({
        where: { id: { in: rows.map((r) => r.enrollmentId) } },
        include: { member: true, cohort: true },
      });
      const names = new Map(
        authors.map((r) => [r.id, profileOf(r).displayName]),
      );
      return rows.reverse().map((r) => ({
        id: r.id,
        text: r.text,
        createdAt: r.createdAt,
        senderName: names.get(r.enrollmentId) ?? "Member",
        mine: r.enrollmentId === access.enrollmentId,
      }));
    });
    res.json(result);
  }
  @Post("group/:groupId/messages")
  async sendMessage(
    @CurrentAccess() access: Access,
    @Param("groupId") groupId: string,
    @Body() body: unknown,
    @Res() res: Response,
  ) {
    const { text } = parse(
      z.strictObject({ text: z.string().trim().min(1).max(2000) }),
      body,
    );
    await this.db.$transaction(async (tx) => {
      const eligible = await tx.enrollment.findFirst({
        where: {
          id: access.enrollmentId,
          cohortId: access.cohortId,
          status: "approved",
          completedAt: { not: null },
          cohort: { groupsPublished: true },
        },
      });
      const group = await tx.publishedGroup.findUnique({
        where: { cohortId_groupId: { cohortId: access.cohortId, groupId } },
      });
      if (
        !eligible ||
        !group ||
        !(JSON.parse(group.enrollmentIds) as string[]).includes(
          access.enrollmentId,
        )
      )
        throw new ForbiddenException();
      await tx.publishedGroupMessage.create({
        data: {
          cohortId: access.cohortId,
          groupId,
          enrollmentId: access.enrollmentId,
          text,
        },
      });
    });
    res.status(201).json({ ok: true });
  }
  @Put("members/:id/relationship")
  @HttpCode(204)
  async connect(
    @CurrentAccess() access: Access,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { action } = parse(transition, body);
    await this.db.$transaction((tx) =>
      changeConnection(tx, access, id, action),
    );
  }
  private async directory(
    access: Access,
    id?: string,
    groupId?: string,
    tx: Prisma.TransactionClient = this.db,
    enrollmentIds?: string[],
  ) {
    const rows = await tx.enrollment.findMany({
      where: {
        cohortId: access.cohortId,
        ...(enrollmentIds ? { id: { in: enrollmentIds } } : {}),
        status: "approved",
        completedAt: { not: null },
        memberId: { not: access.memberId, equals: id },
        ...(groupId ? { placement: { groupId } } : {}),
      },
      include: { member: true, cohort: true },
      orderBy: { studentNumber: "asc" },
    });
    const me = access.enrollmentId;
    const links = await tx.memberConnection.findMany({
      where: { OR: [{ firstId: me }, { secondId: me }] },
    });
    const byId = new Map(
      links.map((link) => [
        me === link.firstId ? link.secondId : link.firstId,
        link,
      ]),
    );
    return rows.flatMap((row) => {
      const relation = relationship(me, byId.get(row.id));
      if (relation === "hidden") return [];
      const blocked = relation === "blocked";
      const p = profileOf(row);
      if (p.visibility !== "members_only") return [];
      const visible = (audience?: typeof p.bioAudience) =>
        !blocked &&
        (audience === "members_only" ||
          (audience === "friends" && relation === "friends"));
      return [
        {
          id: row.memberId,
          displayName: p.displayName,
          avatarUrl: blocked ? "" : p.avatarUrl,
          cohortLabel: blocked ? "" : p.cohortLabel,
          relationship: relation,
          canMessage: false,
          ...(id &&
            !blocked && {
              cover: p.cover,
              coverPosition: p.coverPosition,
              ...(visible(p.socialAudience ?? "friends") &&
                p.socialLinks?.length && { socialLinks: p.socialLinks }),
            }),
          ...(visible(p.bioAudience) && {
            profileBio: p.profileBio,
            position: p.position,
            organization: p.organization,
            career: p.career,
            industry: p.industry,
          }),
          ...(visible(p.locationAudience) && { location: p.location }),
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
