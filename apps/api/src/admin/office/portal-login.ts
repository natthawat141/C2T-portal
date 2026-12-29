import {
  HttpException,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { setTimeout as delay } from "node:timers/promises";
import { randomBytes } from "node:crypto";
import type { Request, Response } from "express";
import { z } from "zod";
import type { Database } from "../../database/database.module.js";
import { parse, contactSchema } from "../../validation.js";
import type { LoginConfig } from "../../access/login-config.js";
import type {
  IdentityProvider,
  Proof,
} from "../../access/identity-provider.js";
import { LoginAttempts, type Attempt } from "../../access/login-attempts.js";
import {
  type Exchange,
  type Scope,
  loginTarget,
  currentTarget,
  inWindow,
  verifyEvidence,
} from "./identity.js";

const requestBody = z.strictObject({ contact: contactSchema });
const digits = z.string().regex(/^\d{6}$/);
const otp = requestBody.extend({
  code: digits,
  registerPasskey: z.literal(true).optional(),
});
const credential = z.strictObject({
  credential: z.record(z.string(), z.unknown()),
});
function denied(): never {
  throw new UnauthorizedException();
}

export class PortalLogin {
  private readonly logger = new Logger(PortalLogin.name);
  private readonly attempts: LoginAttempts;
  readonly flags;
  constructor(
    private db: Database,
    private provider: IdentityProvider,
    private config: LoginConfig,
  ) {
    this.attempts = new LoginAttempts(db, config.encryptionKey);
    this.flags = config.flags;
  }
  private cancel = async (a: Attempt) => {
    if (a.state && (a.stage === "mfa" || a.stage === "register"))
      await this.provider
        .cancel?.(a.state)
        .catch(() =>
          this.logger.warn({ event: "login.exchange_cleanup_failed" }),
        );
  };
  sweep() {
    return this.attempts.sweep(this.cancel);
  }
  async abandon(req: Request, res: Response) {
    await this.attempts.abandon(req, res, this.cancel);
  }
  async request(scope: Scope, raw: unknown, req: Request, res: Response) {
    const { contact } = parse(requestBody, raw);
    if (
      !contact.includes("@") &&
      !(
        this.flags.sms &&
        scope === "member" &&
        /^\+[1-9]\d{7,14}$/.test(contact)
      )
    )
      throw new HttpException("OTP_EMAIL_REQUIRED", 422);
    await this.attempts.limit(req, res, contact);
    await this.abandon(req, res);
    const issuer = this.provider.issuer;
    const started = Date.now();
    let target = await loginTarget(this.db, issuer, scope, contact);
    if (target) {
      try {
        await this.provider.send(contact);
      } catch (error) {
        target = undefined;
        // Provider throttling is account-specific. Only our shared limiter
        // can safely expose a public 429, including for unknown addresses.
        this.logger.warn({
          event:
            error instanceof HttpException && error.getStatus() === 429
              ? "login.provider_throttled"
              : "login.delivery_failed",
        });
      }
    }
    // Reduce the observable difference for quick address lookups.
    await delay(Math.max(1, 600 - (Date.now() - started)));
    await this.attempts.issue(res, {
      stage: "otp",
      scope,
      issuer,
      contact,
      target,
    });
    return { resendCooldownSeconds: this.flags.cooldownSeconds };
  }

  limitInvitation(req: Request, res: Response) {
    // Bound lookups, including mismatched emails that never request an OTP.
    return this.attempts.limit(req, res, undefined, "welcome");
  }
  get invitationMode() {
    return { issuer: this.provider.issuer, signup: this.config.inviteSignup };
  }
  async requestInvitation(
    req: Request,
    res: Response,
    contact: string,
    digest: string,
    signup: boolean,
    named: boolean,
  ) {
    if (signup && !this.config.inviteSignup) denied();
    await this.attempts.limit(
      req,
      res,
      contact,
      "send",
      named ? digest : undefined,
    );
    await this.abandon(req, res);
    try {
      await this.provider.send(contact, signup);
    } catch (error) {
      if (error instanceof HttpException && error.getStatus() === 429)
        throw error;
      throw new HttpException("Invitation delivery unavailable", 503);
    }
    await this.attempts.issue(res, {
      stage: "otp",
      scope: "member",
      issuer: this.provider.issuer,
      contact,
      nonce: digest,
    });
    return { resendCooldownSeconds: this.flags.cooldownSeconds };
  }
  async verifyInvitation(
    req: Request,
    res: Response,
    contact: string,
    digest: string,
    code: string,
  ) {
    return this.attempts.use(
      req,
      res,
      "member",
      "otp",
      contact,
      async (a) => {
        this.assertAttempt(a);
        if (a.nonce !== digest || a.target) denied();
        const proof = await this.provider.verify(contact, code);
        try {
          verifyEvidence(proof.identity, this.provider.issuer);
          if (proof.identity.email?.trim().toLowerCase() !== contact) denied();
          return { scope: "member" as const, identity: proof.identity };
        } finally {
          await this.close(proof);
        }
      },
      this.cancel,
    );
  }

  private assertAttempt(a: Attempt) {
    if (a.issuer !== this.provider.issuer) denied();
  }

  private async close(proof: Proof) {
    await this.provider
      .close(proof)
      .catch(() =>
        this.logger.warn({ event: "login.exchange_cleanup_failed" }),
      );
  }
  async verify(scope: Scope, raw: unknown, req: Request, res: Response) {
    const { contact, code, registerPasskey } = parse(otp, raw);
    if (
      registerPasskey &&
      (scope !== "member" ||
        !this.flags.passkey ||
        !this.provider.beginPasskeyRegistration)
    )
      throw new NotFoundException();
    let proof: Proof | undefined;
    try {
      const result = await this.attempts.use(
        req,
        res,
        scope,
        "otp",
        contact,
        async (a) => {
          this.assertAttempt(a);
          if (!a.target) denied();
          proof = await this.provider.verify(contact, code);
          const identity = proof.identity;
          verifyEvidence(identity, this.provider.issuer, contact, a.target);
          const exchange: Exchange = {
            identity,
            contact,
            target: a.target,
            scope,
          };
          const fresh = await currentTarget(this.db, exchange);
          return {
            exchange,
            proof,
            attempt: a,
            allowEnroll:
              inWindow(fresh.enrollUntil) &&
              a.target.enrollUntil === fresh.enrollUntil,
          };
        },
        this.cancel,
      );
      const expiry = result.proof.identity.expiresAt.getTime();
      if (scope === "admin") {
        const { state, enrollment } = await this.provider.beginMfa(
          result.proof,
          result.allowEnroll,
        );
        if (enrollment && !result.allowEnroll) denied();
        await this.attempts.issue(res, {
          ...result.attempt,
          stage: "mfa",
          state,
          expiry,
          enrolled: !!enrollment,
        });
        proof = undefined;
        return {
          mfaRequired: true as const,
          ...(enrollment ? { enrollment } : {}),
        };
      }
      if (registerPasskey) {
        const { options, state } = await this.provider
          .beginPasskeyRegistration!(result.proof);
        await this.attempts.issue(res, {
          ...result.attempt,
          stage: "register",
          state,
          expiry,
        });
        proof = undefined;
        return { registerPasskey: true as const, options };
      }
      return result.exchange;
    } finally {
      if (proof) await this.close(proof);
    }
  }

  async mfa(raw: unknown, req: Request, res: Response): Promise<Exchange> {
    const { code } = parse(z.strictObject({ code: digits }), raw);
    return this.attempts.use(
      req,
      res,
      "admin",
      "mfa",
      undefined,
      async (a) => {
        this.assertAttempt(a);
        if (!a.state || !a.contact || !a.target) denied();
        const fresh = await loginTarget(this.db, a.issuer, "admin", a.contact);
        if (
          !fresh ||
          fresh.owner !== a.target.owner ||
          fresh.subject !== a.target.subject ||
          (a.enrolled &&
            (!inWindow(fresh.enrollUntil) ||
              fresh.enrollUntil !== a.target.enrollUntil))
        )
          throw new HttpException("Forbidden", 403);
        const verified = await this.provider.finishMfa(a.state, code);
        try {
          const identity = verified.identity;
          verifyEvidence(identity, a.issuer, a.contact, a.target);
          if (identity.assurance !== 2) denied();
          identity.expiresAt = new Date(
            Math.min(a.expiry!, identity.expiresAt.getTime()),
          );
          return {
            scope: "admin" as const,
            identity,
            contact: a.contact,
            target: a.target,
            enrolled: a.enrolled,
          };
        } finally {
          await this.close(verified);
        }
      },
      this.cancel,
    );
  }

  async oauth(raw: unknown, req: Request, res: Response, prior: string) {
    const { provider } = parse(
      z.strictObject({ provider: z.enum(["google", "apple"]) }),
      raw,
    );
    if (!this.flags[provider] || !this.provider.beginOAuth)
      throw new NotFoundException();
    await this.attempts.limit(req, res);
    await this.abandon(req, res);
    const nonce = randomBytes(24).toString("hex");
    const redirect = new URL(
      "/api/v1/office/auth/member/callback",
      this.config.origin,
    );
    redirect.searchParams.set("nonce", nonce);
    const { url, state } = await this.provider.beginOAuth(
      provider,
      redirect.href,
    );
    await this.attempts.issue(res, {
      stage: "oauth",
      scope: "member",
      state,
      nonce,
      issuer: this.provider.issuer,
      prior,
    });
    return { url };
  }
  async callback(query: unknown, req: Request, res: Response) {
    const { code, nonce } = parse(
      z.object({
        code: z.string().min(1).max(2048),
        nonce: z.string().length(48),
      }),
      query,
    );
    return this.attempts.use(
      req,
      res,
      "member",
      "oauth",
      undefined,
      async (a) => {
        this.assertAttempt(a);
        if (a.nonce !== nonce || !a.state || !this.provider.finishOAuth)
          denied();
        const proof = await this.provider.finishOAuth(a.state, code);
        try {
          verifyEvidence(proof.identity, a.issuer);
          return {
            identity: proof.identity,
            scope: "member" as const,
            prior: a.prior,
          };
        } finally {
          await this.close(proof);
        }
      },
      this.cancel,
    );
  }

  async passkey(req: Request, res: Response) {
    if (!this.flags.passkey || !this.provider.beginPasskey)
      throw new NotFoundException();
    await this.attempts.limit(req, res);
    await this.abandon(req, res);
    const { options, state } = await this.provider.beginPasskey();
    await this.attempts.issue(res, {
      stage: "passkey",
      scope: "member",
      state,
      issuer: this.provider.issuer,
    });
    return { options };
  }
  async passkeyVerify(
    raw: unknown,
    req: Request,
    res: Response,
  ): Promise<Exchange> {
    const body = parse(credential, raw);
    return this.attempts.use(
      req,
      res,
      "member",
      "passkey",
      undefined,
      async (a) => {
        this.assertAttempt(a);
        if (!a.state || !this.flags.passkey || !this.provider.finishPasskey)
          denied();
        const proof = await this.provider.finishPasskey(
          a.state,
          body.credential,
        );
        try {
          verifyEvidence(proof.identity, a.issuer);
          return { identity: proof.identity, scope: "member" as const };
        } finally {
          await this.close(proof);
        }
      },
      this.cancel,
    );
  }
  async register(raw: unknown, req: Request, res: Response): Promise<Exchange> {
    const body = parse(
      z.union([credential, z.strictObject({ skip: z.literal(true) })]),
      raw,
    );
    return this.attempts.use(
      req,
      res,
      "member",
      "register",
      undefined,
      async (a) => {
        this.assertAttempt(a);
        if (
          !a.state ||
          !a.contact ||
          !a.expiry ||
          !a.target ||
          !this.flags.passkey ||
          !this.provider.finishPasskeyRegistration
        )
          denied();
        // The first factor has already been verified and is sealed to this
        // browser. Skipping an optional passkey only completes that same login.
        const step: Exchange = {
          identity: {
            issuer: a.issuer,
            subject: a.target.subject,
            expiresAt: new Date(a.expiry),
            assurance: 1,
            ...(a.contact.includes("@")
              ? { email: a.contact }
              : { phone: a.contact }),
          },
          scope: "member",
          contact: a.contact,
          target: a.target,
        };
        await currentTarget(this.db, step);
        if ("skip" in body) await this.cancel(a);
        else
          await this.provider.finishPasskeyRegistration(
            a.state,
            body.credential,
          );
        return step;
      },
      this.cancel,
    );
  }
}
