import { sessionImpacts } from "../session-impact.js";
import {
  Body,
  Controller,
  Post,
  Patch,
  Param,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { createHash } from "node:crypto";
import { z } from "zod";
import {
  SessionScope,
  StaffId,
  StaffNeeds,
} from "../../access/session.guard.js";
import { Database } from "../../database/database.module.js";
import type { ReviewType } from "../../generated/prisma/client.js";
import { parse } from "../../validation.js";
import { current, record, requireRight, type Tx } from "../policy.js";

const request = z.strictObject({
  kind: z.enum(["suspend", "restore", "unpublish"]),
  entityId: z.string().min(1),
  reason: z.string().trim().min(3).max(300),
});
async function snapshot(
  tx: Tx,
  cohortId: string,
  kind: ReviewType,
  id: string,
) {
  if (kind === "unpublish") {
    const s = await tx.programmeSession.findFirst({ where: { cohortId, id } });
    if (!s?.publishedAt) throw new ConflictException();
    const impact = (await sessionImpacts(tx, cohortId, [id])).get(id);
    if (!impact || impact.locked) throw new ConflictException();
    return JSON.stringify([
      s.publishedAt,
      s.title,
      s.startsAt,
      s.endsAt,
      s.venue,
      s.description,
      impact,
    ]);
  }
  const e = await tx.enrollment.findFirst({
    where: { cohortId, id },
    include: { member: { select: { registeredName: true, contact: true } } },
  });
  if (!e || e.status !== (kind === "suspend" ? "approved" : "suspended"))
    throw new ConflictException();
  return createHash("sha256")
    .update(
      JSON.stringify([
        e.status,
        e.memberId,
        e.member.registeredName,
        e.member.contact,
      ]),
    )
    .digest("hex");
}
@SessionScope("admin")
@Controller("admin/cohorts/:id/reviews")
export class ReviewsController {
  constructor(private readonly db: Database) {}
  @Post()
  @StaffNeeds(["MEM07", "SCH05"])
  propose(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const { kind, entityId, reason } = parse(request, body);
    return this.db.$transaction(async (tx) => {
      const code = kind === "unpublish" ? "SCH05" : "MEM07";
      const g = requireRight(await current(tx, staff), code, { cohortId });
      if (
        await tx.changeReview.findFirst({
          where: {
            cohortId,
            entityId,
            state: { in: ["requested", "approved"] },
          },
        })
      )
        throw new ConflictException();
      const row = await tx.changeReview.create({
        data: {
          kind,
          cohortId,
          entityId,
          reason,
          requestedBy: staff,
          snapshot: await snapshot(tx, cohortId, kind, entityId),
        },
      });
      await record(tx, g, code, kind + ".requested", row.id, reason);
      return { id: row.id };
    });
  }
  @Patch(":review")
  @StaffNeeds(["MEM08", "MEM09", "SCH06"])
  decide(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Param("review") id: string,
    @Body() body: unknown,
  ) {
    const { decision } = parse(
      z.strictObject({ decision: z.enum(["approve", "reject", "apply"]) }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const gs = await current(tx, staff);
      const apply = decision === "apply";
      const g = requireRight(gs, apply ? "MEM09" : "MEM08", { cohortId });
      const r = await tx.changeReview.findFirst({ where: { cohortId, id } });
      if (!r) throw new NotFoundException();
      if (apply ? r.reviewedBy === staff : r.requestedBy === staff)
        throw new ForbiddenException();
      if (r.state !== (apply ? "approved" : "requested"))
        throw new ConflictException();
      const session = r.kind === "unpublish";
      const code = session ? "SCH06" : apply ? "MEM09" : "MEM08";
      requireRight([g], code, { cohortId });
      if (
        decision !== "reject" &&
        r.snapshot !== (await snapshot(tx, cohortId, r.kind, r.entityId))
      )
        throw new ConflictException();
      const state =
        decision === "reject"
          ? "rejected"
          : apply || session
            ? "active"
            : "approved";
      if (apply) {
        if (!r.reviewedBy || session) throw new ForbiddenException();
        requireRight(await current(tx, r.reviewedBy), "MEM08", { cohortId });
        const status = r.kind === "suspend" ? "suspended" : "approved";
        await tx.enrollment.update({
          where: { id: r.entityId },
          data: { status },
        });
        if (status === "suspended")
          await tx.loginSession.deleteMany({
            where: { enrollmentId: r.entityId },
          });
        await record(tx, g, "MEM09", "access." + status, r.entityId);
      } else if (session && decision === "approve") {
        const hidden = await tx.programmeSession.updateMany({
          where: {
            id: r.entityId,
            cohortId,
            publishedAt: { not: null },
            startsAt: { gt: new Date() },
            attendance: { none: {} },
            marks: { none: {} },
            round: null,
          },
          data: { publishedAt: null },
        });
        if (hidden.count !== 1) throw new ConflictException();
        await record(tx, g, code, "session.hidden", r.entityId);
      }
      await tx.changeReview.update({
        where: { id },
        data: { state, ...(apply ? {} : { reviewedBy: staff }) },
      });
      await record(tx, g, code, r.kind + "." + state, id);
      return { id, state };
    });
  }
}
