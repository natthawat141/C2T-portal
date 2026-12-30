import type {
  BoardJob,
  InternalMessage,
  OfficeContext,
  TeamGroup,
  TeamPeer,
} from "@c2t/types/office";
import { policies, rolePolicy } from "./access.js";
import { type Ctx, check } from "./facts.js";
import { caseAccess, type CaseMeta } from "./case-access.js";
import { staffAvatar } from "./staff-profile.js";

export const staffRoom = "staff:all";
export type StoredGroup = { id: string; name: string; audience: string[] };
/** The immutable send-time audience and individual receipts stay server-side. */
export type StoredMessage = InternalMessage & {
  audience?: string[];
  receipts?: Record<string, string>;
  /** Extra grants of a recipient count as one person in the all-staff room. */
  readAs?: Record<string, string>;
};

// All root accounts use the same grant within a cohort. A DM must address
// one account and one role, even for two roots sharing that same grant.
export const actorKey = (a: OfficeContext) =>
  a.role === "X" ? a.grant + ":" + a.id : a.grant;

function canAssign(a: OfficeContext, peer: OfficeContext) {
  return (
    a.actions.includes("internal.create") &&
    a.actions.includes("task.assign") &&
    peer.actions.includes("internal.move") &&
    (a.role !== "H" || (a.team === peer.team && ["C", "R"].includes(peer.role)))
  );
}
async function colleagues(c: Ctx) {
  const actors: OfficeContext[] = c.staff.map((s) => ({
    ...rolePolicy(s.role),
    name: c.sys.get<string>("name", s.account) || policies[s.role].title,
    role: s.role,
    id: s.account,
    cohort: c.cohort,
    grant: s.id,
    team: s.team,
    language: s.language,
  }));
  const accounts = await c.tx.administrator.findMany({
    where: { enabled: true },
    select: { id: true },
  });
  for (const { id } of accounts) {
    const trust = c.sys.get<{ role: string; expires?: string }>("trust", id);
    if (
      trust?.role !== "X" ||
      (trust.expires && !(Date.parse(trust.expires) > Date.now()))
    )
      continue;
    actors.push({
      ...rolePolicy("X"),
      id,
      name: c.sys.get<string>("name", id) || policies.X.title,
      role: "X",
      cohort: c.cohort,
      grant: "root:" + c.cohort,
    });
  }
  return actors.filter(
    (b) =>
      b.id !== c.a.id &&
      b.pages.includes("team") &&
      b.actions.includes("internal.send"),
  );
}

// A third party creating a room cannot bypass a manager's team boundary.
function canDiscuss(a: OfficeContext, b: OfficeContext) {
  return (
    a.id !== b.id &&
    !(
      (b.role === "H" || a.role === "H") &&
      a.team &&
      b.team &&
      a.team !== b.team
    )
  );
}
export function validGroup(people: OfficeContext[]) {
  return people.every((person, i) =>
    people.slice(i + 1).every((other) => canDiscuss(person, other)),
  );
}

export type TeamDirectory = {
  me: string;
  people: Map<string, OfficeContext>;
  peers: Map<string, TeamPeer>;
  groups: Map<string, TeamGroup>;
};
export async function directory(
  c: Ctx,
  cases: string[],
): Promise<TeamDirectory> {
  check(c.a.pages.includes("team") && c.a.actions.includes("internal.send"));
  const me = actorKey(c.a);
  const people = await colleagues(c);
  const rows =
    !cases.length || !c.a.pages.includes("cases")
      ? []
      : await c.tx.supportRequest.findMany({
          where: { id: { in: cases }, enrollment: { cohortId: c.cohort } },
          select: {
            id: true,
            ownerGrantId: true,
            language: true,
            enrollment: { select: { team: true, rmGrantId: true, id: true } },
          },
        });
  const peers = new Map<string, TeamPeer>();
  for (const actor of people) {
    if (!canDiscuss(c.a, actor)) continue;
    const id = actorKey(actor);
    const sharedCases: string[] = [];
    if (actor.pages.includes("cases")) {
      for (const row of rows) {
        const meta = c.f.get<CaseMeta>("case", row.id) ?? {
          type: "general",
          priority: "normal",
          updated: "",
        };
        if (
          [actor, c.a].every(
            (a) => caseAccess(a, meta, row, row.enrollment, c.f).canOpen,
          )
        )
          sharedCases.push(row.id);
      }
    }
    peers.set(id, {
      id,
      name: actor.name,
      avatar: staffAvatar(c, actor.id),
      title: actor.title,
      team: actor.team,
      assignable: canAssign(c.a, actor),
      sharedCases,
    });
  }
  const everyone = new Map(
    [c.a, ...people].map((actor) => [actorKey(actor), actor]),
  );
  const groups = new Map<string, TeamGroup>();
  // Only the total is public. The cohort room never expands the DM directory.
  groups.set(staffRoom, {
    id: staffRoom,
    name: "เจ้าหน้าที่ทั้งรุ่น",
    kind: "all",
    memberCount: new Set([...everyone.values()].map((person) => person.id))
      .size,
  });
  for (const { id, name, audience } of c.f.list<StoredGroup>("internalGroup")) {
    if (!audience.includes(me)) continue;
    const members = audience.filter((key) => everyone.has(key));
    if (!validGroup(members.map((key) => everyone.get(key)!))) continue;
    groups.set(id, {
      id,
      name,
      kind: "private",
      members,
      memberCount: members.length,
    });
  }
  return { me, people: everyone, peers, groups };
}

export function allowed(
  peers: Map<string, TeamPeer>,
  other: string,
  caseId?: string,
) {
  const recipient = peers.get(other);
  return !!recipient && (!caseId || recipient.sharedCases.includes(caseId));
}

export function visibleTo(
  { me, peers, groups }: TeamDirectory,
  item: StoredMessage | BoardJob,
) {
  if (item.kind === "message" && item.audience) {
    return (
      !item.caseId &&
      groups.has(item.to) &&
      (item.from === me || item.audience.includes(me))
    );
  }
  if (item.from !== me && item.to !== me) return false;
  return allowed(peers, item.from === me ? item.to : item.from, item.caseId);
}

/** Mutations and downloads repeat the same group, staff and case checks as the inbox. */
export async function readableMessages(c: Ctx, ids: string[]) {
  check(c.a.pages.includes("team") && c.a.actions.includes("internal.read"));
  const me = actorKey(c.a);
  await c.f.loadTeam(c.tx, me, "internalMessage", ids);
  const rows = ids.map((id) => {
    const row = c.f.get<StoredMessage>("internalMessage", id);
    check(row);
    return row;
  });
  if (rows.some((m) => m.audience && m.to !== staffRoom))
    await c.f.loadTeam(c.tx, me, "internalGroup");
  const scope = await directory(c, [
    ...new Set(rows.flatMap((m) => (m.caseId ? [m.caseId] : []))),
  ]);
  check(rows.every((m) => visibleTo(scope, m)));
  return rows;
}

export async function checkTeamFile(
  c: Ctx,
  messageId: string,
  fileId: string,
): Promise<void> {
  const [message] = await readableMessages(c, [messageId]);
  check(message?.file?.id === fileId);
}

export async function canSeePeerAvatar(c: Ctx, id: string) {
  if (!c.a.pages.includes("team") || !c.a.actions.includes("internal.send"))
    return false;
  const { peers } = await directory(c, []);
  return [...peers.values()].some((peer) => peer.avatar === id);
}
