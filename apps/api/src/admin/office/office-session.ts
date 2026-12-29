import { sessionNamespace } from "../../access/login-config.js";
import { UnauthorizedException } from "@nestjs/common";
import { randomBytes, createHash } from "node:crypto";
import type { Request, Response } from "express";
import { parseCookie } from "cookie";
import type { Database } from "../../database/database.module.js";
import { portalDb } from "../../database/postgres.js";
import type { Tx } from "../policy.js";
import { activateInvitation, type WelcomeProof } from "./invitations.js";
import { portalAccount } from "./first-run.js";
import { staffAccount, reviewEnabled, type verifyStaff } from "./staff-auth.js";
import { type Exchange, exchangeAccount } from "./identity.js";
import { Facts, now, assert, found, lockOfficeWrites } from "./facts.js";
import { workSession } from "./access.js";

const cookie = (req: Request) => {
  if (
    portalDb() &&
    !process.env.C2T_AUTH_PROVIDER &&
    process.env.NODE_ENV !== "production"
  )
    return "c2t-development";
  if (!reviewEnabled()) return "__Secure-c2t-office";
  const suffix = req.get("x-office-review-tab");
  assert(!suffix || /^[a-f0-9]{20}$/.test(suffix), "เปิดหน้าสาธิตใหม่เพื่อตรวจบัญชี");
  return "c2t-office-review" + (suffix ? "-" + suffix : "");
};
const options = () => ({
  httpOnly: true,
  secure:
    !!process.env.C2T_AUTH_PROVIDER ||
    (!reviewEnabled() &&
      (!portalDb() || process.env.NODE_ENV === "production")),
  path: "/api/v1/office",
  sameSite: "strict" as const,
});
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
// Namespace managed cookies by deployment so switching projects cannot
// reactivate an old grant even if a retired mapping still exists.
function tokenHash(value: string) {
  return digest(
    process.env.C2T_AUTH_PROVIDER ? sessionNamespace() + "|" + value : value,
  );
}
export const token = (r: Request) =>
  tokenHash(parseCookie(r.headers.cookie ?? "")[cookie(r)] ?? "");
export async function expire(tx: Tx, r: Request, previous?: string) {
  const tokenHash = previous ? { in: [token(r), previous] } : token(r);
  await tx.adminSession.deleteMany({ where: { tokenHash } });
  await tx.loginSession.deleteMany({ where: { tokenHash } });
}

export async function logout(db: Database, req: Request, res: Response) {
  await expire(db, req);
  res.clearCookie(cookie(req), options());
  return { ok: true };
}
export async function startSession(
  db: Database,
  req: Request,
  res: Response,
  entry:
    | { contact: string; scope: "admin" | "member" }
    | { exchange: Exchange & { prior?: string } }
    | { welcome: WelcomeProof; exchange?: Exchange }
    | { review: { id: string; role: string } }
    | { verified: Awaited<ReturnType<typeof verifyStaff>> },
) {
  const value = randomBytes(32).toString("base64url");
  const limit = 8 * 60 * 60 * 1000;
  const step: (Exchange & { prior?: string }) | undefined =
    "exchange" in entry ? entry.exchange : undefined;
  if (!!process.env.C2T_AUTH_PROVIDER !== !!step)
    throw new UnauthorizedException();
  const validUntil =
    step?.identity.expiresAt ??
    ("verified" in entry ? entry.verified.expiresAt : undefined);
  const expiresAt = new Date(
    Math.min(Date.now() + limit, validUntil?.getTime() ?? Infinity),
  );
  if (!(expiresAt > new Date())) throw new UnauthorizedException();
  const session = {
    tokenHash: tokenHash(value),
    expiresAt,
    ...(step
      ? {
          authIssuer: step.identity.issuer,
          authSubject: step.identity.subject,
          assurance: step.identity.assurance,
        }
      : {}),
  };
  const data = await db.$transaction(
    async (tx) => {
      await lockOfficeWrites(tx);
      const portal =
        "welcome" in entry
          ? await activateInvitation(tx, entry.welcome, step?.identity)
          : step
            ? await exchangeAccount(tx, step)
            : "contact" in entry
              ? await portalAccount(tx, entry.contact, entry.scope)
              : undefined;
      await expire(tx, req, step?.prior);
      const sys = await Facts.load(tx, "system");
      const member =
        portal?.member ?? ("review" in entry && entry.review.role === "M");
      const id =
        "review" in entry
          ? entry.review.id
          : "verified" in entry
            ? await staffAccount(tx, entry.verified)
            : portal!.id;
      let setupProfile = false;
      if (member) {
        const e = found(
          await tx.enrollment.findFirst({ where: { id, status: "approved" } }),
        );
        await tx.loginSession.create({
          data: { ...session, enrollmentId: e.id },
        });
        const f = await Facts.load(tx, e.cohortId);
        if (!("review" in entry) && f.get<boolean>("setupProfile", e.id)) {
          setupProfile = true;
          f.remove("setupProfile", e.id);
        }
        f.set("person", e.id, {
          ...f.get<object>("person", e.id),
          activated: true,
          lastSeen: now(),
        });
        await f.save(tx, false);
      } else
        await tx.adminSession.create({
          data: { ...session, administratorId: id },
        });
      const login = await workSession(
        tx,
        sys,
        member ? { enrollment: id } : { staff: id },
      );
      if (!member)
        await tx.staffAction.create({
          data: {
            administratorId: id,
            cohortId: login.contexts[0]!.cohort,
            action: "staff.enter",
            entityId: id,
            permission: login.contexts[0]!.role,
          },
        });
      return {
        ...login,
        ...(setupProfile ? { setupProfile } : {}),
        review: "review" in entry || reviewEnabled(),
      };
    },
    { timeout: 30000, maxWait: 8000 },
  );
  const maxAge = expiresAt.getTime() - Date.now();
  if (maxAge <= 0) throw new UnauthorizedException();
  res.cookie(cookie(req), value, { ...options(), maxAge });
  return data;
}
