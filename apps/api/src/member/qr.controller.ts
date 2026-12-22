import {
  Body,
  ConflictException,
  Controller,
  NotFoundException,
  Param,
  Post,
  Req,
} from "@nestjs/common";
import { randomBytes } from "node:crypto";
import type { Request } from "express";
import { z } from "zod";
import {
  cookieHash,
  CurrentAccess,
  sessionHash,
  SessionScope,
  StaffId,
  StaffNeeds,
  type Access,
} from "../access/session.guard.js";
import { current, record, requireRight, type Tx } from "../admin/policy.js";
import { roster } from "../admin/classroom/roster.js";
import { Database } from "../database/database.module.js";
import { parse } from "../validation.js";
import { pair } from "./connections.js";
import { cardNumber, profileOf } from "./profile.js";

const code = z
  .string()
  .regex(/^C2T:1:(student|class|friend):[A-Za-z0-9_-]{32}$/);
const sessionId = z.string().min(1).max(128);
const confirm = z.boolean();
type Purpose = "student" | "class" | "friend";

async function issue(
  tx: Tx,
  purpose: Purpose,
  cohortId: string,
  loginHash: string,
  session?: { id: string; endsAt: Date },
) {
  const value =
    "C2T:1:" + purpose + ":" + randomBytes(24).toString("base64url");
  const now = Date.now();
  const expiresAt = Math.min(
    now + 120000,
    session?.endsAt.getTime() ?? Infinity,
  );
  await tx.portalQr.deleteMany({
    where: { expiresAt: { lte: new Date(now) } },
  });
  await tx.portalQr.create({
    data: {
      digest: sessionHash(value),
      loginHash,
      purpose,
      cohortId,
      sessionId: session?.id,
      expiresAt: new Date(expiresAt),
    },
  });
  return { code: value, validForMs: expiresAt - now };
}
async function read(tx: Tx, value: string, purpose: Purpose, cohortId: string) {
  const pass = await tx.portalQr.findUnique({
    where: { digest: sessionHash(value) },
  });
  if (
    !pass ||
    pass.cohortId !== cohortId ||
    pass.purpose !== purpose ||
    pass.expiresAt <= new Date()
  )
    throw new NotFoundException();
  return pass;
}
async function learner(tx: Tx, tokenHash: string, cohortId: string) {
  const login = await tx.loginSession.findUnique({
    where: { tokenHash },
    include: { enrollment: { include: { member: true, cohort: true } } },
  });
  if (
    !login ||
    login.expiresAt <= new Date() ||
    login.enrollment.status !== "approved" ||
    !login.enrollment.completedAt ||
    login.enrollment.cohortId !== cohortId
  )
    throw new NotFoundException();
  return login.enrollment;
}
async function meeting(tx: Tx, cohortId: string, id: string) {
  const now = new Date();
  const session = await tx.programmeSession.findFirst({
    where: {
      id,
      cohortId,
      publishedAt: { lte: now },
      startsAt: { lte: new Date(now.getTime() + 3600000) },
      endsAt: { gt: now },
    },
  });
  if (!session) throw new ConflictException();
  return session;
}
async function checkIn(
  tx: Tx,
  pass: Awaited<ReturnType<typeof read>>,
  student: Awaited<ReturnType<typeof learner>>,
  staff: string,
  id: string,
  write: boolean,
) {
  const { cohortId } = pass;
  const grants = await current(tx, staff);
  if (pass.purpose === "class") requireRight(grants, "ATT02", { cohortId });
  const grant = requireRight(grants, "ATT03", { cohortId });
  const { title, startsAt, venue } = await meeting(tx, cohortId, id);
  if (pass.sessionId && pass.sessionId !== id) throw new ConflictException();
  const locked = await tx.sessionRoster.findUnique({
    where: { sessionId: id },
  });
  if (locked && !JSON.parse(locked.enrollmentIds).includes(student.id))
    throw new ConflictException();
  const key = { enrollmentId: student.id, sessionId: id };
  const prior = await tx.classAttendance.findUnique({
    where: { enrollmentId_sessionId: key },
  });
  const details = {
    title,
    startsAt,
    venue,
    displayName: profileOf(student).registeredName,
    studentId: cardNumber(student),
  };
  if (!write || prior)
    return { ...details, status: prior?.status ?? null, recorded: false };
  if (!locked && !(await roster(tx, cohortId, id)).includes(student.id))
    throw new ConflictException();
  if (pass.purpose === "student") {
    const used = await tx.portalQr.updateMany({
      where: { digest: pass.digest, sessionId: null },
      data: { sessionId: id },
    });
    if (used.count !== 1) throw new ConflictException();
  }
  await tx.classAttendance.create({ data: { ...key, status: "present" } });
  await record(
    tx,
    grant,
    "ATT03",
    "attendance.qr." + pass.purpose,
    student.id,
    id,
  );
  return { ...details, status: "present", recorded: true };
}

@Controller("community/qr")
export class MemberQrController {
  constructor(private readonly db: Database) {}
  @Post("issue")
  create(@CurrentAccess() access: Access, @Body() body: unknown) {
    const { purpose } = parse(
      z.strictObject({ purpose: z.enum(["student", "friend"]) }),
      body,
    );
    return this.db.$transaction(async (tx) => {
      const user = await learner(tx, access.tokenHash, access.cohortId);
      if (purpose === "friend" && profileOf(user).visibility !== "members_only")
        return { hidden: true };
      return issue(tx, purpose, access.cohortId, access.tokenHash);
    });
  }
  @Post("friend")
  friend(@CurrentAccess() access: Access, @Body() body: unknown) {
    const input = parse(z.strictObject({ code }), body);
    return this.db.$transaction(async (tx) => {
      const pass = await read(tx, input.code, "friend", access.cohortId);
      const self = await learner(tx, access.tokenHash, access.cohortId);
      const other = await learner(tx, pass.loginHash, access.cohortId);
      if (self.id === other.id) throw new ConflictException();
      if (
        profileOf(self).visibility !== "members_only" ||
        profileOf(other).visibility !== "members_only"
      )
        throw new NotFoundException();
      const link = await tx.memberConnection.findUnique({
        where: { firstId_secondId: pair(self.id, other.id) },
      });
      if (link?.state === "blocked") throw new NotFoundException();
      return { id: other.memberId };
    });
  }
  @Post("class")
  attend(@CurrentAccess() access: Access, @Body() body: unknown) {
    const input = parse(z.strictObject({ code, confirm }), body);
    return this.db.$transaction(async (tx) => {
      const pass = await read(tx, input.code, "class", access.cohortId);
      const admin = await tx.adminSession.findUnique({
        where: { tokenHash: pass.loginHash },
      });
      if (!admin || admin.expiresAt <= new Date() || !pass.sessionId)
        throw new NotFoundException();
      const user = await learner(tx, access.tokenHash, access.cohortId);
      return checkIn(
        tx,
        pass,
        user,
        admin.administratorId,
        pass.sessionId,
        input.confirm,
      );
    });
  }
  @Post("status")
  status(@CurrentAccess() access: Access, @Body() body: unknown) {
    const input = parse(z.strictObject({ code }), body);
    return this.db.$transaction(async (tx) => {
      const pass = await read(tx, input.code, "student", access.cohortId);
      if (pass.loginHash !== access.tokenHash) throw new NotFoundException();
      if (!pass.sessionId) return { title: null };
      const mark = await tx.classAttendance.findUnique({
        where: {
          enrollmentId_sessionId: {
            enrollmentId: access.enrollmentId,
            sessionId: pass.sessionId,
          },
        },
        include: { session: true },
      });
      return { title: mark?.status === "present" ? mark.session.title : null };
    });
  }
}

@SessionScope("admin")
@Controller("admin/cohorts/:id/classroom/qr")
export class StaffQrController {
  constructor(private readonly db: Database) {}
  @Post("class")
  @StaffNeeds(["ATT02"])
  display(
    @StaffId() staff: string,
    @Req() req: Request,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const input = parse(z.strictObject({ sessionId }), body);
    const login = cookieHash(req, "admin");
    if (!login) throw new NotFoundException();
    return this.db.$transaction(async (tx) => {
      const grants = await current(tx, staff);
      const grant = requireRight(grants, "ATT02", { cohortId });
      requireRight(grants, "ATT03", { cohortId });
      const session = await meeting(tx, cohortId, input.sessionId);
      await record(tx, grant, "ATT02", "attendance.qr.open", session.id);
      return issue(tx, "class", cohortId, login, session);
    });
  }
  @Post("close")
  @StaffNeeds(["ATT02"])
  close(
    @StaffId() staff: string,
    @Req() req: Request,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const input = parse(z.strictObject({ sessionId, code }), body);
    const loginHash = cookieHash(req, "admin");
    if (!loginHash) throw new NotFoundException();
    return this.db.$transaction(async (tx) => {
      const grant = requireRight(await current(tx, staff), "ATT02", {
        cohortId,
      });
      const removed = await tx.portalQr.deleteMany({
        where: {
          digest: sessionHash(input.code),
          loginHash,
          cohortId,
          sessionId: input.sessionId,
          purpose: "class",
        },
      });
      if (removed.count)
        await record(
          tx,
          grant,
          "ATT02",
          "attendance.qr.close",
          input.sessionId,
        );
      return { closed: true };
    });
  }
  @Post("student")
  @StaffNeeds(["ATT03"])
  scan(
    @StaffId() staff: string,
    @Param("id") cohortId: string,
    @Body() body: unknown,
  ) {
    const input = parse(z.strictObject({ sessionId, code, confirm }), body);
    return this.db.$transaction(async (tx) => {
      requireRight(await current(tx, staff), "ATT03", { cohortId });
      const pass = await read(tx, input.code, "student", cohortId);
      const user = await learner(tx, pass.loginHash, cohortId);
      return checkIn(tx, pass, user, staff, input.sessionId, input.confirm);
    });
  }
}
