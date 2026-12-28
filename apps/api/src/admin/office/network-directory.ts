import type {
  NetworkAvailability,
  NetworkCentralInput,
  NetworkChange,
  NetworkData,
  NetworkEvent,
  NetworkLink,
  NetworkNode,
  NetworkRequest,
} from "@c2t/types/office";
import { live, validGrant } from "../policy.js";
import { assert, check, now, uid, type Ctx } from "./facts.js";

// A directory entry is an explicitly recorded company fact. It never points back
// to a private notebook. For a member the identity comes from the live register.
export type Entry = NetworkCentralInput & {
  id: string;
  version: number;
  topic: string;
  place: string;
  availability: NetworkAvailability;
  primary: string;
  cohort: string;
  links: NetworkLink[];
  events: NetworkEvent[];
  audit?: (NetworkChange & { linkTarget?: string })[];
  introducer?: { account: string; grant: string; person: string; bd: boolean };
};
export type Introduction = Pick<
  NetworkRequest,
  | "id"
  | "node"
  | "topic"
  | "at"
  | "status"
  | "message"
  | "reply"
  | "repliedAt"
  | "outcome"
> & {
  from: { account: string; grant: string; name: string };
};
export const contactField = "ช่องทางติดต่อ";
export const entryKind = "networkDirectory";
export const introKind = "networkRequest";
export const stale = "ข้อมูลเครือข่ายเปลี่ยนแล้ว กรุณาเปิดรายการล่าสุดอีกครั้ง";
const contactInfo = /[@＠]|https?:\/\/|www\.|(?:\p{Nd}[\s()+.-]*){8}/iu;
const stripped = (s: string) => s.normalize("NFKC").replace(/\p{Cf}/gu, "");
export const normalize = (s = "") =>
  stripped(s).toLowerCase().replace(/\s+/g, "");
export function publicText(text: string) {
  assert(
    !contactInfo.test(stripped(text)),
    "กรุณานำข้อมูลติดต่อและลิงก์ออกจากข้อความที่ส่งให้ทีม",
  );
  return text;
}
export const staffLabel = (name: string, fallback: string) =>
  name && !contactInfo.test(stripped(name)) ? name : fallback;
export function networkDate(value: string) {
  if (value) {
    const parsed = Date.parse(value);
    assert(
      /^\d{4}-\d\d-\d\d$/.test(value) &&
        Number.isFinite(parsed) &&
        new Date(parsed).toISOString().slice(0, 10) === value &&
        value <= new Date(Date.now() + 7 * 3600_000).toISOString().slice(0, 10),
      "เลือกวันที่ที่ถูกต้อง ไม่เกินวันนี้ตามเวลาไทย",
    );
  }
  return value;
}
export function event(c: Ctx, text: string, date?: string): NetworkEvent {
  return {
    id: uid(),
    at: now(),
    by: staffLabel(c.a.name, c.a.title),
    text,
    date,
  };
}

// Resolve grant liveness again on every read and every write. A later appointment
// of the same account cannot silently inherit work assigned to the original grant.
async function assignments(c: Ctx, entries: Entry[]) {
  const active = new Map(c.staff.map((s) => [s.id, s]));
  if (c.a.role === "X") {
    const required = new Set<string>();
    for (const row of entries) {
      for (const grant of [row.primary, row.backup, row.introducer?.grant])
        if (grant && grant !== "root" && !active.has(grant))
          required.add(grant);
    }
    if (required.size)
      for (const grant of (
        await c.tx.staffGrant.findMany({
          where: { ...live(), id: { in: [...required] } },
        })
      ).filter(validGrant)) {
        active.set(grant.id, {
          id: grant.id,
          role: grant.role,
          account: grant.administratorId,
          name: c.sys.get<string>("name", grant.administratorId) ?? "",
          team: grant.team ?? "",
          language: "",
        });
      }
  }
  const staff = new Map([["root", "Root Admin"]]);
  for (const s of active.values())
    if (s.role === "R" || s.role === "L")
      staff.set(s.id, staffLabel(s.name, "RM"));
  return { staff, active };
}

export async function projectDirectory(c: Ctx, network: NetworkData) {
  const root = c.a.role === "X";
  check(root || c.a.role === "R" || c.a.role === "L");
  const entries = c.sys
    .list<Entry>(entryKind)
    .filter(
      (row) => root || (row.cohort === c.cohort && row.kind !== "member"),
    );
  const { active, staff } = await assignments(c, entries);
  if (root)
    network.coordinators = [...staff].map(([id, name]) => ({ id, name }));
  const visible = new Map(
    network.nodes.filter((n) => n.kind === "member").map((n) => [n.id, n]),
  );
  // Link edits must not identify a hidden member, even in change history.
  const visibleIds = new Set([
    ...visible.keys(),
    ...entries.filter((row) => row.kind !== "member").map((row) => row.id),
  ]);
  for (const row of entries) {
    const member = visible.get(row.id);
    if (row.kind === "member" && !member) continue;
    const { primary, backup } = row;
    const backupName = backup ? staff.get(backup) : undefined;
    const assigned = staff.has(primary)
      ? primary
      : backupName
        ? backup!
        : "root";
    const node: NetworkNode = {
      id: row.id,
      kind: row.kind,
      version: row.version,
      central: true,
      profileCohort: member?.profileCohort ?? (root ? row.cohort : undefined),
      topic: row.topic,
      place: row.place,
      aliases: row.aliases,
      source: row.source,
      name: member?.name ?? row.name,
      company: member?.company ?? row.company,
      position: row.position,
      note: row.note,
      lastContact: row.lastContact,
      need: row.need,
      primary: assigned,
      backup: assigned !== backup && backupName ? backup : undefined,
      backupName: assigned !== backup ? backupName : undefined,
      owner: staff.get(assigned)!,
      via: row.via,
      former: row.introducer?.bd
        ? active.get(row.introducer.grant)?.account !== row.introducer.account
        : undefined,
      channel:
        root && !(row.kind === "route" && row.availability === "closed")
          ? row.channel
          : undefined,
      availability: row.availability,
      canRequest: row.availability === "ready",
      links: row.links,
      events: row.events,
      audit: row.audit?.flatMap(({ linkTarget, ...entry }) => {
        if (linkTarget && !visibleIds.has(linkTarget)) return [];
        if (root) return [entry];
        const fields = entry.fields.filter((field) => field !== contactField);
        return fields.length ? [{ ...entry, fields }] : [];
      }),
    };
    if (member) {
      // A Root's own private notes retain their independent version and are
      // never used as defaults for an organizational edit or another Root.
      const { version, topic, place, lastContact, note, links, audit } = member;
      Object.assign(member, node, {
        personal: {
          version,
          topic,
          place,
          lastContact,
          note,
          links: links ?? [],
          audit,
        },
      });
    } else network.nodes.push(node);
    visible.set(row.id, member ?? node);
  }
  for (const node of visible.values())
    if (node.central)
      node.links = node.links?.filter((edge) => visible.has(edge.target));
  for (const row of c.sys.list<Introduction>(introKind)) {
    const node = visible.get(row.node);
    if (!node?.central) continue;
    const incoming =
      node.primary === "root" ? root : node.primary === c.a.grant;
    const sent =
      row.from.account === c.a.id &&
      (root
        ? row.from.grant.startsWith("root:")
        : row.from.grant === c.a.grant);
    if (!incoming && !sent) continue;
    const { from, ...item } = row;
    network.requests.push({
      ...item,
      central: true,
      incoming,
      other: incoming ? from.name : node.owner,
    });
  }
  network.requests.sort((a, b) =>
    (b.repliedAt ?? b.at).localeCompare(a.repliedAt ?? a.at),
  );
  const gaps = new Map<string, NonNullable<NetworkData["gaps"]>[number]>();
  for (const row of c.sys.list<{
    cohort: string;
    id: string;
    topic: string;
    place: string;
    at: string;
    count: number;
  }>("networkGap")) {
    if (!root && row.cohort !== c.cohort) continue;
    const { id, topic, place, at, count } = row;
    const key = JSON.stringify([normalize(topic), normalize(place)]);
    const prior = gaps.get(key);
    gaps.set(key, {
      id,
      topic,
      place,
      at: prior && prior.at > at ? prior.at : at,
      count: (prior?.count ?? 0) + count,
    });
  }
  network.gaps = [...gaps.values()].sort(
    (a, b) => b.count - a.count || b.at.localeCompare(a.at),
  );
  return network;
}
