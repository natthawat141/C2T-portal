import { portalDb } from "../../database/postgres.js";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { validGrant, type Tx } from "../policy.js";
import type {
  Course,
  CommandResponse,
  Invite,
  Meeting,
  Need,
  Notice,
  OfficeContext,
  Person,
  StaffChoice,
  Timeline,
} from "@c2t/types/office";
import type { Database } from "../../database/database.module.js";

/** The review app uses the portal application tables. Extension rows hold
 * fields and new processes not yet in Prisma, never a second member registry. */
export async function installExtension(db: Database) {
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS OfficeFact (
 scope TEXT NOT NULL, kind TEXT NOT NULL, item TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)),
 PRIMARY KEY(scope,kind,item))`;
  await db.$executeRaw`CREATE TABLE IF NOT EXISTS OfficeFile (
 id TEXT PRIMARY KEY,scope TEXT NOT NULL,caseId TEXT NOT NULL,public INTEGER NOT NULL,
 fileName TEXT NOT NULL,mime TEXT NOT NULL,body BLOB NOT NULL,objectKey TEXT,byteSize INTEGER)`;
  const columns = await db.$queryRaw<
    { name: string }[]
  >`PRAGMA table_info("OfficeFile")`;
  if (!columns.some((col) => col.name === "objectKey"))
    await db.$executeRaw`ALTER TABLE OfficeFile ADD COLUMN objectKey TEXT`;
  if (!columns.some((col) => col.name === "byteSize"))
    await db.$executeRaw`ALTER TABLE OfficeFile ADD COLUMN byteSize INTEGER`;
}

// A command can change multiple cohorts and system facts in one transaction.
// Session creation, commands and scheduled writes must use the same lock.
export async function lockOfficeWrites(tx: Tx) {
  if (portalDb()) await tx.$executeRaw`SELECT pg_advisory_xact_lock(342781011)`;
}

export class Facts {
  private rows = new Map<string, Map<string, unknown>>();
  private dirty = new Map<
    string,
    { kind: string; item: string; value: unknown }
  >();
  private constructor(public scope: string) {}
  // Public invitation lookups need a single record, not the rest of the
  // private queue or the entire cohort. Write back only via set/remove.
  static async single(tx: Tx, scope: string, kind: string, item: string) {
    const store = new Facts(scope);
    const [row] = await tx.$queryRaw<{ body: unknown }[]>`
      SELECT body FROM "OfficeFact" WHERE scope=${scope} AND kind=${kind} AND item=${item}`;
    if (row)
      store
        .bucket(kind)
        .set(item, portalDb() ? row.body : JSON.parse(row.body as string));
    return store;
  }
  // Receipts can contain the result of each past command. Only a replay of
  // one command needs to read its own receipt, never the entire ledger.
  static async load(tx: Tx, scope: string, receiptKey = "") {
    const store = new Facts(scope);
    if (portalDb()) {
      const rows = await tx.$queryRaw<
        { kind: string; item: string; body: unknown }[]
      >`
      SELECT kind,item,body FROM "OfficeFact" WHERE scope=${scope}
      AND kind NOT IN ('internalMessage','internalJob','internalGroup')
      AND (kind <> 'receipt' OR item=${receiptKey})
      UNION ALL SELECT 'need',item,body FROM "MemberNeed" WHERE scope=${scope}
      UNION ALL SELECT 'deal',item,body FROM "DealOutcome" WHERE scope=${scope}
      UNION ALL SELECT 'income',item,jsonb_build_object('amount',amount,'by',confirmed_by,'at',confirmed_at,'evidence',evidence)
       FROM "DealReceipt" WHERE scope=${scope}`;
      for (const r of rows) store.bucket(r.kind).set(r.item, r.body);
      return store;
    }
    const raw = await tx.$queryRaw<
      { kind: string; item: string; body: string }[]
    >`SELECT kind,item,body FROM OfficeFact WHERE scope=${scope}
      AND kind NOT IN ('internalMessage','internalJob','internalGroup')
      AND (kind <> 'receipt' OR item=${receiptKey})`;
    for (const r of raw) store.bucket(r.kind).set(r.item, JSON.parse(r.body));
    return store;
  }
  // Team history is loaded only for its participants. The team service
  // still checks current peer and case access before showing or changing it.
  async loadTeam(
    tx: Tx,
    actor: string,
    kind?: "internalMessage" | "internalJob" | "internalGroup",
    items?: string[],
  ) {
    if (items?.length === 0) return;
    const ids = JSON.stringify(items ?? []);
    const postgres = portalDb();
    type Row = { kind: string; item: string; body: unknown };
    const rows = postgres
      ? await tx.$queryRaw<Row[]>`
      SELECT kind,item,body FROM "OfficeFact"
      WHERE scope=${this.scope} AND kind IN (${kind ?? "internalMessage"},${kind ?? "internalJob"},${kind ?? "internalGroup"})
        AND (${!items} OR item IN (SELECT jsonb_array_elements_text(${ids}::jsonb)))
        AND (${actor} IN (body->>'from',body->>'to')
          OR body->'audience' @> ${JSON.stringify([actor])}::jsonb)`
      : await tx.$queryRaw<Row[]>`
      SELECT kind,item,body FROM OfficeFact
      WHERE scope=${this.scope} AND kind IN (${kind ?? "internalMessage"},${kind ?? "internalJob"},${kind ?? "internalGroup"})
        AND (${!items} OR item IN (SELECT value FROM json_each(${ids})))
        AND (${actor} IN (json_extract(body,'$.from'),json_extract(body,'$.to'))
          OR EXISTS (SELECT 1 FROM json_each(body, '$.audience') WHERE value=${actor}))`;
    for (const row of rows)
      this.bucket(row.kind).set(
        row.item,
        postgres ? row.body : JSON.parse(row.body as string),
      );
  }
  // Read only the projections needed for other cohorts in this request.
  static async courseIndex(
    tx: Tx,
    scopes: string[],
    history: boolean,
    network: boolean,
  ) {
    const stores = new Map(scopes.map((scope) => [scope, new Facts(scope)]));
    if (!scopes.length) return stores;
    const ids = JSON.stringify(scopes);
    const kinds = JSON.stringify([
      "cohort",
      "counter",
      ...(history
        ? ["event", "paper", "invite", "poll", "pollAnswer", "survey"]
        : []),
      ...(network ? ["person", "networkMember"] : []),
    ]);
    type Row = { scope: string; kind: string; item: string; body: unknown };
    const postgres = portalDb();
    const rows = postgres
      ? await tx.$queryRaw<Row[]>`
      SELECT scope,kind,item,CASE WHEN kind='pollAnswer' THEN jsonb_build_object('round',body->>'round') ELSE body END AS body
      FROM "OfficeFact"
      WHERE scope IN (SELECT jsonb_array_elements_text(${ids}::jsonb))
        AND kind IN (SELECT jsonb_array_elements_text(${kinds}::jsonb))`
      : await tx.$queryRaw<Row[]>`
      SELECT scope,kind,item,CASE WHEN kind='pollAnswer' THEN json_object('round',json_extract(body,'$.round')) ELSE body END AS body
      FROM OfficeFact
      WHERE scope IN (SELECT value FROM json_each(${ids}))
        AND kind IN (SELECT value FROM json_each(${kinds}))`;
    for (const row of rows)
      stores
        .get(row.scope)
        ?.bucket(row.kind)
        .set(row.item, postgres ? row.body : JSON.parse(row.body as string));
    return stores;
  }
  private bucket(kind: string) {
    let b = this.rows.get(kind);
    if (!b) {
      b = new Map();
      this.rows.set(kind, b);
    }
    return b;
  }
  get<T>(kind: string, key: string): T | undefined {
    return this.bucket(kind).get(key) as T | undefined;
  }
  list<T>(kind: string) {
    return [...this.bucket(kind).values()] as T[];
  }
  set<T>(kind: string, key: string, value: T) {
    this.bucket(kind).set(key, value);
    this.dirty.set(JSON.stringify([kind, key]), { kind, item: key, value });
    return value;
  }
  remove(kind: string, key: string) {
    this.bucket(kind).delete(key);
    this.dirty.set(JSON.stringify([kind, key]), {
      kind,
      item: key,
      value: undefined,
    });
  }
  get version() {
    return this.get<number>("counter", "rev") ?? 0;
  }
  async save(
    tx: Tx,
    bump = true,
    receipt?: { key: string; hash: string; result: CommandResponse },
  ) {
    if (bump) this.set("counter", "rev", this.version + 1);
    // A retried command must report the revision it actually committed,
    // even after subsequent writes have advanced the workspace.
    if (receipt)
      this.set("receipt", receipt.key, {
        hash: receipt.hash,
        result: { ...receipt.result, version: this.version },
      });
    if (portalDb()) {
      const batch = [];
      for (const { kind, item, value } of this.dirty.values()) {
        const scope = this.scope;
        if (kind === "income") {
          const v = value as {
            amount: number;
            by: string;
            at: string;
            evidence: string;
          };
          await tx.$executeRaw`INSERT INTO "DealReceipt"(scope,item,amount,confirmed_by,confirmed_at,evidence)
           VALUES(${scope},${item},${BigInt(v.amount)},${v.by},${new Date(v.at)},${v.evidence})
           ON CONFLICT(item) DO UPDATE SET amount=EXCLUDED.amount,confirmed_by=EXCLUDED.confirmed_by,confirmed_at=EXCLUDED.confirmed_at,evidence=EXCLUDED.evidence`;
        } else if (kind === "deal") {
          await tx.$executeRaw`INSERT INTO "DealOutcome"(scope,item,body) VALUES(${scope},${item},${JSON.stringify(value)}::jsonb) ON CONFLICT(item) DO UPDATE SET body=EXCLUDED.body`;
        } else if (kind === "need") {
          if (value === undefined)
            await tx.$executeRaw`DELETE FROM "MemberNeed" WHERE scope=${scope} AND item=${item}`;
          else {
            const due = (value as Need).due;
            await tx.$executeRaw`INSERT INTO "MemberNeed"(scope,item,body,follow_up_at) VALUES(${scope},${item},${JSON.stringify(value)}::jsonb,${due ? new Date(due) : null}) ON CONFLICT(scope,item) DO UPDATE SET body=EXCLUDED.body,follow_up_at=EXCLUDED.follow_up_at`;
          }
        } else if (value === undefined) {
          await tx.$executeRaw`DELETE FROM "OfficeFact" WHERE scope=${scope} AND kind=${kind} AND item=${item}`;
        } else batch.push({ kind, item, body: value });
      }
      if (batch.length)
        await tx.$executeRaw`INSERT INTO "OfficeFact"(scope,kind,item,body)
      SELECT ${this.scope},kind,item,body FROM jsonb_to_recordset(${JSON.stringify(batch)}::jsonb) AS records(kind text,item text,body jsonb)
      ON CONFLICT(scope,kind,item) DO UPDATE SET body=EXCLUDED.body`;
      this.dirty.clear();
      return;
    }
    let batch: { kind: string; item: string; body: string }[] = [];
    const flush = async () => {
      if (!batch.length) return;
      await tx.$executeRaw`INSERT OR REPLACE INTO OfficeFact(scope,kind,item,body)
 SELECT ${this.scope},json_extract(value,'$.kind'),json_extract(value,'$.item'),json_extract(value,'$.body') FROM json_each(${JSON.stringify(batch)})`;
      batch = [];
    };
    for (const { kind, item, value } of this.dirty.values()) {
      if (value === undefined)
        await tx.$executeRaw`DELETE FROM OfficeFact WHERE scope=${this.scope} AND kind=${kind} AND item=${item}`;
      else batch.push({ kind, item, body: JSON.stringify(value) });
      if (batch.length >= 200) await flush();
    }
    await flush();
    this.dirty.clear();
  }
}
export const now = () => new Date().toISOString();
export const uid = () => randomUUID();
export const one = (condition: unknown, message: string): asserts condition => {
  if (!condition) throw new BadRequestException(message);
};
export function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new BadRequestException(message);
}
export function check(
  condition: unknown,
  message = "งานนี้อยู่นอกขอบเขตที่ได้รับมอบหมาย",
): asserts condition {
  if (!condition) throw new ForbiddenException(message);
}
export function found<T>(
  value: T | null | undefined,
  message = "ไม่พบรายการในรุ่นนี้",
): T {
  if (value === undefined || value === null)
    throw new NotFoundException(message);
  return value;
}
export function fresh(
  value: unknown,
  message = "ข้อมูลเปลี่ยนไปแล้ว กรุณาตรวจข้อมูลล่าสุดก่อนบันทึกอีกครั้ง",
): asserts value {
  if (!value) throw new ConflictException(message);
}
export const keyFor = (event: string, person: string) => event + ":" + person;
export const fmtStudent = (n: number | null, c: number | null) =>
  n
    ? "C2T-" +
      String(c ?? 0).padStart(2, "0") +
      "-" +
      String(n).padStart(4, "0")
    : "";
export type PersonMeta = Partial<
  Pick<
    Person,
    | "hours"
    | "language"
    | "company"
    | "code"
    | "activated"
    | "reason"
    | "card"
    | "certified"
    | "certificate"
    | "paused"
    | "coverage"
    | "coverageTo"
    | "preferred"
    | "interests"
    | "lastSeen"
    | "extraTo"
    | "accessState"
    | "accessUntil"
    | "accessAt"
  >
> & { importRow?: number };
export type EventMeta = Omit<
  Meeting,
  "title" | "venue" | "description" | "starts" | "ends" | "id"
>;
export type CourseMeta = Omit<
  Course,
  "id" | "number" | "label" | "count" | "events" | "published" | "version"
>;
export const courseDefaults: CourseMeta = {
  course: "China 2 Thai Exclusive",
  capacity: 100,
  state: "planning",
  features: [],
  starts: "",
  ends: "",
  threshold: 75,
  maxBonus: 10,
  coordinator: "",
};
export const eventDefaults: EventMeta = {
  map: "",
  target: "all",
  capacity: 0,
  type: "class",
  state: "draft",
  checkin: "waiting",
  version: 1,
  required: false,
  replyBy: "",
  remindAt: "",
};
export const meta = (f: Facts) =>
  f.get<CourseMeta>("cohort", "main") ?? { ...courseDefaults };
export const extra = (f: Facts, id: string) =>
  f.get<PersonMeta>("person", id) ?? {};
export const eventMeta = (f: Facts, id: string) =>
  f.get<EventMeta>("event", id) ?? { ...eventDefaults };
export type CallClaim = {
  by: string;
  workstation: string;
  grant: string;
  until: string;
  version: number;
};
export type Ctx = {
  attachmentKey?: string;
  workstation?: string;
  contexts?: OfficeContext[];
  tx: Tx;
  f: Facts;
  sys: Facts;
  a: OfficeContext;
  cohort: string;
  staff: StaffChoice[];
  request: string;
};
export function callClaim(c: Pick<Ctx, "f">, i: Invite) {
  const active = c.f.get<CallClaim>("callClaim", i.id);
  return active &&
    Date.parse(active.until) > Date.now() &&
    active.version === i.version &&
    i.rsvp === "pending" &&
    eventMeta(c.f, i.event).state === "published"
    ? active
    : undefined;
}
export const holdsCall = (c: Ctx, x: CallClaim) =>
  x.grant === c.a.grant && x.workstation === c.workstation;
export function pushNotice(
  f: Facts,
  person: string,
  type: string,
  title: string,
  body: string,
  event = "",
  ref = "",
  opts: Partial<Notice> = {},
) {
  const id = uid();
  return f.set<Notice>("notice", id, {
    id,
    person,
    type,
    title,
    body,
    status: "sent",
    at: now(),
    event,
    ref,
    attempts: 1,
    ...opts,
  });
}
export function addHistory(
  c: Pick<Ctx, "f" | "request"> & { a: { name: string } },
  person: string,
  type: string,
  text: string,
  more: Partial<Timeline> = {},
) {
  const id = uid();
  return c.f.set<Timeline>("log", id, {
    id,
    person,
    type,
    text,
    by: c.a.name,
    at: now(),
    request: c.request,
    ...more,
  });
}
export async function staffFor(
  tx: Tx,
  sys: Facts,
  cohort: string,
): Promise<StaffChoice[]> {
  const d = new Date();
  const rows = await tx.staffGrant.findMany({
    where: {
      cohortId: cohort,
      state: "active",
      startsAt: { lte: d },
      OR: [{ endsAt: null }, { endsAt: { gt: d } }],
      administrator: { enabled: true },
    },
    include: { administrator: true },
  });
  return rows.filter(validGrant).map((g) => ({
    id: g.id,
    name: sys.get<string>("name", g.administratorId) ?? g.administrator.contact,
    role: g.role,
    account: g.administratorId,
    validFrom: g.startsAt.toISOString(),
    validTo: g.endsAt?.toISOString(),
    team: g.team ?? "",
    language: g.queue ?? "",
  }));
}
export function assignedTo(
  a: OfficeContext,
  f: Facts,
  row: { id: string; team: string; rmGrantId: string | null },
) {
  if (a.role === "R") {
    const p = extra(f, row.id);
    return (
      row.rmGrantId === a.grant ||
      !!(
        p.coverage === a.grant &&
        p.coverageTo &&
        Date.parse(p.coverageTo) > Date.now()
      )
    );
  }
  if (a.role === "H") return a.team === row.team;
  if (a.role === "M") return a.id === row.id;
  return ["L", "X", "P", "D"].includes(a.role);
}
export async function getPerson(c: Ctx, id: string, allowInactive = false) {
  const row = found(
    await c.tx.enrollment.findFirst({
      where: { id, cohortId: c.cohort },
      include: { member: true },
    }),
  );
  check(assignedTo(c.a, c.f, row));
  if (!allowInactive) assert(row.status === "approved", "ทะเบียนนี้ยังไม่พร้อมใช้งาน");
  return row;
}
export const statusFor = (i: Invite) =>
  i.attendance && i.rsvp === "pending"
    ? "hold"
    : i.status === "later" && Date.parse(i.due) <= Date.now()
      ? "due"
      : i.status;
export function findInvite(c: Ctx, event: string, person: string) {
  return found(
    c.f.get<Invite>("invite", keyFor(event, person)),
    "สมาชิกไม่ได้รับเชิญในกิจกรรมนี้",
  );
}
export function createInvite(
  event: string,
  person: string,
  owner: string,
  due: string,
): Invite {
  return {
    event,
    person,
    id: keyFor(event, person),
    owner,
    assigned: "",
    rsvp: "pending",
    status: "due",
    delivery: "sent",
    attempts: 0,
    last: "",
    outcome: "",
    due,
    updated: now(),
    version: 1,
    attendance: "",
  };
}
export function reassign(c: Ctx, person: string, from: string, to: string) {
  for (const inv of c.f.list<Invite>("invite"))
    if (
      inv.person === person &&
      !inv.shadow &&
      inv.rsvp === "pending" &&
      (!inv.owner || inv.owner === from)
    )
      c.f.set("invite", inv.id, {
        ...inv,
        owner: to,
        version: inv.version + 1,
      });
  for (const n of c.f.list<Need>("need"))
    if (n.person === person) {
      // A returning former RM still needs a fresh introduction to the group.
      if (n.deal) c.f.remove("dealRoom", n.deal);
      if (n.status !== "closed") c.f.set("need", n.id, { ...n, owner: to });
    }
}
