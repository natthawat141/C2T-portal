// Registered by dev-clean only. No setup or reset endpoint in the API build.
import { z } from "zod";
import { cookieHash } from "../apps/api/dist/src/access/session.guard.js";

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .pipe(z.email().endsWith("@c2t.test"));
const account = z.strictObject({ contact: email });
const cohort = z.strictObject({
  number: z.number().int().min(1).max(999),
  label: z.string().trim().min(1).max(150),
  support: email,
  tech: email,
});
const marker = "local-first-director";
const reason = "ตั้งค่าครั้งแรกบนเครื่องทดสอบ";

async function stage(tx) {
  if (
    (await tx.cohort.count()) ||
    (await tx.member.count()) ||
    (await tx.staffGrant.count())
  )
    return "ready";
  const previous = await tx.staffAction.findUnique({ where: { id: marker } });
  const count = await tx.administrator.count();
  if (!count && !previous) return "account";
  if (count === 1 && previous?.action === "local.director.created")
    return "cohort";
  return "ready";
}

async function setup(tx, req) {
  const step = await stage(tx);
  if (req.method === "GET") return { step };
  if (step === "ready") return { error: 409 };
  if (step === "account") {
    const input = account.safeParse(req.body);
    if (!input.success) return { error: 422 };
    const director = await tx.administrator.create({ data: input.data });
    await tx.staffAction.create({
      data: {
        id: marker,
        administratorId: director.id,
        cohortId: "system",
        action: "local.director.created",
        entityId: director.id,
        reason,
      },
    });
    return { step: "cohort" };
  }
  const tokenHash = cookieHash(req, "admin");
  const session =
    tokenHash &&
    (await tx.adminSession.findUnique({
      where: { tokenHash },
      include: { administrator: true },
    }));
  if (!session?.administrator.enabled || session.expiresAt <= new Date())
    return { error: 401 };
  const actor = session.administratorId;
  const first = await tx.staffAction.findUniqueOrThrow({
    where: { id: marker },
  });
  if (first.administratorId !== actor) return { error: 403 };
  const input = cohort.safeParse(req.body);
  if (!input.success) return { error: 422 };
  const { number, label, support, tech } = input.data;
  if (new Set([session.administrator.contact, support, tech]).size !== 3)
    return { error: 422 };
  const row = await tx.cohort.create({ data: { number, label } });
  await tx.staffAction.create({
    data: {
      administratorId: actor,
      cohortId: row.id,
      action: "cohort.created",
      entityId: row.id,
      reason,
    },
  });
  // The initial requester, reviewer and activator must be separate. RM access
  // still goes through the regular request, approval and activation flow.
  for (const [role, contact] of [
    ["D", null],
    ["L", support],
    ["S", tech],
  ]) {
    const administratorId = contact
      ? (await tx.administrator.create({ data: { contact } })).id
      : actor;
    const grant = await tx.staffGrant.create({
      data: {
        administratorId,
        role,
        cohortId: role === "S" ? null : row.id,
        state: "active",
        reason,
      },
    });
    await tx.staffAction.create({
      data: {
        administratorId: actor,
        cohortId: grant.cohortId ?? "system",
        grantId: grant.id,
        action: "local.grant.created",
        entityId: grant.id,
        reason,
      },
    });
  }
  return { step: "ready" };
}

export function installLocalSetup(app, db) {
  if (
    process.env.C2T_POSTGRES_URL ||
    process.env.NODE_ENV !== "development" ||
    process.env.C2T_OTP_DELIVERY !== "local" ||
    !process.env.DATABASE_URL?.startsWith("file:") ||
    !process.env.DATABASE_URL.endsWith("/portal-clean.db")
  )
    throw new Error("A dedicated local workspace is required.");
  app.use("/api/v1/admin/local-setup", async (req, res) => {
    const host = req.get("host");
    if (
      req.path !== "/" ||
      req.socket.remoteAddress !== "127.0.0.1" ||
      !/^(127\.0\.0\.1|localhost):[0-9]+$/.test(host) ||
      (req.method !== "GET" &&
        (req.method !== "POST" ||
          !req.is("application/json") ||
          req.get("origin") !== "http://" + host))
    )
      return res.status(403).end();
    try {
      const result = await db.$transaction((tx) => setup(tx, req));
      if (result.error) return res.status(result.error).end();
      return res.json(result);
    } catch (error) {
      return res
        .status(["P2002", "P2034"].includes(error.code) ? 409 : 500)
        .end();
    }
  });
}
