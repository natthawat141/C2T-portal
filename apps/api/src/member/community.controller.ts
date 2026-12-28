import {
  changeConnection,
  pair,
  relationship,
  transition,
} from "./connections.js";
import { z } from "zod";
import { avatarOf, avatarUrl, storeAvatar } from "./avatar.js";
import { getObject, isObjectKey } from "../storage/objects.js";
import { publishedStandings } from "../admin/scores/standings.js";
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
  NotFoundException,
  ForbiddenException,
} from "@nestjs/common";
import type { Prisma } from "../generated/prisma/client.js";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import {
  profileOf,
  registration,
  profileSchema,
  cardNumber,
} from "./profile.js";
import { readAttendance } from "./attendance-history.js";
import { parse } from "../validation.js";

@Controller("community")
export class MemberController {
  constructor(private readonly db: Database) {}
  @Get("attendance")
  attendance(@CurrentAccess() access: Access) {
    return this.db.$transaction((tx) => readAttendance(tx, access));
  }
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
    if (profile.avatarUrl)
      profile.avatarUrl = await storeAvatar(
        row.memberId,
        profile.avatarUrl,
        row.member.profile,
      );
    await this.db.member.update({
      where: { id: access.memberId },
      data: { profile, displayName: profile.displayName },
    });
    return this.get(access);
  }
  @Get("avatar/:memberId/:digest")
  async avatar(
    @CurrentAccess() access: Access,
    @Param("memberId") memberId: string,
    @Param("digest") digest: string,
    @Res() res: Response,
  ) {
    const key = "object:v1:" + digest;
    if (!isObjectKey(key)) throw new NotFoundException();
    const url = avatarUrl(memberId, digest);
    if (access.memberId === memberId) {
      const row = await registration(this.db, access.enrollmentId);
      if (
        avatarOf(row.member.profile) !== url &&
        (row.completedAt || avatarOf(row.draft) !== url)
      )
        throw new NotFoundException();
    } else {
      const [member] = await this.directory(access, memberId);
      if (member?.avatarUrl !== url) throw new NotFoundException();
    }
    const bytes = await getObject(key);
    res
      .set("X-Content-Type-Options", "nosniff")
      .set("Cross-Origin-Resource-Policy", "same-origin")
      .type("image/jpeg")
      .send(bytes);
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
    const first = rows[0];
    if (!first) return [];
    const me = access.enrollmentId;
    const links = await tx.memberConnection.findMany({
      where: id
        ? pair(me, first.id)
        : { OR: [{ firstId: me }, { secondId: me }] },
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
