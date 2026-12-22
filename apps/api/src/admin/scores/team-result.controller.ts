import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Param,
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
import type { TeamPoint } from "./standings.js";
const common = {
  version: z.number().int().nonnegative(),
  rosterVersion: z.number().int().nonnegative(),
  reason: z.string().trim().min(3).max(300),
};
const action = z.discriminatedUnion("action", [
  z.strictObject({
    ...common,
    action: z.literal("submit"),
    results: z
      .array(
        z.strictObject({
          groupId: z.string().min(1).max(128),
          score: z.number().int().min(0).max(100),
        }),
      )
      .min(1)
      .max(100),
  }),
  z.strictObject({
    ...common,
    action: z.enum(["publish", "return", "reopen"]),
  }),
]);
async function context(
  tx: Tx,
  staff: string,
  cohortId: string,
  sessionId: string,
) {
  const grants = (await current(tx, staff)).filter(
    (g) =>
      g.cohortId === cohortId &&
      (g.role === "D" || (g.role === "E" && g.taskId === sessionId)),
  );
  const proof = { cohortId, taskId: sessionId };
  requireRight(grants, "SCR04", proof);
  const session = await tx.programmeSession.findFirst({
    where: { id: sessionId, cohortId, publishedAt: { lte: new Date() } },
    select: {
      endsAt: true,
      cohort: { select: { groupsPublished: true, rosterVersion: true } },
    },
  });
  if (!session) throw new ForbiddenException();
  const groups = session.cohort.groupsPublished
    ? (
        await tx.publishedGroup.findMany({
          where: { cohortId },
          orderBy: { name: "asc" },
        })
      )
        .filter((g) => (JSON.parse(g.enrollmentIds) as string[]).length > 0)
        .map(({ groupId, name }) => ({ groupId, name }))
    : [];
  const round = await tx.teamResult.findUnique({ where: { sessionId } });
  return { grants, proof, session, groups, round };
}
@SessionScope("admin")
@Controller("admin/cohorts/:id/team-results/:session")
export class TeamResultController {
  constructor(private readonly db: Database) {}
  @Get()
  @StaffNeeds(["SCR04"])
  read(
    @StaffId() staff: string,
    @Param("id") cohort: string,
    @Param("session") id: string,
  ) {
    return this.db.$transaction(async (tx) => {
      const { grants, session, groups, round } = await context(
        tx,
        staff,
        cohort,
        id,
      );
      const review = grants.some((g) => g.role === "D");
      const own = round?.submittedBy === staff;
      const visible = !!round && (review || own || !!round.publishedAt);
      return {
        groups,
        rosterVersion: session.cohort.rosterVersion,
        version: round?.version ?? 0,
        state: round?.publishedAt
          ? "published"
          : round?.returned
            ? "returned"
            : round
              ? "submitted"
              : "empty",
        results: visible ? (JSON.parse(round!.results) as TeamPoint[]) : [],
        reason: visible ? round?.reason : undefined,
        canSubmit:
          grants.some((g) => g.role === "E") && (!round || round.returned),
        canReopen: review && !!round?.publishedAt,
        hasReleased: !!round?.releasedAt,
        changedRoster:
          !!round && round.submittedRoster !== session.cohort.rosterVersion,
        canReview:
          review && !!round && !own && !round.publishedAt && !round.returned,
      };
    });
  }
  @Post()
  @StaffNeeds(["SCR06", "SCR10"])
  change(
    @StaffId() staff: string,
    @Param("id") cohort: string,
    @Param("session") sessionId: string,
    @Body() body: unknown,
  ) {
    const input = parse(action, body);
    return this.db.$transaction(async (tx) => {
      const { grants, proof, session, groups, round } = await context(
        tx,
        staff,
        cohort,
        sessionId,
      );
      if (
        (round?.version ?? 0) !== input.version ||
        !!round?.publishedAt !== (input.action === "reopen") ||
        session.cohort.rosterVersion !== input.rosterVersion
      )
        throw new ConflictException();
      const complete = (rows: TeamPoint[]) =>
        groups.length > 0 &&
        rows.length === groups.length &&
        groups.every((g) => rows.some((r) => r.groupId === g.groupId));
      if (input.action === "submit") {
        const judge = requireRight(grants, "SCR06", proof);
        if ((round && !round.returned) || !complete(input.results))
          throw new ConflictException();
        const values = {
          submittedRoster: input.rosterVersion,
          results: JSON.stringify(input.results),
          submittedBy: staff,
          reason: input.reason,
          returned: false,
        };
        if (!round)
          await tx.teamResult.create({ data: { ...values, sessionId } });
        else
          await tx.teamResult.update({
            where: { sessionId },
            data: { ...values, version: { increment: 1 } },
          });
        await record(
          tx,
          judge,
          "SCR07",
          "team.submitted",
          sessionId,
          input.reason,
        );
      } else {
        const reviewer = requireRight(grants, "SCR10", proof);
        if (!round || round.returned) throw new ConflictException();
        if (input.action === "reopen") {
          requireRight([reviewer], "SCR11", proof);
          await tx.teamResult.update({
            where: { sessionId, version: input.version },
            data: {
              publishedAt: null,
              returned: true,
              reason: input.reason,
              version: { increment: 1 },
            },
          });
          await record(
            tx,
            reviewer,
            "SCR10",
            "team.reopened",
            sessionId,
            JSON.stringify({
              reason: input.reason,
              previous: JSON.parse(round.results),
            }),
          );
          return { sessionId };
        }
        if (round.submittedBy === staff) throw new ForbiddenException();
        const publish = input.action === "publish";
        if (publish) {
          requireRight([reviewer], "SCR11", proof);
          if (
            round.submittedRoster !== input.rosterVersion ||
            session.endsAt > new Date() ||
            !complete(JSON.parse(round.results))
          )
            throw new ConflictException();
        }
        const updated = await tx.teamResult.updateMany({
          where: { sessionId, version: input.version, publishedAt: null },
          data: {
            approvedBy: publish ? staff : null,
            publishedAt: publish ? new Date() : null,
            ...(publish
              ? { releasedResults: round.results, releasedAt: new Date() }
              : {}),
            returned: !publish,
            reason: input.reason,
            version: { increment: 1 },
          },
        });
        if (!updated.count) throw new ConflictException();
        await record(
          tx,
          reviewer,
          "SCR10",
          publish ? "team.approved" : "team.returned",
          sessionId,
          input.reason,
        );
        if (publish)
          await record(
            tx,
            reviewer,
            "SCR11",
            "team.published",
            sessionId,
            input.reason,
          );
      }
      return { sessionId };
    });
  }
}
