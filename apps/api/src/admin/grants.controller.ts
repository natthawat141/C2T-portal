import { releaseCare } from "../support/care-routing.js";
import {
  Body,
  Controller,
  Get,
  Post,
  Param,
  ForbiddenException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { z } from "zod";
import { SessionScope, StaffId, StaffNeeds } from "../access/session.guard.js";
import { Database } from "../database/database.module.js";
import {
  StaffRole,
  type StaffGrant,
  Prisma,
} from "../generated/prisma/client.js";
import { contactSchema, parse } from "../validation.js";
import { roleCards } from "./catalog.js";
import {
  current,
  inRole,
  live,
  record,
  requireRight,
  validGrant,
  type Tx,
} from "./policy.js";

const note = z.string().trim().min(3).max(300);
const id = z.string().trim().min(1).max(120);
const date = z.iso.datetime({ offset: true }).transform((s) => new Date(s));
const request = z
  .strictObject({
    contact: contactSchema,
    role: z.enum(StaffRole),
    cohortId: id,
    reason: note,
    startsAt: date.optional(),
    endsAt: date,
    team: id.optional(),
    queue: z.enum(["th", "zh", "en"]).optional(),
    taskId: id.optional(),
  })
  .refine(
    (v) =>
      v.endsAt.getTime() > Math.max(Date.now(), v.startsAt?.getTime() ?? 0),
  )
  .refine(
    (v) =>
      !!v.queue === (v.role === "C") &&
      !!v.taskId === (v.role === "E") &&
      (!v.team || ["R", "H", "C"].includes(v.role)),
  );
function managers(gs: StaffGrant[]) {
  return gs.filter((g) => ["H", "L", "P", "D"].includes(g.role));
}
async function elevated(tx: Tx, g: StaffGrant) {
  if (g.role === "S" || g.role === "D") return true;
  return !!(await tx.staffGrant.findFirst({
    where: {
      administratorId: g.administratorId,
      state: "active",
      cohortId: { not: g.cohortId },
      OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
    },
    select: { id: true },
  }));
}
async function protectLast(tx: Tx, target: string) {
  const other = await tx.staffGrant.findFirst({
    where: {
      ...live(),
      role: "S",
      cohortId: null,
      endsAt: null,
      administratorId: { not: target },
    },
  });
  if (
    !other &&
    (await tx.staffGrant.findFirst({
      where: { ...live(), role: "S", administratorId: target },
    }))
  )
    throw new ConflictException();
}
async function release(tx: Tx, grantIds: string[]) {
  await releaseCare(tx, grantIds);
  await tx.supportRequest.updateMany({
    where: { ownerGrantId: { in: grantIds }, status: "in_progress" },
    data: { ownerGrantId: null, status: "received" },
  });
  await tx.enrollment.updateMany({
    where: { rmGrantId: { in: grantIds } },
    data: { rmGrantId: null },
  });
}
@SessionScope("admin")
@Controller("admin/access")
export class GrantsController {
  constructor(private readonly db: Database) {}
  @Get()
  @StaffNeeds(["ACC08", "ACC02"])
  async dashboard(@StaffId() staff: string) {
    return this.db.$transaction(async (tx) => {
      const gs = await current(tx, staff);
      const system = inRole(gs, "S");
      const admins = managers(gs);
      if (!system && !admins.length) throw new ForbiddenException();
      const ids = admins.flatMap((g) => (g.cohortId ? [g.cohortId] : []));
      const accounts = system
        ? await tx.administrator.findMany({
            select: { contact: true, id: true, enabled: true },
            orderBy: { contact: "asc" },
          })
        : [];
      const rows = await tx.staffGrant.findMany({
        where: system
          ? {}
          : {
              OR: [
                {
                  requestedBy: staff,
                  OR: [
                    { cohortId: { in: ids }, role: { not: "S" } },
                    ...(admins.some((g) => g.role !== "H")
                      ? [{ role: "S" as const }]
                      : []),
                  ],
                },
                {
                  cohortId: {
                    in: gs
                      .filter((g) => g.role === "D")
                      .map((g) => g.cohortId!),
                  },
                  role: { not: "S" },
                },
              ],
            },
        include: {
          administrator: { select: { contact: true, enabled: true } },
          cohort: { select: { label: true } },
        },
        orderBy: { createdAt: "desc" },
      });
      const now = new Date();
      const activeScopes = await tx.staffGrant.findMany({
        where: {
          state: "active",
          cohortId: { not: null },
          administratorId: { in: rows.map((row) => row.administratorId) },
          OR: [{ endsAt: null }, { endsAt: { gt: now } }],
        },
        select: { cohortId: true, administratorId: true },
      });
      const grants = rows
        .map((g) => {
          const high =
            g.role === "S" ||
            g.role === "D" ||
            activeScopes.some(
              (a) =>
                a.administratorId === g.administratorId &&
                a.cohortId !== g.cohortId,
            );
          const eligible =
            staff !== g.administratorId &&
            staff !== g.requestedBy &&
            g.administrator.enabled &&
            (!g.endsAt || g.endsAt > now);
          const canReview =
            eligible &&
            g.state === "requested" &&
            (high
              ? system
              : gs.some((a) => a.role === "D" && a.cohortId === g.cohortId));
          return {
            ...g,
            evidence: system ? g.evidence : undefined,
            high,
            canReview,
            canApply:
              system &&
              eligible &&
              g.state === "approved" &&
              g.reviewedBy !== staff,
            canRevoke:
              system &&
              g.administratorId !== staff &&
              g.state === "active" &&
              (!g.endsAt || g.endsAt > now),
          };
        })
        .filter((g) => system || g.requestedBy === staff || !g.high);
      const timelineEvents = await tx.staffAction.findMany({
        where: {
          entityId: { in: grants.map((g) => g.id) },
          action: {
            in: [
              "grant.requested",
              "grant.approved",
              "grant.rejected",
              "grant.activated",
              "grant.revoked",
            ],
          },
        },
        orderBy: { occurredAt: "asc" },
        select: { entityId: true, action: true, occurredAt: true },
      });
      const audit = system
        ? await tx.staffAction.findMany({
            where: {
              OR: [
                { permission: { startsWith: "ACC" } },
                { action: { in: ["staff.login", "staff.denied"] } },
              ],
            },
            orderBy: { occurredAt: "desc" },
            take: 60,
          })
        : [];
      return {
        accounts,
        grants,
        timelineEvents,
        roles: roleCards,
        audit,
        requestCohorts: [...new Set(ids)],
      };
    });
  }
  @Post("accounts")
  @StaffNeeds(["ACC01"])
  async create(@StaffId() staff: string, @Body() body: unknown) {
    const { contact } = parse(
      z.strictObject({ contact: z.email().toLowerCase() }),
      body,
    );
    return this.db
      .$transaction(async (tx) => {
        const g = requireRight(await current(tx, staff), "ACC01");
        const account = await tx.administrator.create({
          data: { contact },
          select: { id: true },
        });
        await record(tx, g, "ACC01", "staff.created", account.id);
        return account;
      })
      .catch((e) => {
        if (
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === "P2002"
        )
          throw new ConflictException();
        throw e;
      });
  }
  @Post("requests")
  @StaffNeeds(["ACC02"])
  async propose(@StaffId() staff: string, @Body() body: unknown) {
    const input = parse(request, body);
    return this.db.$transaction(async (tx) => {
      const team = ["H", "R", "C"].includes(input.role)
        ? (input.team ?? "main")
        : null;
      const g = requireRight(
        (await current(tx, staff)).filter((v) =>
          v.role === "L"
            ? ["R", "B", "C"].includes(input.role)
            : v.role !== "H" || ["R", "C"].includes(input.role),
        ),
        "ACC02",
        { cohortId: input.cohortId, team: team ?? undefined },
      );

      const target = await tx.administrator.findUnique({
        where: { contact: input.contact },
      });
      if (!target?.enabled) throw new NotFoundException();
      if (target.id === staff) throw new ForbiddenException();
      if (
        input.taskId &&
        !(await tx.programmeSession.findFirst({
          where: { id: input.taskId, cohortId: input.cohortId },
        }))
      )
        throw new UnprocessableEntityException();
      const scope = {
        administratorId: target.id,
        role: input.role,
        cohortId: input.role === "S" ? null : input.cohortId,
        team,
        taskId: input.taskId ?? null,
        queue: input.queue ?? null,
      };
      const startsAt = input.startsAt ?? new Date();
      if (
        await tx.staffGrant.findFirst({
          where: {
            ...scope,
            state: { in: ["requested", "approved", "active"] },
            startsAt: { lt: input.endsAt },
            OR: [{ endsAt: null }, { endsAt: { gt: startsAt } }],
          },
        })
      )
        throw new ConflictException();
      const row = await tx.staffGrant.create({
        data: {
          ...scope,
          requestedBy: staff,
          startsAt,
          endsAt: input.endsAt,
          reason: input.reason,
        },
      });
      await record(tx, g, "ACC02", "grant.requested", row.id, input.reason);
      return { id: row.id };
    });
  }
  @Post("requests/:id/review")
  @StaffNeeds(["ACC03", "ACC04"])
  async review(
    @StaffId() staff: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { approve, evidence } = parse(
      z.strictObject({ approve: z.boolean(), evidence: note.optional() }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const gs = await current(tx, staff);
      const row = await tx.staffGrant.findUnique({
        where: { id },
        include: { administrator: true },
      });
      if (
        !row ||
        !row.administrator.enabled ||
        row.administratorId === staff ||
        row.requestedBy === staff
      )
        throw new ForbiddenException();
      const high = await elevated(tx, row);
      const code = high ? "ACC04" : "ACC03";
      const g = requireRight(gs, code, { cohortId: row.cohortId ?? undefined });
      if (approve && high && !evidence)
        throw new UnprocessableEntityException();
      if (row.state !== "requested" || !row.endsAt || row.endsAt <= new Date())
        throw new ConflictException();
      await tx.staffGrant.update({
        where: { id },
        data: {
          state: approve ? "approved" : "rejected",
          reviewedBy: staff,
          evidence,
        },
      });
      await record(
        tx,
        g,
        code,
        approve ? "grant.approved" : "grant.rejected",
        id,
        evidence,
      );
      return { id };
    });
  }
  @Post("requests/:id/apply")
  @StaffNeeds(["ACC05"])
  async apply(
    @StaffId() staff: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    parse(z.strictObject({}), body);
    return this.db.$transaction(async (tx) => {
      const g = requireRight(await current(tx, staff), "ACC05");
      const row = await tx.staffGrant.findUnique({
        where: { id },
        include: { administrator: true },
      });
      if (
        !row ||
        !row.administrator.enabled ||
        [row.administratorId, row.reviewedBy, row.requestedBy].includes(staff)
      )
        throw new ForbiddenException();
      if (
        !validGrant(row) ||
        row.state !== "approved" ||
        !row.reviewedBy ||
        !row.endsAt ||
        row.endsAt <= new Date()
      )
        throw new ConflictException();
      const high = await elevated(tx, row);
      const approver = await current(tx, row.reviewedBy);
      if (high && !row.evidence) throw new ForbiddenException();
      requireRight(approver, high ? "ACC04" : "ACC03", {
        cohortId: row.cohortId ?? undefined,
      });
      await tx.staffGrant.update({
        where: { id },
        data: { state: "active", appliedBy: staff },
      });
      await record(tx, g, "ACC05", "grant.activated", id);
      return { id };
    });
  }
  @Post("grants/:id/revoke")
  @StaffNeeds(["ACC07"])
  async revoke(
    @StaffId() staff: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { reason } = parse(z.strictObject({ reason: note }), body);
    return this.db.$transaction(async (tx) => {
      const g = requireRight(await current(tx, staff), "ACC07");
      const row = await tx.staffGrant.findUnique({ where: { id } });
      if (!row || row.administratorId === staff) throw new ForbiddenException();
      if (row.state !== "active") throw new ConflictException();
      if (row.role === "S") await protectLast(tx, row.administratorId);
      await tx.staffGrant.update({ where: { id }, data: { state: "revoked" } });
      await release(tx, [id]);
      await record(tx, g, "ACC07", "grant.revoked", id, reason);
      return { id };
    });
  }
  @Post("accounts/:id/disable")
  @StaffNeeds(["ACC06"])
  async disable(
    @StaffId() staff: string,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    const { reason } = parse(z.strictObject({ reason: note }), body);
    return this.db.$transaction(async (tx) => {
      const g = requireRight(await current(tx, staff), "ACC06");
      if (id === staff) throw new ForbiddenException();
      if (!(await tx.administrator.findFirst({ where: { id, enabled: true } })))
        throw new NotFoundException();
      await protectLast(tx, id);
      await tx.administrator.update({
        where: { id },
        data: { enabled: false },
      });
      const grants = await tx.staffGrant.findMany({
        where: { administratorId: id },
        select: { id: true },
      });
      await tx.staffGrant.updateMany({
        where: {
          administratorId: id,
          state: { in: ["active", "requested", "approved"] },
        },
        data: { state: "revoked" },
      });
      await release(
        tx,
        grants.map((g) => g.id),
      );
      await tx.adminSession.deleteMany({ where: { administratorId: id } });
      await record(tx, g, "ACC06", "staff.disabled", id, reason);
      return { id };
    });
  }
}
