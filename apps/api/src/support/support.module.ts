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
import { SupportCategory } from "../generated/prisma/enums.js";

const input = z.strictObject({
  category: z.enum(SupportCategory),
  language: z.enum(["th", "zh", "en"]).default("th"),
  subject: z.string().trim().min(1).max(120),
  description: z.string().trim().min(1).max(3000),
});
const fields = {
  id: true,
  reference: true,
  createdAt: true,
  category: true,
  subject: true,
  description: true,
  status: true,
  answer: true,
  messages: {
    select: {
      id: true,
      author: true,
      authorName: true,
      text: true,
      createdAt: true,
    },
    orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }],
  },
};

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
    return { items, canManage: false };
  }

  @Post(":id/messages")
  async followUp(
    @CurrentAccess() { enrollmentId }: Access,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const parsed = z
      .strictObject({ text: z.string().trim().min(1).max(3000) })
      .safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException();
    return this.db.$transaction(async (tx) => {
      const item = await tx.supportRequest.findFirst({
        where: { id, enrollmentId },
        select: { status: true },
      });
      if (!item) throw new NotFoundException();
      if (item.status === "resolved") throw new ConflictException();
      const updated = await tx.supportRequest.updateMany({
        where: { id, enrollmentId, status: item.status },
        data: { status: item.status },
      });
      if (!updated.count) throw new ConflictException();
      await tx.supportMessage.create({
        data: {
          requestId: id,
          author: "member",
          text: parsed.data.text,
          createdAt: new Date(),
        },
      });
      return tx.supportRequest.findUniqueOrThrow({
        where: { id },
        select: fields,
      });
    });
  }

  @Post()
  create(@CurrentAccess() { enrollmentId }: Access, @Body() body: unknown) {
    const parsed = input.safeParse(body);
    if (!parsed.success) throw new UnprocessableEntityException();
    return this.db.supportRequest.create({
      data: {
        ...parsed.data,
        enrollmentId,
        reference:
          "C2T-" + randomUUID().replaceAll("-", "").slice(0, 14).toUpperCase(),
      },
      select: fields,
    });
  }
}

@Module({
  imports: [DatabaseModule],
  controllers: [SupportController, ChatController],
})
export class SupportModule {}
