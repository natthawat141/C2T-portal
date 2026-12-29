import { HttpException, UnauthorizedException } from "@nestjs/common";
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  randomBytes,
} from "node:crypto";
import { parseCookie } from "cookie";
import type { Request, Response } from "express";
import type { Database } from "../database/database.module.js";
import type { LoginTarget, Scope } from "../admin/office/identity.js";

export type Stage = "otp" | "mfa" | "oauth" | "passkey" | "register";
export interface Attempt {
  stage: Stage;
  scope: Scope;
  issuer: string;
  contact?: string;
  target?: LoginTarget;
  state?: string;
  enrolled?: boolean;
  expiry?: number;
  nonce?: string;
  prior?: string;
}
const cookie = "__Secure-c2t-attempt";
const options = {
  httpOnly: true,
  secure: true,
  path: "/api/v1/office",
  sameSite: "strict" as const,
};
const ttl = 300_000;
const random = () => randomBytes(32).toString("base64url");
const reject = (): never => {
  throw new UnauthorizedException();
};

export class LoginAttempts {
  constructor(
    private readonly db: Database,
    private readonly secret: Buffer,
  ) {}
  private hash(key: string) {
    return createHmac("sha256", this.secret).update(key).digest("hex");
  }
  private browser(req: Request) {
    return parseCookie(req.headers.cookie ?? "")[cookie] ?? "";
  }
  private slot(browser: string, contact?: string) {
    // A resend, even from another browser or scope, retires the previous OTP.
    return contact
      ? "id:otp:" + this.hash(contact)
      : "id:flow:" + this.hash(browser);
  }
  private binding(key: string, browser: string) {
    // Flow keys already include a MAC of the browser nonce. This lets the
    // expiry job release an abandoned exchange without storing the cookie.
    return Buffer.from(key.startsWith("id:flow:") ? key : key + "|" + browser);
  }
  private seal(key: string, browser: string, value: Attempt) {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.secret, iv);
    cipher.setAAD(this.binding(key, browser));
    const data = Buffer.concat([
      cipher.update(JSON.stringify(value)),
      cipher.final(),
    ]);
    return Buffer.concat([iv, cipher.getAuthTag(), data]).toString("base64url");
  }
  private open(key: string, browser: string, encrypted: string): Attempt {
    try {
      const data = Buffer.from(encrypted, "base64url");
      const cipher = createDecipheriv(
        "aes-256-gcm",
        this.secret,
        data.subarray(0, 12),
      );
      cipher.setAAD(this.binding(key, browser));
      cipher.setAuthTag(data.subarray(12, 28));
      return JSON.parse(
        Buffer.concat([
          cipher.update(data.subarray(28)),
          cipher.final(),
        ]).toString("utf8"),
      );
    } catch {
      return reject();
    }
  }

  async limit(
    req: Request,
    res: Response,
    contact?: string,
    bucket: "send" | "verify" | "welcome" = "send",
    invitation?: string,
  ) {
    const now = new Date();
    const ip = req.ip ?? req.socket.remoteAddress ?? "unknown";
    // Shared, bounded buckets for all workers. Allow for an entire class on one NAT.
    const wait = await this.db.$transaction(async (tx) => {
      const limits: [string, number, number][] = [
        [bucket + ":" + ip, bucket === "send" ? 200 : 600, 60],
      ];
      // Recipients choose their address, so bound delivery even across different inboxes and networks.
      if (invitation) limits.push(["invite:" + invitation, 6, 3600]);
      if (contact)
        limits.push(
          ["address:" + contact, 1, 60],
          ["hour:" + contact, 6, 3600],
        );
      await tx.otpChallenge.deleteMany({
        where: {
          expiresAt: { lte: now },
          OR: [
            { key: { startsWith: "id:rate:" } },
            { key: { startsWith: "id:otp:" } },
          ],
        },
      });
      for (const [label, max, seconds] of limits) {
        const key = "id:rate:" + this.hash(label);
        const row = await tx.otpChallenge.upsert({
          where: { key },
          create: {
            key,
            digest: "rate",
            attempts: 1,
            createdAt: now,
            expiresAt: new Date(now.getTime() + seconds * 1000),
          },
          update: { attempts: { increment: 1 } },
        });
        if (row.attempts > max)
          return Math.max(
            1,
            Math.ceil((row.expiresAt.getTime() - Date.now()) / 1000),
          );
      }
      return 0;
    });
    if (wait) {
      res.setHeader("Retry-After", String(wait));
      throw new HttpException("Please wait", 429);
    }
  }

  async issue(res: Response, attempt: Attempt) {
    const browser = random();
    const key = this.slot(
      browser,
      attempt.stage === "otp" ? attempt.contact : undefined,
    );
    const createdAt = new Date();
    const expiresAt = new Date(
      Math.min(createdAt.getTime() + ttl, attempt.expiry ?? Infinity),
    );
    if (expiresAt <= createdAt) return reject();
    const data = {
      createdAt,
      expiresAt,
      attempts: 0,
      digest: this.seal(key, browser, attempt),
    };
    await this.db.otpChallenge.upsert({
      where: { key },
      create: { key, ...data },
      update: data,
    });
    res.cookie(cookie, browser, {
      ...options,
      maxAge: expiresAt.getTime() - createdAt.getTime(),
      sameSite: attempt.stage === "oauth" ? "lax" : "strict",
    });
  }

  // Atomically reserve before any network work. A concurrent verification
  // cannot see a usable challenge. Never hold a row lock over a network call.
  async use<T>(
    req: Request,
    res: Response,
    scope: Scope,
    stage: Stage,
    contact: string | undefined,
    run: (a: Attempt) => Promise<T>,
    cancel: (a: Attempt) => Promise<void>,
  ) {
    await this.limit(req, res, undefined, "verify");
    const browser = this.browser(req);
    if (!browser) return reject();
    const key = this.slot(browser, contact);
    const row = await this.db.otpChallenge.findUnique({ where: { key } });
    if (!row || row.expiresAt <= new Date() || row.attempts >= 5)
      return reject();
    const attempt = this.open(key, browser, row.digest);
    if (
      attempt.scope !== scope ||
      attempt.stage !== stage ||
      (stage === "otp" && attempt.contact !== contact)
    )
      return reject();
    const reservation = random();
    const taken = await this.db.otpChallenge.updateMany({
      where: {
        key,
        digest: row.digest,
        expiresAt: { gt: new Date() },
        attempts: { lt: 5 },
      },
      data: { digest: reservation, attempts: { increment: 1 } },
    });
    if (!taken.count) return reject();
    const locked = { key, digest: reservation };
    let value: T;
    try {
      value = await run(attempt);
    } catch (error) {
      const retry =
        (stage === "otp" || stage === "mfa") &&
        row.attempts < 4 &&
        row.expiresAt > new Date();
      if (retry)
        await this.db.otpChallenge.updateMany({
          where: locked,
          data: { digest: row.digest },
        });
      else {
        await this.db.otpChallenge.deleteMany({ where: locked });
        await cancel(attempt);
        this.clear(res);
      }
      throw error;
    }
    const consumed = await this.db.otpChallenge.deleteMany({
      where: { ...locked, expiresAt: { gt: new Date() } },
    });
    if (!consumed.count) {
      await cancel(attempt);
      return reject();
    }
    this.clear(res);
    return value;
  }

  async sweep(cancel: (a: Attempt) => Promise<void>) {
    const expired = await this.db.otpChallenge.findMany({
      where: {
        key: { startsWith: "id:flow:" },
        expiresAt: { lte: new Date() },
      },
      select: { key: true, digest: true },
      orderBy: { expiresAt: "asc" },
      take: 12,
    });
    await Promise.all(
      expired.map(async (row) => {
        if (!(await this.db.otpChallenge.deleteMany({ where: row })).count)
          return;
        try {
          await cancel(this.open(row.key, "", row.digest));
        } catch {
          /* Key rotated or interrupted redemption. */
        }
      }),
    );
  }

  async abandon(
    req: Request,
    res: Response,
    cancel: (a: Attempt) => Promise<void>,
  ) {
    const browser = this.browser(req);
    if (!browser) return;
    this.clear(res);
    const key = this.slot(browser);
    const row = await this.db.otpChallenge.findUnique({ where: { key } });
    if (
      row &&
      (
        await this.db.otpChallenge.deleteMany({
          where: { key, digest: row.digest },
        })
      ).count
    ) {
      try {
        await cancel(this.open(key, browser, row.digest));
      } catch {
        /* Already being redeemed or key rotated. */
      }
    }
  }
  private clear(res: Response) {
    res.clearCookie(cookie, options);
  }
}
