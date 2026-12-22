import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  NotFoundException,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import { z } from "zod";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import type { Tx } from "../admin/policy.js";
import type { CareMessage } from "../generated/prisma/client.js";
import { parse } from "../validation.js";
import { currentCare, rmRoom, sequence } from "./care-routing.js";

const input = z.strictObject({
  clientMessageId: z.uuid(),
  text: z
    .string()
    .trim()
    .min(1)
    .max(8000)
    .refine((text) => Array.from(text).length <= 4000),
  language: z.enum(["en", "th", "zh"]).default("en"),
  replyToId: z.uuid().optional(),
});
const pageSize = 20;
const includeMessage = {
  replyTo: {
    select: { id: true, authorName: true, text: true, enrollmentId: true },
  },
} as const;
type Row = CareMessage & {
  replyTo: Pick<
    CareMessage,
    "id" | "authorName" | "text" | "enrollmentId"
  > | null;
};
function message(row: Row) {
  const quote = row.replyTo;
  return {
    id: row.id,
    sender: row.author === "staff" ? "team" : row.author,
    senderName: row.authorName,
    text: row.text,
    createdAt: row.createdAt,
    ...(row.notice && { notice: row.notice, coverUntil: row.coverUntil }),
    ...(row.author === "member" && { clientMessageId: row.clientMessageId }),
    ...(quote &&
      quote.enrollmentId === row.enrollmentId && {
        replyTo: {
          id: quote.id,
          senderName: quote.authorName,
          text: quote.text,
        },
      }),
  };
}

async function viewer(tx: Tx, { enrollmentId, memberId, cohortId }: Access) {
  const row = await tx.enrollment.findFirst({
    where: {
      id: enrollmentId,
      memberId,
      cohortId,
      status: "approved",
      completedAt: { not: null },
    },
    select: {
      careReadThrough: true,
      carePinned: true,
      careMuted: true,
      team: true,
      rmGrantId: true,
      careCoverGrantId: true,
      careCoverUntil: true,
      member: { select: { displayName: true } },
    },
  });
  if (!row) throw new ForbiddenException();
  return row;
}
function unread(enrollmentId: string, seq: number) {
  return { enrollmentId, seq: { gt: seq }, author: { not: "member" } };
}
async function boundary(tx: Tx, enrollmentId: string, seq: number) {
  return (
    await tx.careMessage.findFirst({
      where: unread(enrollmentId, seq),
      orderBy: { seq: "asc" },
      select: { id: true },
    })
  )?.id;
}
async function thread(tx: Tx, access: Access) {
  const row = await viewer(tx, access);
  const { enrollmentId } = access;
  const latest = await tx.careMessage.findFirst({
    where: { enrollmentId },
    orderBy: { seq: "desc" },
    select: {
      id: true,
      text: true,
      createdAt: true,
      notice: true,
      authorName: true,
    },
  });
  const contact = await currentCare(tx, { ...row, cohortId: access.cohortId });
  const count = await tx.careMessage.count({
    where: unread(enrollmentId, row.careReadThrough),
  });
  return {
    id: rmRoom,
    kind: "concierge",
    title: "Member Concierge",
    description: "",
    pinned: row.carePinned,
    muted: row.careMuted,
    readOnly: false,
    unread: count,
    firstUnreadId: count
      ? await boundary(tx, enrollmentId, row.careReadThrough)
      : undefined,
    lastMessage: latest
      ? {
          id: latest.id,
          text: latest.text,
          createdAt: latest.createdAt,
          ...(latest.notice && {
            notice: latest.notice,
            senderName: latest.authorName,
          }),
        }
      : undefined,
    careContact: contact?.name ?? null,
  };
}
@Controller("chat/threads")
export class ChatController {
  constructor(private readonly db: Database) {}

  @Get()
  async rooms(@CurrentAccess() access: Access) {
    return this.db.$transaction(async (tx) => [await thread(tx, access)]);
  }

  @Get(rmRoom + "/messages")
  async history(
    @CurrentAccess() access: Access,
    @Query("cursor") cursor?: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const row = await viewer(tx, access);
      const { enrollmentId } = access;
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
        include: includeMessage,
      });
      return {
        items: rows.slice(0, pageSize).reverse().map(message),
        nextCursor: rows.length > pageSize ? rows[pageSize - 1]!.id : null,
        firstUnreadId: await boundary(tx, enrollmentId, row.careReadThrough),
      };
    });
  }

  @Post(rmRoom + "/messages")
  async send(@CurrentAccess() access: Access, @Body() body: unknown) {
    const { clientMessageId, text, language, replyToId } = parse(input, body);
    const { enrollmentId } = access;
    return this.db.$transaction(async (tx) => {
      const row = await viewer(tx, access);
      const prior = await tx.careMessage.findUnique({
        where: {
          enrollmentId_author_clientMessageId: {
            enrollmentId,
            author: "member",
            clientMessageId,
          },
        },
        include: includeMessage,
      });
      if (prior) {
        if (prior.text !== text || prior.replyToId !== (replyToId ?? null))
          throw new ConflictException();
        return message(prior);
      }
      if (
        replyToId &&
        !(await tx.careMessage.findFirst({
          where: { enrollmentId, id: replyToId, author: { not: "system" } },
          select: { id: true },
        }))
      )
        throw new NotFoundException();

      await tx.enrollment.update({
        where: { id: enrollmentId },
        data: { careLanguage: language },
      });
      const result = await tx.careMessage.create({
        data: {
          enrollmentId,
          clientMessageId,
          author: "member",
          authorName: row.member.displayName,
          text,
          replyToId,
          createdAt: new Date(),
        },
        include: includeMessage,
      });
      return message(result);
    });
  }

  @Put(rmRoom + "/read")
  @HttpCode(204)
  async read(
    @CurrentAccess() access: Access,
    @Query("through") through?: string,
  ) {
    const id = parse(z.uuid(), through);
    await this.db.$transaction(async (tx) => {
      await viewer(tx, access);
      const seq = await sequence(tx, access.enrollmentId, id);
      await tx.enrollment.updateMany({
        where: { id: access.enrollmentId, careReadThrough: { lt: seq } },
        data: { careReadThrough: seq },
      });
    });
  }

  private preferences(
    access: Access,
    data: { carePinned?: boolean; careMuted?: boolean },
  ) {
    return this.db.$transaction(async (tx) => {
      await viewer(tx, access);
      await tx.enrollment.update({ where: { id: access.enrollmentId }, data });
      return thread(tx, access);
    });
  }

  @Put(rmRoom + "/pin")
  pin(@CurrentAccess() access: Access, @Body() body: unknown) {
    return this.preferences(access, {
      carePinned: parse(z.strictObject({ pinned: z.boolean() }), body).pinned,
    });
  }
  @Put(rmRoom + "/mute")
  mute(@CurrentAccess() access: Access, @Body() body: unknown) {
    return this.preferences(access, {
      careMuted: parse(z.strictObject({ muted: z.boolean() }), body).muted,
    });
  }
}
