import {
  Body,
  Controller,
  Get,
  Post,
  Patch,
  Module,
  Param,
  ConflictException,
  NotFoundException,
} from "@nestjs/common";
import { z } from "zod";
import { SessionScope, StaffId } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";
import { Prisma } from "../generated/prisma/client.js";
import { parse, contactSchema } from "../validation.js";
import { cardNumber } from "../member/profile.js";

const title = z.string().trim().min(1).max(150);
const cohortInput = z.strictObject({
  label: title,
  number: z.number().int().min(1).max(999),
});
const memberInput = z.strictObject({
  contact: contactSchema,
  name: title.max(100),
  status: z.enum(["pending", "approved"]).default("pending"),
});
const statusInput = z.strictObject({
  status: z.enum(["pending", "approved", "suspended"]),
});
const date = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value));
const sessionInput = z
  .strictObject({
    title,
    venue: title,
    description: z.string().trim().max(2000).default(""),
    startsAt: date,
    endsAt: date,
  })
  .refine((s) => s.endsAt > s.startsAt);
type Tx = Prisma.TransactionClient;
async function unique<T>(operation: Promise<T>) {
  try {
    return await operation;
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    )
      throw new ConflictException();
    throw error;
  }
}
async function audit(
  tx: Tx,
  administratorId: string,
  cohortId: string,
  action: string,
  entityId: string,
) {
  await tx.staffAction.create({
    data: { administratorId, cohortId, action, entityId },
  });
}
async function requireCohort(tx: Tx, id: string) {
  const cohort = await tx.cohort.findUnique({
    where: { id },
    select: { id: true, number: true, label: true },
  });
  if (!cohort) throw new NotFoundException();
  return cohort;
}

@SessionScope("admin")
@Controller("admin/cohorts")
class AdminController {
  constructor(private readonly db: Database) {}
  @Get()
  list() {
    return this.db.cohort.findMany({
      select: { id: true, label: true, number: true },
      orderBy: { number: "desc" },
    });
  }
  @Post()
  create(@StaffId() staff: string, @Body() body: unknown) {
    const data = parse(cohortInput, body);
    return unique(
      this.db.$transaction(async (tx) => {
        const row = await tx.cohort.create({
          data,
          select: { id: true, label: true, number: true },
        });
        await audit(tx, staff, row.id, "cohort.created", row.id);
        return row;
      }),
    );
  }
  @Get(":id")
  async detail(@Param("id") id: string) {
    const cohort = await requireCohort(this.db, id);
    const [members, sessions, requests, history] = await this.db.$transaction([
      this.db.enrollment.findMany({
        where: { cohortId: id },
        select: {
          id: true,
          status: true,
          studentNumber: true,
          member: {
            select: { registeredName: true, displayName: true, contact: true },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.db.programmeSession.findMany({
        where: { cohortId: id },
        orderBy: { startsAt: "asc" },
      }),
      this.db.supportRequest.findMany({
        where: { enrollment: { cohortId: id } },
        include: {
          enrollment: { select: { member: { select: { displayName: true } } } },
        },
        orderBy: { createdAt: "desc" },
      }),
      this.db.staffAction.findMany({
        where: { cohortId: id },
        orderBy: { occurredAt: "desc" },
        take: 30,
      }),
    ]);
    return {
      ...cohort,
      members: members.map(({ id, status, studentNumber, member }) => ({
        id,
        status,
        studentId: cardNumber({ cohort, studentNumber }),
        name: member.registeredName ?? member.displayName,
        contact: member.contact,
      })),
      sessions,
      requests: requests.map(({ enrollment, ...r }) => ({
        ...r,
        name: enrollment.member.displayName,
      })),
      history,
    };
  }
  @Post(":id/members")
  enroll(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { name, contact, status } = parse(memberInput, body);
    return unique(
      this.db.$transaction(async (tx) => {
        await requireCohort(tx, cohortId);
        const member = await tx.member.upsert({
          where: { contact },
          create: { registeredName: name, displayName: name, contact },
          update: {},
        });
        if (member.registeredName !== name) throw new ConflictException();
        const row = await tx.enrollment.create({
          data: {
            memberId: member.id,
            cohortId,
            status,
            createdAt: new Date(),
          },
          select: { id: true, status: true },
        });
        await audit(tx, staff, cohortId, "enrolled." + status, row.id);
        return row;
      }),
    );
  }
  @Patch(":id/members/:enrollment")
  setStatus(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("enrollment") id: string,
    @Body() body: unknown,
  ) {
    const { status } = parse(statusInput, body);
    return this.db.$transaction(async (tx) => {
      const count = await tx.enrollment.updateMany({
        where: { id, cohortId },
        data: { status },
      });
      if (!count.count) throw new NotFoundException();
      if (status !== "approved")
        await tx.loginSession.deleteMany({ where: { enrollmentId: id } });
      await audit(tx, staff, cohortId, "access." + status, id);
      return { id, status };
    });
  }
  @Post(":id/sessions")
  schedule(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const data = parse(sessionInput, body);
    return this.db.$transaction(async (tx) => {
      await requireCohort(tx, cohortId);
      const row = await tx.programmeSession.create({
        data: { ...data, cohortId },
      });
      await audit(tx, staff, cohortId, "session.created", row.id);
      return row;
    });
  }
  @Patch(":id/sessions/:session")
  publish(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("session") id: string,
    @Body() body: unknown,
  ) {
    const { published } = parse(
      z.strictObject({ published: z.boolean() }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const changed = await tx.programmeSession.updateMany({
        where: { id, cohortId },
        data: { publishedAt: published ? new Date() : null },
      });
      if (!changed.count) throw new NotFoundException();
      await audit(
        tx,
        staff,
        cohortId,
        published ? "session.published" : "session.hidden",
        id,
      );
      return { id, published };
    });
  }
  @Patch(":id/requests/:request")
  handle(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("request") id: string,
    @Body() body: unknown,
  ) {
    const { status } = parse(
      z.strictObject({ status: z.enum(["in_progress", "resolved"]) }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const existing = await tx.supportRequest.findFirst({
        where: { id, enrollment: { cohortId } },
        select: { status: true },
      });
      if (!existing) throw new NotFoundException();
      if (
        existing.status !==
        (status === "in_progress" ? "received" : "in_progress")
      )
        throw new ConflictException();
      await tx.supportRequest.update({ where: { id }, data: { status } });
      await audit(tx, staff, cohortId, "request." + status, id);
      return { id, status };
    });
  }
}
@Module({ imports: [DatabaseModule], controllers: [AdminController] })
export class AdminModule {}
