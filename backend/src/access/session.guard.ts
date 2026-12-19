import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { parseCookie } from "cookie";
import type { Request } from "express";
import { createHash } from "node:crypto";
import { Database } from "../database/database.module.js";

export interface Access {
  enrollmentId: string;
  cohortId: string;
}

export const Public = Reflector.createDecorator<boolean>();
type MemberRequest = Request & { access: Access };
export const CurrentAccess = createParamDecorator(
  (_data: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<MemberRequest>().access,
);

export function sessionHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly db: Database,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (this.reflector.get(Public, context.getHandler())) return true;
    const request = context.switchToHttp().getRequest<MemberRequest>();
    const token = parseCookie(request.headers.cookie ?? "")["cuw-session"];
    if (!token) throw new UnauthorizedException();
    const session = await this.db.loginSession.findUnique({
      where: { tokenHash: sessionHash(token) },
      select: {
        expiresAt: true,
        enrollment: { select: { id: true, status: true, cohortId: true } },
      },
    });
    if (!session || session.expiresAt.getTime() <= Date.now())
      throw new UnauthorizedException();
    const { id, cohortId, status } = session.enrollment;
    if (status !== "approved") throw new ForbiddenException();
    request.access = { enrollmentId: id, cohortId };
    return true;
  }
}
