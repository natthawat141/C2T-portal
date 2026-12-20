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
type Scope = "member" | "admin";

@Injectable()
export class OtpService {
  private readonly secret = randomBytes(32);
  constructor(private readonly db: Database) {}
  private digest(key: string, code: string) {
    return createHmac("sha256", this.secret)
      .update(key + "|" + code)
      .digest("hex");
  }
  async request(scope: Scope, body: unknown, res: Response) {
    const { contact } = parse(target, body);
    // Only the explicitly selected, loopback development profile delivers a code inline.
    if (
      process.env.NODE_ENV !== "development" ||
      process.env.C2T_OTP_DELIVERY !== "local"
    )
      throw new ServiceUnavailableException();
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
    return {
      contact,
      contactMasked: mask(contact),
      resendCooldownSeconds: 30,
      localCode: code,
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
