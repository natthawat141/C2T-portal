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
import { SessionScope, StaffId, StaffNeeds } from "../access/session.guard.js";
import { Database, DatabaseModule } from "../database/database.module.js";
import { Prisma } from "../generated/prisma/client.js";
import { parse, contactSchema } from "../validation.js";
import { ForbiddenException } from "@nestjs/common";
import { current, live, record, requireRight } from "./policy.js";
import { ClassroomController } from "./classroom.controller.js";
import { OperationsController } from "./operations.controller.js";
import { workspace } from "./workspace.js";
import { GrantsController } from "./grants.controller.js";
import { ReviewsController } from "./reviews.controller.js";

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
  @StaffNeeds("self")
  async list(@StaffId() staff: string) {
    const grants = await current(this.db, staff);
    return this.db.cohort.findMany({
      where: {
        id: { in: grants.flatMap((g) => (g.cohortId ? [g.cohortId] : [])) },
      },
      select: { id: true, label: true, number: true },
      orderBy: { number: "desc" },
    });
  }
  @Post()
  @StaffNeeds(["COH01"])
  create(@StaffId() staff: string, @Body() body: unknown) {
    const data = parse(cohortInput, body);
    return unique(
      this.db.$transaction(async (tx) => {
        const grants = await current(tx, staff);
        const director = grants.find((g) => g.role === "D");
        if (!director) throw new ForbiddenException();
        const actor = requireRight([director], "COH01", {
          cohortId: director.cohortId!,
        });
        const row = await tx.cohort.create({
          data,
          select: { id: true, label: true, number: true },
        });
        await tx.staffGrant.create({
          data: {
            administratorId: staff,
            role: "D",
            cohortId: row.id,
            endsAt: actor.endsAt,
            state: "active",
            reason: "ผู้สร้างรุ่นในหลักสูตรที่รับผิดชอบ",
          },
        });
        await record(
          tx,
          actor,
          "COH01",
          "cohort.created",
          row.id,
          undefined,
          row.id,
        );
        return row;
      }),
    );
  }
  @Get(":id")
  @StaffNeeds(["MEM02", "SCH01", "REP01", "BD02"])
  detail(@StaffId() staff: string, @Param("id") id: string) {
    return this.db.$transaction((tx) => workspace(tx, staff, id));
  }
  @Patch(":id/members/:enrollment/rm")
  @StaffNeeds(["COH06"])
  assign(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("enrollment") id: string,
    @Body() body: unknown,
  ) {
    const { grantId } = parse(
      z.strictObject({ grantId: z.string().min(1).nullable() }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const gs = await current(tx, staff);
      const e = await tx.enrollment.findFirst({ where: { cohortId, id } });
      if (!e) throw new ForbiddenException();
      const g = requireRight(gs, "COH06", { cohortId, team: e.team });
      if (
        grantId &&
        !(await tx.staffGrant.findFirst({
          where: { ...live(), id: grantId, cohortId, team: e.team, role: "R" },
        }))
      )
        throw new ForbiddenException();
      if (e.rmGrantId && e.rmGrantId !== grantId)
        await tx.supportRequest.updateMany({
          where: {
            enrollmentId: id,
            ownerGrantId: e.rmGrantId,
            status: "in_progress",
          },
          data: { ownerGrantId: g.id },
        });
      await tx.enrollment.update({
        where: { id },
        data: { rmGrantId: grantId },
      });
      await record(
        tx,
        g,
        "COH06",
        grantId ? "rm.assigned" : "rm.removed",
        id,
        grantId ?? undefined,
      );
      return { id };
    });
  }
  @Post(":id/members")
  @StaffNeeds(["MEM01"])
  enroll(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { name, contact, status } = parse(memberInput, body);
    return unique(
      this.db.$transaction(async (tx) => {
        const g = requireRight(await current(tx, staff), "MEM01", { cohortId });
        if (status === "approved") requireRight([g], "MEM05", { cohortId });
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
        await record(tx, g, "MEM01", "enrolled." + status, row.id);
        return row;
      }),
    );
  }
  @Patch(":id/members/:enrollment")
  @StaffNeeds(["MEM05"])
  setStatus(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("enrollment") id: string,
    @Body() body: unknown,
  ) {
    const { status } = parse(statusInput, body);
    return this.db.$transaction(async (tx) => {
      const g = requireRight(await current(tx, staff), "MEM05", { cohortId });
      if (status !== "approved") throw new ForbiddenException();
      const row = await tx.enrollment.findFirst({ where: { id, cohortId } });
      if (!row) throw new NotFoundException();
      if (row.status !== "pending") throw new ForbiddenException();
      await tx.enrollment.update({ where: { id }, data: { status } });
      await record(tx, g, "MEM05", "access.approved", id);
      return { id, status };
    });
  }
  @Post(":id/sessions")
  @StaffNeeds(["SCH02"])
  schedule(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const data = parse(sessionInput, body);
    return this.db.$transaction(async (tx) => {
      await requireCohort(tx, cohortId);
      const g = requireRight(await current(tx, staff), "SCH02", { cohortId });
      const row = await tx.programmeSession.create({
        data: { ...data, cohortId },
      });
      await record(tx, g, "SCH02", "session.created", row.id);
      return row;
    });
  }
  @Patch(":id/sessions/:session/draft")
  @StaffNeeds(["SCH02"])
  editDraft(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("session") id: string,
    @Body() body: unknown,
  ) {
    const { previous, changes } = parse(
      z.strictObject({ previous: sessionInput, changes: sessionInput }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "SCH02", {
        cohortId,
      });
      const changed = await tx.programmeSession.updateMany({
        where: { id, cohortId, publishedAt: null, ...previous },
        data: changes,
      });
      if (!changed.count) throw new ConflictException();
      await record(tx, grant, "SCH02", "session.edited", id);
      return { id };
    });
  }
  @Patch(":id/sessions/:session")
  @StaffNeeds(["SCH04"])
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
      const g = requireRight(await current(tx, staff), "SCH04", { cohortId });
      if (!published) throw new ForbiddenException();
      const changed = await tx.programmeSession.updateMany({
        where: { id, cohortId, publishedAt: null },
        data: { publishedAt: new Date() },
      });
      if (!changed.count) throw new NotFoundException();
      await record(tx, g, "SCH04", "session.published", id);
      return { id, published };
    });
  }
  @Patch(":id/requests/:request")
  @StaffNeeds(["SUP02", "SUP10", "SUP13"])
  handle(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("request") id: string,
    @Body() body: unknown,
  ) {
    const note = z.string().trim().min(3).max(300);
    const input = parse(
      z.discriminatedUnion("status", [
        z.strictObject({ status: z.literal("in_progress") }),
        z.strictObject({
          status: z.literal("resolved"),
          answer: z.string().trim().min(1).max(3000),
          reason: note,
        }),
        z.strictObject({
          status: z.literal("transfer"),
          target: z.enum(["self", "rm"]),
          reason: note,
        }),
      ]),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const gs = await current(tx, staff);
      if (
        !gs.some(
          (g) =>
            g.cohortId === cohortId && ["L", "H", "R", "C"].includes(g.role),
        )
      )
        throw new ForbiddenException();
      const item = await tx.supportRequest.findFirst({
        where: { id, enrollment: { cohortId } },
        select: {
          status: true,
          language: true,
          ownerGrantId: true,
          enrollment: { select: { team: true, rmGrantId: true } },
        },
      });
      if (!item) throw new NotFoundException();
      const { team, rmGrantId } = item.enrollment;
      const proof = {
        cohortId,
        team,
        queue: item.language,
        ownerGrantId: item.ownerGrantId,
        rmGrantId,
      };
      const code =
        input.status === "transfer"
          ? "SUP13"
          : input.status === "resolved"
            ? "SUP10"
            : "SUP02";
      const g = requireRight(gs, code, proof);
      if (
        item.status === "resolved" ||
        (input.status === "in_progress" && item.status !== "received")
      )
        throw new ConflictException();
      let ownerGrantId = g.id;
      if (input.status === "transfer" && input.target === "rm") {
        if (
          !rmGrantId ||
          !(await tx.staffGrant.findFirst({
            where: { ...live(), cohortId, team, role: "R", id: rmGrantId },
          }))
        )
          throw new ConflictException();
        ownerGrantId = rmGrantId;
      }
      if (input.status === "resolved") {
        requireRight([g], "SUP04", proof);
        if (
          item.status !== "in_progress" ||
          (g.role === "R" && rmGrantId !== g.id)
        )
          throw new ForbiddenException();
      }
      const status = input.status === "resolved" ? "resolved" : "in_progress";
      const updated = await tx.supportRequest.updateMany({
        where: { id, status: item.status, ownerGrantId: item.ownerGrantId },
        data: {
          status,
          ownerGrantId,
          answer: input.status === "resolved" ? input.answer : null,
        },
      });
      if (!updated.count) throw new ConflictException();
      await record(
        tx,
        g,
        code,
        "request." + input.status,
        id,
        "reason" in input ? input.reason : undefined,
      );
      return { id, status };
    });
  }
}
@Module({
  imports: [DatabaseModule],
  controllers: [
    AdminController,
    OperationsController,
    ClassroomController,
    GrantsController,
    ReviewsController,
  ],
})
export class AdminModule {}
