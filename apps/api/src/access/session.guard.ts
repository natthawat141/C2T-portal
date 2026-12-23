import {
  CanActivate,
  ConflictException,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { scopeFor, type Permission } from "../admin/catalog.js";
import { current } from "../admin/policy.js";
import { Reflector } from "@nestjs/core";
import { parseCookie } from "cookie";
import type { Request, Response } from "express";
import { createHash, randomBytes } from "node:crypto";
import { Database } from "../database/database.module.js";

// A tab may still display an older enrollment after another tab switches
// the shared cookie. Never use a client-provided ID to establish access.
export class EnrollmentChanged extends ConflictException {}

export interface Access {
  enrollmentId: string;
  cohortId: string;
  memberId: string;
  tokenHash: string;
}
// The guard checks admission only. Controllers re-check the exact grant,
// target and ownership inside the same transaction as each operation.
export const StaffNeeds = Reflector.createDecorator<Permission[] | "self">();
export const Public = Reflector.createDecorator<boolean>();
export const SessionScope = Reflector.createDecorator<"admin" | "status">();
type AuthenticatedRequest = Request & {
  access: Access;
  administratorId: string;
};
export const CurrentAccess = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().access,
);
export const StaffId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<AuthenticatedRequest>().administratorId,
);
export function sessionHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
const names = { admin: "c2t-admin-session", member: "cuw-session" };
type Role = keyof typeof names;
const cookieOptions = {
  path: "/api/v1",
  httpOnly: true,
  sameSite: "strict" as const,
  secure: process.env.NODE_ENV === "production",
};
export function cookieHash(request: Request, role: Role) {
  const token = parseCookie(request.headers.cookie ?? "")[names[role]];
  return token ? sessionHash(token) : undefined;
}

export async function logout(
  db: Database,
  req: Request,
  res: Response,
  role: Role,
) {
  const tokenHash = cookieHash(req, role);
  if (tokenHash) {
    if (role === "admin")
      await db.adminSession.deleteMany({ where: { tokenHash } });
    else await db.loginSession.deleteMany({ where: { tokenHash } });
  }
  res.clearCookie(names[role], cookieOptions);
}

export async function issueSession(
  db: Database,
  res: Response,
  role: Role,
  id: string,
) {
  const token = randomBytes(32).toString("base64url");
  const maxAge = (role === "admin" ? 8 : 24) * 3600000;
  const data = {
    tokenHash: sessionHash(token),
    expiresAt: new Date(Date.now() + maxAge),
  };
  if (role === "admin")
    await db.adminSession.create({ data: { ...data, administratorId: id } });
  else await db.loginSession.create({ data: { ...data, enrollmentId: id } });
  res.cookie(names[role], token, { ...cookieOptions, maxAge });
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly db: Database,
    private readonly reflector: Reflector,
  ) {}
  async canActivate(context: ExecutionContext) {
    if (this.reflector.get(Public, context.getHandler())) return true;
    const req = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const scope = this.reflector.getAllAndOverride(SessionScope, [
      context.getHandler(),
      context.getClass(),
    ]);
    const tokenHash = cookieHash(req, scope === "admin" ? "admin" : "member");
    if (!tokenHash) throw new UnauthorizedException();
    if (scope === "admin") {
      const login = await this.db.adminSession.findUnique({
        where: { tokenHash },
        include: { administrator: true },
      });
      if (
        !login ||
        login.expiresAt <= new Date() ||
        !login.administrator.enabled
      )
        throw new UnauthorizedException();
      req.administratorId = login.administratorId;
      const needs = this.reflector.get(StaffNeeds, context.getHandler());
      if (!needs) throw new ForbiddenException();
      if (needs !== "self") {
        const grants = await current(this.db, login.administratorId);
        if (!grants.some((g) => needs.some((code) => scopeFor(g.role, code))))
          throw new ForbiddenException();
      }
      return true;
    }
    const login = await this.db.loginSession.findUnique({
      where: { tokenHash },
      select: {
        expiresAt: true,
        enrollment: {
          select: { id: true, status: true, memberId: true, cohortId: true },
        },
      },
    });
    if (!login || login.expiresAt <= new Date())
      throw new UnauthorizedException();
    const { id, cohortId, status, memberId } = login.enrollment;
    if (status !== "approved" && scope !== "status")
      throw new ForbiddenException();
    const expected = req.get("X-C2T-Enrollment");
    const write = !["GET", "HEAD", "OPTIONS"].includes(req.method);
    if ((write || expected !== undefined) && expected !== id)
      throw new EnrollmentChanged();
    req.access = { enrollmentId: id, cohortId, memberId, tokenHash };
    return true;
  }
}
