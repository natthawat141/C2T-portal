import {
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";
import type { Tx } from "../policy.js";
import { parse } from "../../validation.js";

// Future adapters validate credentials with their provider SDK, including issuer,
// audience, signature and expiry. No client-provided user IDs or role claims.
export const STAFF_VERIFIER = Symbol("office.staff-verifier");
export interface StaffVerifier {
  readonly issuer: string;
  verify(
    credential: string,
  ): Promise<{ subject: string; issuer: string; expiresAt: Date }>;
}
const exchange = z
  .object({ credential: z.string().min(1).max(16384) })
  .strict();
export function reviewEnabled() {
  return (
    !process.env.C2T_POSTGRES_URL &&
    process.env.C2T_OFFICE_REVIEW === "local-only" &&
    process.env.NODE_ENV === "development"
  );
}
export function requireReview() {
  if (!reviewEnabled()) throw new ForbiddenException("ปิดการเลือกบัญชีสาธิต");
}
export async function verifyStaff(
  provider: StaffVerifier | undefined,
  body: unknown,
) {
  if (!provider)
    throw new ServiceUnavailableException("ยังไม่ได้ตั้งค่าผู้ให้บริการยืนยันตัวตนเจ้าหน้าที่");
  const { credential } = parse(exchange, body);
  try {
    const { issuer, subject, expiresAt } = await provider.verify(credential);
    if (
      issuer &&
      issuer === provider.issuer &&
      typeof subject === "string" &&
      subject.trim() &&
      expiresAt.getTime() > Date.now()
    )
      return { issuer, subject, expiresAt };
  } catch {
    /* Provider error messages may contain private data. */
  }
  throw new UnauthorizedException("ตรวจสอบบัญชีเจ้าหน้าที่ไม่สำเร็จ");
}
export async function staffAccount(
  tx: Tx,
  identity: { issuer: string; subject: string },
) {
  const { issuer, subject } = identity;
  const row = await tx.staffIdentity.findUnique({
    where: { issuer_subject: { issuer, subject } },
    select: { administrator: { select: { id: true, enabled: true } } },
  });
  if (!row?.administrator.enabled)
    throw new ForbiddenException("ยังไม่ได้ผูกบัญชีเจ้าหน้าที่ หรือบัญชีถูกพัก");
  return row.administrator.id;
}
