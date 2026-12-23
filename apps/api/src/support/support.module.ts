import {
  Body,
  Controller,
  Get,
  Module,
  Post,
  Param,
  NotFoundException,
  ConflictException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { ChatController } from "./chat.controller.js";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { CurrentAccess, type Access } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";
import { Prisma } from "../generated/prisma/client.js";
import { SupportCategory } from "../generated/prisma/enums.js";

const clientId = z.uuid();
const input = z.strictObject({
  clientRequestId: clientId.optional(),
  category: z.enum(SupportCategory),
  language: z.enum(["th", "zh", "en"]).default("th"),
  subject: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(3000),
});
const fields = {
  id: true,
  reference: true,
  clientRequestId: true,
  createdAt: true,
  category: true,
  language: true,
  resolvedAt: true,
  subject: true,
  description: true,
  status: true,
  answer: true,
  messages: {
    select: {
      id: true,
      author: true,
      clientMessageId: true,
      authorName: true,
      text: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  },
};

// Survey callbacks use an internal deduplication key in this column.
// Only return IDs that a member client can use to reconcile a submission.
function memberReceipt(
  ticket: Prisma.SupportRequestGetPayload<{ select: typeof fields }>,
) {
  return ticket.clientRequestId &&
    !clientId.safeParse(ticket.clientRequestId).success
    ? { ...ticket, clientRequestId: null }
    : ticket;
}

@Controller("support/requests")
class SupportController {
  constructor(private readonly db: Database) {}

  @Get()
  async list(@CurrentAccess() { enrollmentId }: Access) {
    const items = await this.db.supportRequest.findMany({
      where: { enrollmentId },
      select: fields,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return { items: items.map(memberReceipt), canManage: false };
  }

  @Post(":id/messages")
  async followUp(
    @CurrentAccess() { enrollmentId }: Access,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = z
      .strictObject({
        text: z.string().trim().min(1).max(3000),
        clientMessageId: z.uuid().optional(),
      })
      .safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException();
    const { text, clientMessageId } = parsed.data;
    const ticket = await this.db.$transaction(async (tx) => {
      const item = await tx.supportRequest.findFirst({
        where: { id, enrollmentId },
        select: { status: true, revision: true },
      });
      if (!item) throw new NotFoundException();
      // Replaying a successful follow-up returns the same ticket even after it closes.
      if (clientMessageId) {
        const old = await tx.supportMessage.findUnique({
          where: {
            requestId_clientMessageId: { requestId: id, clientMessageId },
          },
          select: { text: true, author: true },
        });
        if (old) {
          if (old.author !== "member" || old.text !== text)
            throw new ConflictException();
          return tx.supportRequest.findUniqueOrThrow({
            where: { id },
            select: fields,
          });
        }
      }
      if (item.status === "resolved") throw new ConflictException();
      const updated = await tx.supportRequest.updateMany({
        where: {
          id,
          enrollmentId,
          status: item.status,
          revision: item.revision,
        },
        data: { revision: { increment: 1 } },
      });
      if (!updated.count) throw new ConflictException();
      await tx.supportMessage.create({
        data: {
          requestId: id,
          author: "member",
          text,
          clientMessageId,
          createdAt: new Date(),
        },
      });
      return tx.supportRequest.findUniqueOrThrow({
        where: { id },
        select: fields,
      });
    });
    return memberReceipt(ticket);
  }

  @Post()
  async create(
    @CurrentAccess() { enrollmentId }: Access,
    @Body() body: unknown,
  ) {
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException();
    const { clientRequestId } = parsed.data;
    try {
      return await this.db.supportRequest.create({
        data: {
          ...parsed.data,
          enrollmentId,
          reference:
            "C2T-" +
            randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase(),
        },
        select: fields,
      });
    } catch (error) {
      if (
        !clientRequestId ||
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        error.code !== "P2002"
      )
        throw error;
      const original = await this.db.supportRequest.findUnique({
        where: {
          enrollmentId_clientRequestId: { enrollmentId, clientRequestId },
        },
        select: fields,
      });
      const incoming = parsed.data;
      if (
        !original ||
        original.category !== incoming.category ||
        original.language !== incoming.language ||
        original.subject !== incoming.subject ||
        original.description !== incoming.description
      )
        throw new ConflictException();
      return original;
    }
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [SupportController, ChatController],
})
export class SupportModule {}
