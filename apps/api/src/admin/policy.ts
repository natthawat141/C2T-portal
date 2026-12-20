import type { Staff } from "@c2t/types";
import { ForbiddenException } from "@nestjs/common";
import type {
  Prisma,
  StaffGrant,
  StaffRole,
} from "../generated/prisma/client.js";
import { scopeFor, type Permission } from "./catalog.js";
export type Tx = Prisma.TransactionClient;
export function live(now = new Date()): Prisma.StaffGrantWhereInput {
  return {
    state: "active",
    administrator: { enabled: true },
    startsAt: { lte: now },
    OR: [{ endsAt: null }, { endsAt: { gt: now } }],
  };
}
export function validGrant(g: StaffGrant) {
  return (
    (g.role === "S" ? g.cohortId === null : !!g.cohortId) &&
    (g.role === "E" ? !!g.taskId : g.taskId === null) &&
    (["H", "R", "C"].includes(g.role) ? !!g.team : g.team === null) &&
    (g.role === "C"
      ? !!g.queue && ["th", "en", "zh"].includes(g.queue)
      : g.queue === null)
  );
}
export async function current(tx: Tx, staff: string) {
  return (
    await tx.staffGrant.findMany({
      where: { ...live(), administratorId: staff },
    })
  ).filter(validGrant);
}
export type Proof = {
  cohortId?: string;
  team?: string;
  queue?: string;
  taskId?: string;
  ownerGrantId?: string | null;
  rmGrantId?: string | null;
  summary?: boolean;
  actorId?: string;
};
export function allows(g: StaffGrant, code: Permission, p: Proof) {
  const scope = scopeFor(g.role, code);
  if (!scope) return false;
  if (scope === "ระบบ") return g.role === "S" && !g.cohortId;
  if (!p.cohortId || g.cohortId !== p.cohortId) return false;
  if (g.team && p.team !== g.team) return false;
  if (g.queue && p.queue !== g.queue) return false;
  if (g.taskId && p.taskId !== g.taskId) return false;
  switch (scope) {
    case "รุ่น":
      return true;
    case "ทีม":
      return !!g.team;
    case "รายคน":
      return p.rmGrantId === g.id;
    case "คิว":
      return !!g.queue;
    case "เคส":
      return p.ownerGrantId === g.id;
    case "งาน":
      return !!g.taskId && g.taskId === p.taskId;
    case "สรุป":
      return p.summary === true;
    case "ตนเอง":
      return p.actorId === g.administratorId;
    default:
      return false;
  }
}
export function requireRight(
  grants: StaffGrant[],
  code: Permission,
  proof: Proof = {},
) {
  const grant = grants.find((g) => allows(g, code, proof));
  if (!grant) throw new ForbiddenException();
  return grant;
}
export function inRole(gs: StaffGrant[], role: StaffRole) {
  return gs.some((g) => g.role === role);
}
export function capability(g: StaffGrant) {
  const { id, role, cohortId, team, queue, taskId, startsAt, endsAt } = g;
  return { id, role, cohortId, team, queue, taskId, startsAt, endsAt };
}
export async function staffInfo(tx: Tx, id: string): Promise<Staff<Date>> {
  const account = await tx.administrator.findUniqueOrThrow({
    where: { id },
    select: { id: true, contact: true },
  });
  const grants = await current(tx, id);
  return { ...account, grants: grants.map(capability) };
}
export async function record(
  tx: Tx,
  g: StaffGrant,
  code: Permission,
  action: string,
  entityId: string,
  reason?: string,
  cohortId?: string,
) {
  if (!scopeFor(g.role, code)) throw new ForbiddenException();
  await tx.staffAction.create({
    data: {
      administratorId: g.administratorId,
      grantId: g.id,
      cohortId: cohortId ?? g.cohortId ?? "system",
      permission: code,
      action,
      entityId,
      reason,
    },
  });
}
