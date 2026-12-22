import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
} from "@nestjs/common";
import { z } from "zod";
import {
  SessionScope,
  StaffId,
  StaffNeeds,
} from "../../access/session.guard.js";
import { Database } from "../../database/database.module.js";
import { parse } from "../../validation.js";
import { current, record, requireRight, type Tx } from "../policy.js";
import { roster } from "./roster.js";

const id = z.string().min(1).max(128);
const version = z.number().int().nonnegative();
const name = z
  .string()
  .normalize("NFKC")
  .trim()
  .overwrite((value) => value.replace(/\s+/g, " "))
  .min(1)
  .max(64);
const createGroups = z.strictObject({
  names: z.array(name).min(1).max(100),
});
const rename = z.strictObject({ name, version });
const identity = { enrollmentId: id, version };
const rows = z
  .array(z.strictObject({ ...identity, groupId: id.nullable() }))
  .min(1)
  .max(500);
const placements = z.strictObject({ rows });
const attendance = z.strictObject({
  reason: z.string().trim().min(3).max(300).optional(),
  sessionId: id,
  rows: z
    .array(
      z.strictObject({
        ...identity,
        status: z.enum(["present", "late", "absent", "excused"]),
      }),
    )
    .min(1)
    .max(500),
});

async function editRoster(tx: Tx, cohortId: string) {
  const result = await tx.cohort.updateMany({
    where: { id: cohortId },
    data: { rosterVersion: { increment: 1 } },
  });
  if (!result.count) throw new ConflictException();
}

async function checkRoster(
  tx: Tx,
  cohortId: string,
  items: { enrollmentId: string }[],
) {
  const count = await tx.enrollment.count({
    where: {
      cohortId,
      status: "approved",
      id: { in: items.map((row) => row.enrollmentId) },
    },
  });
  if (count !== items.length) throw new ForbiddenException();
}

@SessionScope("admin")
@Controller("admin/cohorts/:id/classroom")
export class ClassroomController {
  constructor(private readonly db: Database) {}

  @Get()
  @StaffNeeds(["GRP04", "ATT01"])
  read(@StaffId() staff: string, @Param("id") cohortId: string) {
    return this.db.$transaction(async (tx) => {
      const grants = await current(tx, staff);
      requireRight(grants, "GRP04", { cohortId });
      requireRight(grants, "ATT01", { cohortId });
      const enrollment = { cohortId, status: "approved" as const };
      const groups = await tx.cohortGroup.findMany({
        where: { cohortId },
        select: { id: true, name: true, version: true },
        orderBy: { nameKey: "asc" },
      });
      const placements = await tx.classPlacement.findMany({
        where: { enrollment, OR: [{ groupId: null }, { group: { cohortId } }] },
        select: { enrollmentId: true, groupId: true, version: true },
      });
      const attendance = await tx.classAttendance.findMany({
        where: {
          enrollment: { cohortId },
          session: { cohortId, publishedAt: { lte: new Date() } },
        },
        select: {
          enrollmentId: true,
          sessionId: true,
          status: true,
          version: true,
        },
      });
      const { groupsPublished: published, rosterVersion } =
        await tx.cohort.findUniqueOrThrow({
          where: { id: cohortId },
          select: { groupsPublished: true, rosterVersion: true },
        });
      const sessions = await tx.programmeSession.findMany({
        where: { cohortId, publishedAt: { lte: new Date() } },
        select: { id: true },
      });
      const rosters = (
        await tx.sessionRoster.findMany({
          where: { sessionId: { in: sessions.map((s) => s.id) } },
        })
      ).map((r) => ({
        ...r,
        enrollmentIds: JSON.parse(r.enrollmentIds) as string[],
      }));
      return {
        groups,
        placements,
        attendance,
        published,
        rosterVersion,
        rosters,
      };
    });
  }

  @Post("publication")
  @StaffNeeds(["GRP05"])
  publish(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { published, rosterVersion } = parse(
      z.strictObject({ published: z.boolean(), rosterVersion: version }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "GRP05", {
        cohortId,
      });
      const updated = await tx.cohort.updateMany({
        where: { id: cohortId, rosterVersion },
        data: { groupsPublished: published, rosterVersion: { increment: 1 } },
      });
      if (!updated.count) throw new ConflictException();
      if (published) {
        const enrollment = { cohortId, status: "approved" as const };
        const total = await tx.enrollment.count({ where: enrollment });
        const assigned = await tx.classPlacement.count({
          where: { enrollment, group: { cohortId } },
        });
        if (!total || assigned !== total) throw new ConflictException();
        const groups = await tx.cohortGroup.findMany({
          where: { cohortId },
          include: {
            learners: { where: { enrollment }, select: { enrollmentId: true } },
          },
        });
        const previous = await tx.publishedGroupMembership.findMany({
          where: { cohortId },
        });
        const desired = groups.flatMap((group) =>
          group.learners.map((learner) => ({
            cohortId,
            groupId: group.id,
            enrollmentId: learner.enrollmentId,
          })),
        );
        const key = (groupId: string, enrollmentId: string) =>
          JSON.stringify([groupId, enrollmentId]);
        const wanted = new Set(
          desired.map((m) => key(m.groupId, m.enrollmentId)),
        );
        const old = new Set(
          previous.map((m) => key(m.groupId, m.enrollmentId)),
        );
        for (const m of previous)
          if (!wanted.has(key(m.groupId, m.enrollmentId)))
            await tx.publishedGroupMembership.delete({
              where: {
                cohortId_groupId_enrollmentId: {
                  cohortId,
                  groupId: m.groupId,
                  enrollmentId: m.enrollmentId,
                },
              },
            });
        await tx.publishedGroupMembership.createMany({
          data: desired.filter((m) => !old.has(key(m.groupId, m.enrollmentId))),
        });
        await tx.publishedGroup.deleteMany({ where: { cohortId } });
        await tx.publishedGroup.createMany({
          data: groups.map((group) => ({
            cohortId,
            groupId: group.id,
            name: group.name,
            enrollmentIds: JSON.stringify(
              group.learners.map((p) => p.enrollmentId),
            ),
          })),
        });
      }
      await record(
        tx,
        grant,
        "GRP05",
        published ? "groups.published" : "groups.hidden",
        cohortId,
      );
      return { published, rosterVersion: rosterVersion + 1 };
    });
  }

  @Post("groups")
  @StaffNeeds(["GRP02"])
  create(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { names } = parse(createGroups, body);
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "GRP02", {
        cohortId,
      });
      await editRoster(tx, cohortId);
      const keys = names.map((value) => value.toLowerCase());
      if (
        new Set(keys).size !== names.length ||
        (await tx.cohortGroup.count({
          where: { cohortId, nameKey: { in: keys } },
        }))
      )
        throw new ConflictException();
      const created = await tx.cohortGroup.createManyAndReturn({
        data: names.map((name) => ({
          name,
          nameKey: name.toLowerCase(),
          cohortId,
        })),
        select: { id: true, name: true, version: true },
      });
      for (const group of created)
        await record(tx, grant, "GRP02", "group.created", group.id);
      return created;
    });
  }

  @Patch("groups/:groupId")
  @StaffNeeds(["GRP02"])
  rename(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("groupId") groupId: string,
    @Body() body: unknown,
  ) {
    const { name, version } = parse(rename, body);
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "GRP02", {
        cohortId,
      });
      await editRoster(tx, cohortId);
      const nameKey = name.toLowerCase();
      if (
        await tx.cohortGroup.findFirst({
          where: { cohortId, nameKey, id: { not: groupId } },
        })
      )
        throw new ConflictException();
      const changed = await tx.cohortGroup.updateMany({
        where: { id: groupId, cohortId, version },
        data: { name, nameKey, version: { increment: 1 } },
      });
      if (!changed.count) throw new ConflictException();
      await record(tx, grant, "GRP02", "group.renamed", groupId);
      return { id: groupId };
    });
  }

  @Post("placements")
  @StaffNeeds(["GRP03"])
  place(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { rows } = parse(placements, body);
    return this.db.$transaction(
      async (tx) => {
        const grant = requireRight(await current(tx, staff), "GRP03", {
          cohortId,
        });
        await editRoster(tx, cohortId);
        await checkRoster(tx, cohortId, rows);
        const groupIds = [
          ...new Set(rows.flatMap((row) => (row.groupId ? [row.groupId] : []))),
        ];
        if (
          (await tx.cohortGroup.count({
            where: { cohortId, id: { in: groupIds } },
          })) !== groupIds.length
        )
          throw new ForbiddenException();
        const existing = await tx.classPlacement.findMany({
          where: { enrollmentId: { in: rows.map((row) => row.enrollmentId) } },
        });
        const byStudent = new Map(existing.map((p) => [p.enrollmentId, p]));
        for (const { enrollmentId, groupId, version } of rows) {
          const previous = byStudent.get(enrollmentId);
          if ((previous?.version ?? 0) !== version)
            throw new ConflictException();
          if ((previous?.groupId ?? null) === groupId) continue;
          await tx.classPlacement.upsert({
            where: { enrollmentId },
            create: { enrollmentId, groupId },
            update: { groupId, version: { increment: 1 } },
          });
          await record(
            tx,
            grant,
            "GRP03",
            groupId ? "group.assigned" : "group.removed",
            enrollmentId,
            groupId ?? previous?.groupId ?? undefined,
          );
        }
        return { count: rows.length };
      },
      { timeout: 15000 },
    );
  }

  @Post("attendance")
  @StaffNeeds(["ATT03"])
  mark(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { rows, sessionId, reason } = parse(attendance, body);
    if (new Set(rows.map((row) => row.enrollmentId)).size !== rows.length)
      throw new ConflictException("Duplicate attendance entries");
    return this.db.$transaction(
      async (tx) => {
        const grant = requireRight(await current(tx, staff), "ATT03", {
          cohortId,
        });
        const session = await tx.programmeSession.findFirst({
          where: { id: sessionId, cohortId, publishedAt: { lte: new Date() } },
        });
        if (
          !session ||
          session.startsAt.getTime() - Date.now() > 60 * 60 * 1000
        )
          throw new ForbiddenException(
            "Attendance opens 60 minutes before class",
          );
        const eligible = new Set(await roster(tx, cohortId, sessionId));
        if (rows.some((row) => !eligible.has(row.enrollmentId)))
          throw new ForbiddenException();
        const existing = await tx.classAttendance.findMany({
          where: {
            sessionId,
            enrollmentId: { in: rows.map((row) => row.enrollmentId) },
          },
        });
        const byStudent = new Map(existing.map((p) => [p.enrollmentId, p]));
        for (const { enrollmentId, status, version } of rows) {
          const previous = byStudent.get(enrollmentId);
          if ((previous?.version ?? 0) !== version)
            throw new ConflictException();
          if (previous?.status === status) continue;
          if (previous && !reason)
            throw new ConflictException("Correction reason required");
          await tx.classAttendance.upsert({
            where: { enrollmentId_sessionId: { enrollmentId, sessionId } },
            create: { enrollmentId, sessionId, status },
            update: { status, version: { increment: 1 } },
          });
          await record(
            tx,
            grant,
            "ATT03",
            "attendance." + status,
            enrollmentId,
            previous
              ? JSON.stringify({ sessionId, previous: previous.status, reason })
              : sessionId,
          );
        }
        return { count: rows.length };
      },
      { timeout: 15000 },
    );
  }
}
