import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import type { CareRoom, CarePost, CarePage } from "@c2t/types";
import {
  SessionScope,
  StaffId,
  StaffNeeds,
} from "../../access/session.guard.js";
import { Database } from "../../database/database.module.js";
import type { StaffGrant, CareMessage } from "../../generated/prisma/client.js";
import { cardNumber } from "../../member/profile.js";
import {
  agentsInCohort,
  routing,
  notifyCare,
  sequence,
} from "../../support/care-routing.js";
import { parse } from "../../validation.js";
import { allows, current, record, requireRight, type Tx } from "../policy.js";

const pageSize = 30;
const reply = z.strictObject({
  followUp: z
    .strictObject({
      subject: z.string().trim().min(1).max(240),
      dueAt: z.iso.datetime(),
    })
    .optional(),
  text: z.string().trim().min(1).max(3000),
  clientMessageId: z.uuid(),
  expectedLatest: z.union([z.literal(""), z.uuid()]),
});
const cover = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.literal("take"),
    minutes: z.number().int().min(1).max(480),
    expectedOwner: z.string().max(128),
    reason: z.string().trim().min(3).max(300),
  }),
  z.strictObject({
    action: z.literal("return"),
    expectedOwner: z.string().max(128),
    reason: z.string().trim().min(3).max(300),
  }),
]);

function whereRoom(grants: StaffGrant[], cohortId: string, id?: string) {
  const allowed = grants.filter(
    (g) => g.cohortId === cohortId && ["R", "H", "L"].includes(g.role),
  );
  if (!allowed.length) throw new ForbiddenException();
  return {
    id,
    cohortId,
    status: "approved" as const,
    completedAt: { not: null },
    OR: allowed.map((g) => {
      if (g.role === "L") return { cohortId };
      if (g.role === "H") return { team: g.team! };
      return { team: g.team!, rmGrantId: g.id };
    }),
  };
}

const assignment = {
  id: true,
  team: true,
  cohortId: true,
  rmGrantId: true,
  careCoverGrantId: true,
  careCoverUntil: true,
} as const;

async function room(tx: Tx, staff: string, cohortId: string, id: string) {
  const grants = await current(tx, staff);
  const row = await tx.enrollment.findFirst({
    where: whereRoom(grants, cohortId, id),
    select: assignment,
  });
  if (!row) throw new ForbiddenException();
  const route = routing(
    row,
    await agentsInCohort(
      tx,
      cohortId,
      [row.rmGrantId, row.careCoverGrantId].filter((id): id is string => !!id),
    ),
  );
  const proof = {
    cohortId,
    team: row.team,
    ownerGrantId: route.owner?.id,
    rmGrantId: row.rmGrantId,
  };
  return { row, route, grants, proof };
}

async function ownRoom(
  tx: Tx,
  staff: string,
  cohortId: string,
  id: string,
  permission: "SUP03" | "SUP04",
) {
  const { route, grants, proof } = await room(tx, staff, cohortId, id);
  if (!route.owner) throw new ForbiddenException();
  const actor = requireRight(
    grants.filter((g) => g.id === route.owner?.id),
    permission,
    proof,
  );
  return { actor, owner: route.owner };
}

const quote = {
  commitment: {
    select: { subject: true, dueAt: true, completedAt: true, outcome: true },
  },
  replyTo: { select: { enrollmentId: true, authorName: true, text: true } },
} as const;
function staffPost(
  row: CareMessage & {
    commitment?: CarePost<Date>["commitment"] | null;
    replyTo?: { enrollmentId: string; authorName: string; text: string } | null;
  },
  viewer: string,
): CarePost<Date> {
  const ref = row.replyTo;
  return {
    id: row.id,
    commitment: row.commitment ?? undefined,
    author:
      row.author === "member"
        ? "member"
        : row.author === "system"
          ? "system"
          : "staff",
    authorName: row.authorName,
    text: row.text,
    createdAt: row.createdAt,
    notice: row.notice,
    coverUntil: row.coverUntil,
    ...(row.authorGrantId === viewer &&
      row.author === "staff" && { clientMessageId: row.clientMessageId }),
    ...(ref?.enrollmentId === row.enrollmentId && {
      replyTo: { authorName: ref.authorName, text: ref.text },
    }),
  };
}

@SessionScope("admin")
@Controller("admin/cohorts/:cohortId/care/rooms")
export class AdminCareController {
  constructor(private readonly db: Database) {}

  @Get()
  @StaffNeeds(["SUP03", "SUP13"])
  async list(@StaffId() staff: string, @Param("cohortId") cohortId: string) {
    return this.db.$transaction(async (tx) => {
      const grants = await current(tx, staff);
      const rows = await tx.enrollment.findMany({
        where: whereRoom(grants, cohortId),
        select: {
          ...assignment,
          member: { select: { displayName: true } },
          cohort: { select: { number: true } },
          studentNumber: true,
          careLanguage: true,
          careMessages: {
            where: { author: { not: "system" } },
            orderBy: { seq: "desc" },
            take: 1,
            select: { text: true, author: true, createdAt: true },
          },
          _count: {
            select: {
              careMessages: { where: { author: "member", staffReadAt: null } },
            },
          },
        },
        orderBy: { studentNumber: "asc" },
      });
      const agents = await agentsInCohort(tx, cohortId);
      const tasks = new Map<string, NonNullable<CareRoom<Date>["followUps"]>>();
      const open = await tx.careCommitment.findMany({
        where: {
          completedAt: null,
          message: { enrollment: whereRoom(grants, cohortId) },
        },
        select: {
          message: { select: { enrollmentId: true } },
          messageId: true,
          subject: true,
          dueAt: true,
        },
        orderBy: { dueAt: "asc" },
      });
      for (const { message, ...task } of open) {
        const list = tasks.get(message.enrollmentId) ?? [];
        list.push(task);
        tasks.set(message.enrollmentId, list);
      }
      return rows.map((row): CareRoom<Date> => {
        const { owner, primary, temporary } = routing(row, agents);
        const proof = {
          cohortId,
          team: row.team,
          ownerGrantId: owner?.id,
          rmGrantId: row.rmGrantId,
        };
        const mine = grants.some(
          (g) => g.id === owner?.id && allows(g, "SUP03", proof),
        );
        const canManage = grants.some((g) => allows(g, "SUP13", proof));
        const deadlines = tasks.get(row.id) ?? [];
        const last = row.careMessages[0];
        return {
          id: row.id,
          name: row.member.displayName,
          studentId: cardNumber(row),
          language: row.careLanguage,
          primary: primary?.name ?? null,
          owner: owner?.name ?? null,
          expectedOwner: owner?.id ?? "",
          coverUntil: temporary ? row.careCoverUntil : null,
          canManage,
          // Supervisors can coordinate deadlines without opening a private conversation.
          ...((mine || canManage) && {
            followUpDueDates: deadlines.map((t) => t.dueAt),
          }),
          mine,
          waiting: last?.author === "member",
          updatedAt: last?.createdAt ?? null,
          ...(mine && {
            followUps: deadlines,
            unread: row._count.careMessages,
            preview: last?.text.slice(0, 160),
          }),
        };
      });
    });
  }

  @Get(":id/messages")
  @StaffNeeds(["SUP03"])
  async history(
    @StaffId() staff: string,
    @Param("cohortId") cohortId: string,
    @Param("id") enrollmentId: string,
    @Query("cursor") cursor?: string,
  ) {
    return this.db.$transaction(async (tx): Promise<CarePage<Date>> => {
      const { actor } = await ownRoom(
        tx,
        staff,
        cohortId,
        enrollmentId,
        "SUP03",
      );
      const before =
        cursor === undefined
          ? undefined
          : await sequence(tx, enrollmentId, parse(z.uuid(), cursor));
      const rows = await tx.careMessage.findMany({
        where: {
          enrollmentId,
          ...(before !== undefined && { seq: { lt: before } }),
        },
        orderBy: { seq: "desc" },
        take: pageSize + 1,
        include: quote,
      });
      const first = await tx.careMessage.findFirst({
        where: { enrollmentId, author: "member", staffReadAt: null },
        orderBy: { seq: "asc" },
        select: { id: true },
      });
      return {
        items: rows
          .slice(0, pageSize)
          .reverse()
          .map((r) => staffPost(r, actor.id)),
        nextCursor: rows.length > pageSize ? rows[pageSize - 1]!.id : null,
        firstUnreadId: first?.id,
      };
    });
  }

  @Put(":id/read")
  @HttpCode(204)
  @StaffNeeds(["SUP03"])
  async read(
    @StaffId() staff: string,
    @Param("cohortId") cohortId: string,
    @Param("id") enrollmentId: string,
    @Body() body: unknown,
  ) {
    const { through } = parse(z.strictObject({ through: z.uuid() }), body);
    await this.db.$transaction(async (tx) => {
      await ownRoom(tx, staff, cohortId, enrollmentId, "SUP03");
      const end = await sequence(tx, enrollmentId, through);
      await tx.careMessage.updateMany({
        where: {
          enrollmentId,
          author: "member",
          staffReadAt: null,
          seq: { lte: end },
        },
        data: { staffReadAt: new Date() },
      });
    });
  }

  @Post(":id/messages")
  @StaffNeeds(["SUP04"])
  async send(
    @StaffId() staff: string,
    @Param("cohortId") cohortId: string,
    @Param("id") enrollmentId: string,
    @Body() body: unknown,
  ) {
    const { text, clientMessageId, expectedLatest, followUp } = parse(
      reply,
      body,
    );
    return this.db.$transaction(async (tx) => {
      const { owner, actor } = await ownRoom(
        tx,
        staff,
        cohortId,
        enrollmentId,
        "SUP04",
      );
      const old = await tx.careMessage.findUnique({
        include: quote,
        where: {
          enrollmentId_author_clientMessageId: {
            enrollmentId,
            author: "staff",
            clientMessageId,
          },
        },
      });
      if (old) {
        if (
          old.authorGrantId !== actor.id ||
          old.text !== text ||
          old.commitment?.subject !== followUp?.subject ||
          old.commitment?.dueAt.getTime() !==
            (followUp ? Date.parse(followUp.dueAt) : undefined)
        )
          throw new ConflictException();
        return staffPost(old, actor.id);
      }
      const last = await tx.careMessage.findFirst({
        where: { enrollmentId },
        orderBy: { seq: "desc" },
        select: { id: true },
      });
      if ((last?.id ?? "") !== expectedLatest) throw new ConflictException();
      if (followUp && Date.parse(followUp.dueAt) <= Date.now())
        throw new ConflictException();
      const sent = await tx.careMessage.create({
        include: quote,
        data: {
          commitment: followUp
            ? {
                create: {
                  subject: followUp.subject,
                  dueAt: new Date(followUp.dueAt),
                  promisedBy: actor.id,
                },
              }
            : undefined,
          enrollmentId,
          author: "staff",
          authorName: owner.name,
          authorGrantId: actor.id,
          text,
          clientMessageId,
          createdAt: new Date(),
        },
      });
      await record(tx, actor, "SUP04", "care.replied", sent.id);
      return staffPost(sent, actor.id);
    });
  }

  @Patch(":id/follow-up")
  @StaffNeeds(["SUP04"])
  async complete(
    @StaffId() staff: string,
    @Param("cohortId") cohortId: string,
    @Param("id") enrollmentId: string,
    @Body() body: unknown,
  ) {
    const { messageId, outcome } = parse(
      z.strictObject({
        messageId: z.uuid(),
        outcome: z.string().trim().min(1).max(500),
      }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const { actor } = await ownRoom(
        tx,
        staff,
        cohortId,
        enrollmentId,
        "SUP04",
      );
      const result = await tx.careCommitment.updateMany({
        where: { messageId, completedAt: null, message: { enrollmentId } },
        data: { completedAt: new Date(), completedBy: actor.id, outcome },
      });
      if (result.count !== 1) throw new ConflictException();
      await record(tx, actor, "SUP04", "care.followUpCompleted", messageId);
      return { messageId };
    });
  }

  @Patch(":id/owner")
  @StaffNeeds(["SUP13"])
  async change(
    @StaffId() staff: string,
    @Param("cohortId") cohortId: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const input = parse(cover, body);
    return this.db.$transaction(async (tx) => {
      const { route, grants, proof, row } = await room(tx, staff, cohortId, id);
      const actor = requireRight(grants, "SUP13", proof);
      if ((route.owner?.id ?? "") !== input.expectedOwner)
        throw new ConflictException();
      if (
        (input.action === "take" && actor.id === route.owner?.id) ||
        (input.action === "return" && !route.temporary)
      )
        throw new ConflictException();
      const until =
        input.action === "take"
          ? new Date(
              Math.min(
                Date.now() + input.minutes * 60000,
                actor.endsAt?.getTime() ?? Infinity,
              ),
            )
          : null;
      const owner = until
        ? (await agentsInCohort(tx, cohortId, [actor.id])).get(actor.id)
        : route.primary;
      if (until && !owner) throw new ForbiddenException();
      const result = await tx.enrollment.updateMany({
        where: {
          id,
          cohortId,
          rmGrantId: row.rmGrantId,
          careCoverGrantId: row.careCoverGrantId,
          careCoverUntil: row.careCoverUntil,
        },
        data: {
          careCoverGrantId: until ? actor.id : null,
          careCoverUntil: until,
        },
      });
      if (result.count !== 1) throw new ConflictException();
      await notifyCare(tx, id, owner ?? null, until ?? undefined);
      await record(
        tx,
        actor,
        "SUP13",
        until ? "care.taken" : "care.returned",
        id,
        input.reason,
      );
      return { id, until };
    });
  }
}
