import {
  Body,
  Controller,
  Get,
  Headers,
  Optional,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from "@nestjs/common";
import type { Request, Response } from "express";
import { z } from "zod";
import { OtpService } from "../../access/otp.service.js";
import { Database } from "../../database/database.module.js";
import { contactSchema, parse } from "../../validation.js";
import { chooseScope, resolveIdentity, workSession } from "./access.js";
import { check, Facts, lockOfficeWrites } from "./facts.js";
import { inspectInvitation, manageInvitation } from "./invitations.js";
import { localIssuer } from "./first-run.js";
import { token, startSession } from "./office-session.js";
import { PortalLogin } from "./portal-login.js";

const email = contactSchema.pipe(z.email());
const issue = z.strictObject({ email, personal: z.literal(true) });
const link = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const request = link.extend({ email });
const verify = request.extend({
  code: z.string().regex(/^\d{6}$/),
  phone: z
    .string()
    .max(32)
    .transform((s) => s.replace(/[ ()-]/g, ""))
    .pipe(z.string().regex(/^(?:\d{10}|\+[1-9]\d{7,14})$/))
    .optional(),
});

@Controller("office")
export class InvitationsController {
  constructor(
    private readonly db: Database,
    private readonly otp: OtpService,
    @Optional() private readonly login?: PortalLogin,
  ) {}
  private get mode() {
    return this.login?.invitationMode ?? { issuer: localIssuer, signup: true };
  }
  private manage(
    req: Request,
    cohort: string,
    grant: string,
    id: string,
    action: "read" | "revoke" | { email: string },
  ) {
    return this.db.$transaction(async (tx) => {
      if (action !== "read") await lockOfficeWrites(tx);
      const identity = await resolveIdentity(tx, token(req));
      check(identity.staff);
      const session = await workSession(
        tx,
        await Facts.load(tx, "system"),
        identity,
      );
      return manageInvitation(
        tx,
        chooseScope(session, cohort, grant),
        id,
        this.mode,
        action,
      );
    });
  }
  @Get("cohorts/:cohort/invitations/:id")
  status(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("id") id: string,
  ) {
    return this.manage(req, cohort, grant, id, "read");
  }
  @Post("cohorts/:cohort/invitations/:id")
  issue(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("id") id: string,
    @Body() raw: unknown,
  ) {
    return this.manage(req, cohort, grant, id, parse(issue, raw));
  }
  @Post("cohorts/:cohort/invitations/:id/revoke")
  revoke(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("id") id: string,
    @Body() raw: unknown,
  ) {
    parse(z.strictObject({}), raw);
    return this.manage(req, cohort, grant, id, "revoke");
  }
  @Post("welcome/preview")
  async preview(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    await this.login?.limitInvitation(req, res);
    return (await inspectInvitation(this.db, this.mode, parse(link, raw).token))
      .preview;
  }
  @Post("welcome/request")
  async code(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const { token, email } = parse(request, raw);
    await this.login?.limitInvitation(req, res);
    const { digest, signup } = await inspectInvitation(
      this.db,
      this.mode,
      token,
      email,
    );
    if (this.login)
      return this.login.requestInvitation(req, res, email, digest, signup);
    const { localCode, resendCooldownSeconds } = await this.otp.request(
      `welcome:${digest}`,
      { contact: email },
      res,
    );
    return { localCode, resendCooldownSeconds };
  }
  @Post("welcome/verify")
  async verify(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
    @Body() raw: unknown,
  ) {
    const input = parse(verify, raw);
    await this.login?.limitInvitation(req, res);
    const { email, code, phone } = input;
    const mode = this.mode;
    const { digest } = await inspectInvitation(
      this.db,
      mode,
      input.token,
      email,
    );
    const welcome = { digest, email, mode, phone };
    if (this.login) {
      const exchange = await this.login.verifyInvitation(
        req,
        res,
        email,
        digest,
        code,
      );
      return startSession(this.db, req, res, { welcome, exchange });
    }
    if (!(await this.otp.verify(`welcome:${digest}`, { contact: email, code })))
      throw new UnauthorizedException();
    return startSession(this.db, req, res, { welcome });
  }
}
