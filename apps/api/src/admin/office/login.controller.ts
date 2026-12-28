import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Post,
  Query,
  Req,
  Res,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { Database } from "../../database/database.module.js";
import { PortalLogin } from "./portal-login.js";
import { token, startSession } from "./office-session.js";

@Controller("office/auth")
export class LoginController {
  constructor(
    private readonly db: Database,
    private readonly login: PortalLogin,
  ) {}
  private active() {
    if (!this.login) throw new NotFoundException();
    return this.login;
  }

  @Post("admin/mfa")
  async mfa(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const exchange = await this.active().mfa(raw, req, res);
    return startSession(this.db, req, res, { exchange });
  }

  @Post("member/oauth")
  oauth(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    return this.active().oauth(raw, req, res, token(req));
  }

  @Get("member/callback")
  async callback(
    @Req() req: Request,
    @Res() res: Response,
    @Query() query: unknown,
  ) {
    res.setHeader("Referrer-Policy", "no-referrer");
    try {
      const exchange = await this.active().callback(query, req, res);
      await startSession(this.db, req, res, { exchange });
      res.redirect(303, "/home");
    } catch {
      res.redirect(303, "/login?authError=1");
    }
  }

  @Post("member/passkey/request")
  begin(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return this.active().passkey(req, res);
  }

  @Post("member/passkey/verify")
  async verify(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const exchange = await this.active().passkeyVerify(raw, req, res);
    return startSession(this.db, req, res, { exchange });
  }

  @Post("member/passkey/register")
  async register(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const exchange = await this.active().register(raw, req, res);
    return startSession(this.db, req, res, { exchange });
  }
}
