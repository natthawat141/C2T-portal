import {
  HttpException,
  Injectable,
  ServiceUnavailableException,
} from "@nestjs/common";
import { randomBytes, randomInt, createHmac } from "node:crypto";
import { z } from "zod";
import type { Response } from "express";
import { Database } from "../database/database.module.js";
import { parse, contactSchema } from "../validation.js";
const target = z.strictObject({ contact: contactSchema });
const challenge = target.extend({ code: z.string().regex(/^\d{6}$/) });
export function mask(value: string) {
  const [part, host] = value.split("@");
  return host ? part!.slice(0, 1) + "•••@" + host : "••••" + value.slice(-4);
}
type Scope = "member" | "admin" | "review-member" | `welcome:${string}`;

function otpSecret() {
  const key = process.env.C2T_OTP_SECRET;
  if (!key && process.env.NODE_ENV !== "production") return randomBytes(32);
  if (!key || Buffer.byteLength(key.trim()) < 32)
    throw new Error("C2T_OTP_SECRET requires at least 32 bytes");
  return Buffer.from(key);
}
@Injectable()
export class OtpService {
  private readonly secret = otpSecret();
  constructor(private readonly db: Database) {}
  private digest(key: string, code: string) {
    return createHmac("sha256", this.secret)
      .update(key + "|" + code)
      .digest("hex");
  }
  async request(scope: Scope, body: unknown, res: Response) {
    const { contact } = parse(target, body);
    const mode = process.env.C2T_OTP_DELIVERY;
    const invitation =
      scope.startsWith("welcome:") || scope === "review-member";
    const local =
      process.env.NODE_ENV === "development" &&
      (mode === "local" ||
        (invitation &&
          process.env.C2T_OFFICE_REVIEW === "local-only" &&
          !process.env.C2T_POSTGRES_URL));
    if (invitation && !local) throw new ServiceUnavailableException();
    const apiKey = process.env.C2T_RESEND_API_KEY;
    const from = process.env.C2T_OTP_FROM;
    if (!local && !(mode === "resend" && apiKey && from))
      throw new ServiceUnavailableException();
    if (!local && !contact.includes("@"))
      throw new HttpException("OTP_EMAIL_REQUIRED", 422);
    const eligible =
      local ||
      (scope === "admin" &&
        contact === process.env.C2T_FIRST_ROOT?.trim().toLowerCase() &&
        !(await this.db.administrator.count())) ||
      (scope === "admin"
        ? !!(await this.db.administrator.findFirst({
            where: { contact, enabled: true },
            select: { id: true },
          }))
        : !!(await this.db.enrollment.findFirst({
            where: { member: { contact } },
            select: { id: true },
          })));
    const key = scope + ":" + contact;
    const now = Date.now();
    const code = randomInt(0, 1000000).toString().padStart(6, "0");
    await this.db.$transaction(async (tx) => {
      await tx.otpChallenge.deleteMany({
        where: { expiresAt: { lte: new Date(now) } },
      });
      const last = await tx.otpChallenge.findUnique({ where: { key } });
      const wait = last
        ? 30 - Math.floor((now - last.createdAt.getTime()) / 1000)
        : 0;
      if (wait > 0) {
        res.setHeader("Retry-After", wait);
        throw new HttpException("Please wait", 429);
      }
      const data = {
        digest: this.digest(key, code),
        createdAt: new Date(now),
        expiresAt: new Date(now + 300000),
        attempts: 0,
      };
      await tx.otpChallenge.upsert({
        where: { key },
        create: { ...data, key },
        update: data,
      });
    });
    if (!local && eligible) {
      try {
        const response = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from,
            to: [contact],
            subject: "C2T verification code",
            text: `Your verification code is ${code}. It expires in 5 minutes.`,
          }),
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error("Delivery failed");
      } catch {
        await this.db.otpChallenge.deleteMany({
          where: { key, digest: this.digest(key, code) },
        });
        // Keep the public response generic, including when delivery fails.
        console.error("OTP delivery failed");
      }
    }
    return {
      contact,
      contactMasked: mask(contact),
      resendCooldownSeconds: 30,
      ...(local ? { localCode: code } : {}),
    };
  }
  async verify(scope: Scope, body: unknown) {
    const { contact, code } = parse(challenge, body);
    const key = scope + ":" + contact;
    // A successful challenge is single-use, even with two simultaneous requests.
    return this.db.$transaction(async (tx) => {
      const where = { key, attempts: { lt: 5 }, expiresAt: { gt: new Date() } };
      const consumed = await tx.otpChallenge.deleteMany({
        where: { ...where, digest: this.digest(key, code) },
      });
      if (consumed.count) return contact;
      await tx.otpChallenge.updateMany({
        where,
        data: { attempts: { increment: 1 } },
      });
      return null;
    });
  }
}
