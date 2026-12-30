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
import { manageInvitation } from "./invitations.js";
import { context } from "./office.controller.js";
import {
  type NamedAction,
  claimNamed,
  inspectWelcome,
  manageNamed,
  readNamed,
} from "./named-invitations.js";
import { localIssuer } from "./first-run.js";
import { token, startSession } from "./office-session.js";
import { PortalLogin } from "./portal-login.js";

const addByName = z.strictObject({
  name: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/[\p{L}\p{N}]/u)
    .refine(
      (s) => !/[@\p{Cc}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]|\d{7}/u.test(s),
    ),
});
const namedMutation = z.strictObject({ version: z.uuid() });
const email = contactSchema.pipe(z.email());
const issue = z.strictObject({ email, personal: z.literal(true) });
const link = z.strictObject({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
const request = link.extend({ email });
const verify = request.extend({
  language: z.enum(["en", "th", "zh"]).optional(),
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
  private named(
    req: Request,
    cohort: string,
    grant: string,
    input: NamedAction,
  ) {
    return this.db.$transaction(
      async (tx) => {
        await lockOfficeWrites(tx);
        const { c } = await context(tx, req, cohort, grant);
        return manageNamed(c, this.mode, input);
      },
      { timeout: 30000, maxWait: 8000 },
    );
  }
  @Get("cohorts/:cohort/named-invitations")
  listNamed(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.manage(req, cohort, grant, "", "list");
  }
  @Get("cohorts/:cohort/named-invitations/waiting")
  waiting(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
  ) {
    return this.manage(req, cohort, grant, "", "waiting");
  }
  @Get("cohorts/:cohort/named-invitations/:id/review/:version")
  reviewNamed(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("id") id: string,
    @Param("version") version: string,
  ) {
    return this.manage(
      req,
      cohort,
      grant,
      parse(z.uuid(), id),
      "review",
      parse(z.uuid(), version),
    );
  }
  @Post("cohorts/:cohort/named-invitations")
  createNamed(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Body() raw: unknown,
  ) {
    return this.named(req, cohort, grant, {
      action: "create",
      ...parse(addByName, raw),
    });
  }
  @Post("cohorts/:cohort/named-invitations/:id/:action")
  changeNamed(
    @Req() req: Request,
    @Param("cohort") cohort: string,
    @Headers("x-office-grant") grant: string,
    @Param("id") id: string,
    @Param("action") action: string,
    @Body() raw: unknown,
  ) {
    return this.named(req, cohort, grant, {
      action: parse(z.enum(["approve", "reissue", "revoke"]), action),
      id: parse(z.uuid(), id),
      ...parse(namedMutation, raw),
    });
  }
  private manage(
    req: Request,
    cohort: string,
    grant: string,
    id: string,
    action:
      "read" | "revoke" | "list" | "waiting" | "review" | { email: string },
    version?: string,
  ) {
    return this.db.$transaction(async (tx) => {
      if (action === "revoke" || typeof action === "object")
        await lockOfficeWrites(tx);
      const identity = await resolveIdentity(tx, token(req));
      check(identity.staff);
      const session = await workSession(
        tx,
        await Facts.load(tx, "system"),
        identity,
      );
      const actor = chooseScope(session, cohort, grant);
      if (action === "review")
        return readNamed(tx, actor, false, { id, version: version ?? "" });
      if (action === "list" || action === "waiting")
        return readNamed(tx, actor, action === "waiting");
      return manageInvitation(tx, actor, id, this.mode, action);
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
    return (await inspectWelcome(this.db, this.mode, parse(link, raw).token))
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
    const { digest, signup, named } = await inspectWelcome(
      this.db,
      this.mode,
      token,
      email,
    );
    if (this.login)
      return this.login.requestInvitation(
        req,
        res,
        email,
        digest,
        signup,
        named,
      );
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
    const { digest, named } = await inspectWelcome(
      this.db,
      mode,
      input.token,
      email,
    );
    const welcome = { digest, email, mode, phone };
    const exchange = await this.login?.verifyInvitation(
      req,
      res,
      email,
      digest,
      code,
    );
    if (
      !this.login &&
      !(await this.otp.verify(`welcome:${digest}`, { contact: email, code }))
    )
      throw new UnauthorizedException();
    if (named) {
      return this.db.$transaction(
        async (tx) => {
          await lockOfficeWrites(tx);
          return claimNamed(
            tx,
            welcome,
            input.language ?? "en",
            exchange?.identity,
          );
        },
        { timeout: 30000, maxWait: 8000 },
      );
    }
    return startSession(this.db, req, res, { welcome, exchange });
  }
}
