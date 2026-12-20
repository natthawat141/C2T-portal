import { staffInfo } from "../admin/policy.js";
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Module,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Database, DatabaseModule } from "../database/database.module.js";
import { registration, statusOf } from "../member/profile.js";
import { mask, OtpService } from "./otp.service.js";
import {
  Public,
  CurrentAccess,
  SessionScope,
  StaffNeeds,
  StaffId,
  issueSession,
  logout,
  type Access,
} from "./session.guard.js";

@Controller()
class AccessController {
  constructor(
    private readonly db: Database,
    private readonly otp: OtpService,
  ) {}
  @Public(true)
  @Post("auth/otp/request")
  @HttpCode(200)
  request(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    return this.otp.request("member", body, res);
  }
  @Public(true)
  @Post("auth/otp/verify")
  @HttpCode(200)
  async verify(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const contact = await this.otp.verify("member", body);
    if (!contact) return { ok: false, reason: "invalid_otp" };
    await logout(this.db, req, res, "member");
    const options = await this.db.enrollment.findMany({
      where: { member: { contact } },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      include: { member: true, cohort: true },
    });
    const enrollment =
      options.find((row) => row.status === "approved") ?? options[0];
    if (!enrollment) return { ok: true, status: "not_invited" };
    await issueSession(this.db, res, "member", enrollment.id);
    return { ok: true, ...statusOf(enrollment) };
  }
  @SessionScope("status")
  @Get("auth/access-status")
  async status(@CurrentAccess() access: Access) {
    return statusOf(await registration(this.db, access.enrollmentId));
  }
  @SessionScope("status")
  @Get("session")
  async session(@CurrentAccess() access: Access) {
    const row = await registration(this.db, access.enrollmentId);
    const contact = row.member.contact ?? "";
    return { ...statusOf(row), contact, contactMasked: mask(contact) };
  }
  @Public(true)
  @Delete("session")
  @HttpCode(204)
  clear(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return logout(this.db, req, res, "member");
  }
}

@SessionScope("admin")
@Controller("admin")
class StaffLoginController {
  constructor(
    private readonly db: Database,
    private readonly otp: OtpService,
  ) {}
  @Public(true)
  @Post("auth/otp/request")
  @HttpCode(200)
  request(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    return this.otp.request("admin", body, res);
  }
  @Public(true)
  @Post("auth/otp/verify")
  @HttpCode(200)
  async verify(
    @Body() body: unknown,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const contact = await this.otp.verify("admin", body);
    if (!contact) throw new UnauthorizedException();
    const admin = await this.db.administrator.findUnique({
      where: { contact },
    });
    if (!admin?.enabled) throw new ForbiddenException();
    await logout(this.db, req, res, "admin");
    await issueSession(this.db, res, "admin", admin.id);
    await this.db.staffAction.create({
      data: {
        administratorId: admin.id,
        cohortId: "system",
        action: "staff.login",
        entityId: admin.id,
      },
    });
    return staffInfo(this.db, admin.id);
  }
  @Get("session")
  @StaffNeeds("self")
  session(@StaffId() id: string) {
    return staffInfo(this.db, id);
  }
  @Public(true)
  @Delete("session")
  @HttpCode(204)
  clear(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return logout(this.db, req, res, "admin");
  }
}
@Module({
  imports: [DatabaseModule],
  controllers: [AccessController, StaffLoginController],
  providers: [OtpService],
})
export class AccessModule {}
