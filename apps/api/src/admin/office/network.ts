import type {
  NetworkChange,
  NetworkData,
  NetworkLink,
  NetworkNode,
  NetworkRequest,
  OfficeData,
} from "@c2t/types/office";
import {
  assert,
  check,
  extra,
  found,
  fresh,
  now,
  uid,
  type Ctx,
  type Facts,
} from "./facts.js";
import { Input } from "./input.js";
import {
  change,
  difference,
  rejectAttribution,
  type Evidence,
} from "./network-audit.js";
import {
  projectDirectory,
  networkDate,
  publicText,
  stale,
} from "./network-directory.js";
import {
  centralCommand,
  contribute,
  requestCentral,
  respondCentral,
} from "./network-central.js";

// OfficeFact is cohort-scoped. An account cannot carry private contacts across
// role switches, and a replacement BD grant does not inherit a former grant's work.
type Actor = { account: string; grant: string };
type Annotation = {
  audit?: NetworkChange[];
  topic: string;
  place: string;
  note: string;
  lastContact: string;
  links: NetworkLink[];
  version: number;
};
type Contact = Annotation & {
  id: string;
  by: Actor;
  name: string;
  company: string;
  position: string;
  deals: string[];
  listing?: string;
  archived?: boolean;
  contributed?: boolean;
  channel?: string;
};
type Intro = Omit<NetworkRequest, "node" | "incoming" | "other"> & {
  from: Actor;
  listing: string;
};
const actor = (c: Ctx): Actor => ({ account: c.a.id, grant: c.a.grant });
const mine = (c: Ctx, by: Actor) =>
  by.account === c.a.id && by.grant === c.a.grant;
const memberKey = (c: Ctx, id: string) => JSON.stringify([c.a.id, id]);
const memberNode = (id: string) => "member:" + id;

async function staffNames(c: Ctx, contacts: Contact[], requests: Intro[]) {
  const roots = new Set<string>();
  for (const p of [
    ...contacts.filter((r) => r.listing).map((r) => r.by),
    ...requests.map((r) => r.from),
  ]) {
    if (p.grant !== "root:" + c.cohort) continue;
    const trust = c.sys.get<{ role: string; expires?: string }>(
      "trust",
      p.account,
    );
    if (
      trust?.role === "X" &&
      (!trust.expires || Date.parse(trust.expires) > Date.now())
    )
      roots.add(p.account);
  }
  const enabled = roots.size
    ? await c.tx.administrator.findMany({
        where: { id: { in: [...roots] }, enabled: true },
        select: { id: true },
      })
    : [];
  const current = new Map(
    c.staff.filter((s) => s.role === "B").map((s) => [s.id, s.account]),
  );
  const enabledRoots = new Set(enabled.map((r) => r.id));
  return (p: Actor) => {
    const root = p.grant === "root:" + c.cohort;
    if (
      !(root ? enabledRoots.has(p.account) : current.get(p.grant) === p.account)
    )
      return;
    const name = c.sys.get<string>("name", p.account);
    return name && !name.includes("@") ? name : root ? "Root Admin" : "BD";
  };
}

// Join to the live register, never materialize a copy of a student's profile.
// A member of several courses has one vertex and one edge per approved enrollment.
async function addMembers(
  c: Ctx,
  d: OfficeData,
  nodes: NetworkNode[],
  otherCohorts: Map<string, Facts>,
  enrolled: Map<string, string[]>,
) {
  const current = new Map(
    d.people.filter((p) => p.status === "approved").map((p) => [p.memberId, p]),
  );
  const records = new Map<
    string,
    { name: string; company: string; source: string }
  >();
  for (const p of current.values())
    records.set(p.memberId, {
      name: p.name,
      company: p.company,
      source: c.cohort,
    });
  if (otherCohorts.size) {
    const rows = await c.tx.enrollment.findMany({
      where: { cohortId: { in: [...otherCohorts.keys()] }, status: "approved" },
      select: {
        id: true,
        memberId: true,
        cohortId: true,
        member: { select: { displayName: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "asc" }],
    });
    for (const row of rows) {
      const source = otherCohorts.get(row.cohortId);
      if (!source || records.has(row.memberId)) continue;
      records.set(row.memberId, {
        name: row.member.displayName,
        company: extra(source, row.id).company ?? "",
        source: row.cohortId,
      });
    }
  }
  const courses = new Map(
    d.courses.map((x) => [
      x.id,
      { id: x.id, number: x.number, alumni: x.state === "alumni" },
    ]),
  );
  for (const [memberId, { name, company, source }] of records) {
    const p = current.get(memberId),
      id = memberNode(memberId);
    const read = (key: string) =>
      (key === c.cohort ? c.f : otherCohorts.get(key))?.get<Annotation>(
        "networkMember",
        memberKey(c, id),
      );
    const annotation = read(source);
    // Keep the note and edit version tied to this registration. Older expertise
    // is discoverable by the same Root on its own course edge.
    const cohorts = (enrolled.get(memberId) ?? [])
      .flatMap((key) => {
        const course = courses.get(key);
        if (!course) return [];
        const earlier = key !== source ? read(key) : undefined;
        return [{ ...course, topic: earlier?.topic, place: earlier?.place }];
      })
      .sort((a, b) => a.number - b.number);
    nodes.push({
      id,
      kind: "member",
      name,
      company,
      cohorts,
      profileCohort: source,
      enrollment: p?.id,
      owner: p?.assigned || "ทีม C2T",
      topic: annotation?.topic ?? "",
      place: annotation?.place ?? "",
      lastContact: annotation?.lastContact,
      note: annotation?.note,
      audit: annotation?.audit,
      version: annotation?.version ?? 0,
      links: p ? (annotation?.links ?? []) : [],
      deals: p
        ? d.deals
            .filter((r) => r.person === p.id && r.contactAllowed && !r.paused)
            .map((r) => r.id)
        : [],
    });
  }
}

export async function projectNetwork(
  c: Ctx,
  d: OfficeData,
  otherCohorts: Map<string, Facts>,
  enrolled: Map<string, string[]>,
): Promise<NetworkData> {
  if (c.a.role === "R" || c.a.role === "L")
    return projectDirectory(c, { nodes: [], requests: [] });
  check(c.a.role === "X" || c.a.role === "B");
  const nodes: NetworkNode[] = [],
    requests: NetworkRequest[] = [];
  const all = c.f.list<Contact>("networkContact");
  const archived = all
    .filter((r) => r.archived && mine(c, r.by))
    .map(({ id, name, company, version }) => ({ id, name, company, version }));
  const contacts = all.filter((row) => !row.archived);
  const intros = c.f.list<Intro>("networkIntro");
  const display = await staffNames(c, contacts, intros);
  const listings = new Map<string, Contact>();
  const active = new Set(
    d.deals.filter((t) => t.contactAllowed && !t.paused).map((t) => t.id),
  );
  for (const row of contacts) {
    const owner = display(row.by);
    if (row.listing && owner) listings.set(row.listing, row);
    if (mine(c, row.by)) {
      nodes.push({
        kind: "contact",
        id: row.id,
        owner: c.a.name,
        version: row.version,
        name: row.name,
        company: row.company,
        position: row.position,
        topic: row.topic,
        place: row.place,
        lastContact: row.lastContact,
        note: row.note,
        audit: row.audit,
        shared: !!row.listing,
        contributed: row.contributed,
        channel: row.channel,
        links: row.links,
        deals: row.deals.filter((id) => active.has(id)),
      });
    } else if (owner && row.listing && row.by.account !== c.a.id) {
      // A public listing has an independent identity. Even a private edit's
      // revision counter is irrelevant to a colleague choosing an introduction.
      nodes.push({
        kind: "shared",
        id: row.listing,
        owner,
        version: 1,
        topic: row.topic,
        place: row.place,
      });
    }
  }
  for (const item of intros) {
    const row = listings.get(item.listing);
    if (!row) continue;
    const incoming = mine(c, row.by);
    if (!incoming && !mine(c, item.from)) continue;
    const other = display(incoming ? item.from : row.by);
    if (!other) continue;
    requests.push({
      id: item.id,
      node: incoming ? row.id : item.listing,
      topic: item.topic,
      incoming,
      other,
      message: item.message,
      at: item.at,
      status: item.status,
      reply: item.reply,
      repliedAt: item.repliedAt,
    });
  }
  requests.sort((a, b) =>
    (b.repliedAt ?? b.at).localeCompare(a.repliedAt ?? a.at),
  );
  if (c.a.role === "X") await addMembers(c, d, nodes, otherCohorts, enrolled);
  else
    for (const deal of d.deals) {
      if (!active.has(deal.id)) continue;
      nodes.push({
        kind: "referral",
        id: "referral:" + deal.id,
        owner: c.a.name,
        version: deal.version,
        name: deal.name,
        topic: deal.topic,
        place: deal.brief?.location ?? "",
        company: deal.brief?.company,
        deals: [deal.id],
      });
    }
  const allowed = new Set(
    nodes
      .filter((n) => n.kind === "contact" || n.kind === "member")
      .map((n) => n.id),
  );
  for (const n of nodes)
    if (n.links) n.links = n.links.filter((e) => allowed.has(e.target));
  const network = { nodes, requests, archived };
  return c.a.role === "X" ? projectDirectory(c, network) : network;
}

function readLinks(p: Input, network: NetworkData, id: string) {
  if (!p.has("links") || (Array.isArray(p.raw.links) && !p.raw.links.length))
    return [];
  const used = new Set<string>();
  return p.rows("links", 20).map((r) => {
    const target = r.id("target"),
      label = r.text("label", 60);
    check(
      network.nodes.some(
        (n) => n.id === target && (n.kind === "member" || n.kind === "contact"),
      ),
    );
    assert(target !== id, "ไม่สามารถเชื่อมรายชื่อกับตัวเองได้");
    const pair = JSON.stringify([target, label]);
    assert(!used.has(pair), "ความสัมพันธ์นี้ซ้ำกับที่เลือกแล้ว");
    used.add(pair);
    return { target, label };
  });
}

export function networkCommand(
  c: Ctx,
  d: OfficeData,
  action: string,
  p: Input,
  ai?: Evidence,
) {
  const network = d.network;
  check(network);
  rejectAttribution(p);
  if (ai) check(action === "network.log" && p.raw.knowledge === true);
  if (
    [
      "network.central",
      "network.log",
      "network.link",
      "network.import",
      "network.gap",
    ].includes(action)
  )
    return centralCommand(c, network, action, p, ai);
  if (action === "network.outcome")
    return respondCentral(c, network, action, p);
  if (action === "network.reply") {
    const id = p.id();
    const visible = network.requests.find((r) => r.id === id);
    check(visible?.incoming);
    if (visible.central) return respondCentral(c, network, action, p);
    const item = found(c.f.get<Intro>("networkIntro", id));
    fresh(item.status === "pending", "คำขอนี้ได้รับคำตอบแล้ว");
    const status = p.one("status", ["accepted", "declined"]);
    const reply = publicText(p.text("reply", 300, true));
    c.f.set<Intro>("networkIntro", id, {
      ...item,
      status,
      reply,
      repliedAt: now(),
    });
    return {
      id,
      message:
        status === "accepted" ? "รับช่วยประสานแล้ว" : "แจ้งผู้ขอแล้วว่ายังไม่สะดวก",
    };
  }
  if (action === "network.restore") {
    const id = p.id();
    const row = found(
      network.archived?.find((r) => r.id === id),
      stale,
    );
    fresh(row.version === p.num("version", 0, 1e9), stale);
    const contact = found(c.f.get<Contact>("networkContact", id));
    c.f.set<Contact>("networkContact", id, {
      ...contact,
      archived: false,
      audit: [
        change(c, "คืนรายชื่อส่วนตัว", { fields: ["สถานะรายชื่อ"] }),
        ...(contact.audit ?? []),
      ],
      listing: undefined,
      version: row.version + 1,
    });
    return { id, message: "คืนเป็นรายชื่อส่วนตัวแล้ว" };
  }
  const key = p.id("id", action === "network.save");
  const node = key
    ? found(
        network.nodes.find((n) => n.id === key),
        stale,
      )
    : undefined;
  if (action === "network.contribute") {
    check(node?.kind === "contact");
    const contact = found(c.f.get<Contact>("networkContact", node.id));
    check(mine(c, contact.by));
    const result = contribute(c, node, p);
    c.f.set<Contact>("networkContact", contact.id, {
      ...contact,
      contributed: true,
      audit: [
        change(c, "ยืนยันหัวข้อให้บริษัท", { fields: ["การส่งหัวข้อเข้าฐานกลาง"] }),
        ...(contact.audit ?? []),
      ],
      version: contact.version + 1,
    });
    return result;
  }
  if (action === "network.request") {
    if (node?.central) return requestCentral(c, node, p);
    check(node?.kind === "shared");
    fresh(node.version === p.num("version", 0, 1e9), stale);
    fresh(
      !network.requests.some(
        (r) => r.node === key && !r.incoming && r.status === "pending",
      ),
      "ส่งคำขอแล้ว กำลังรอคำตอบ",
    );
    const id = uid();
    c.f.set<Intro>("networkIntro", id, {
      id,
      listing: key,
      topic: node.topic,
      from: actor(c),
      at: now(),
      status: "pending",
      message: publicText(p.text("message", 300)),
    });
    return { id, message: "ส่งคำขอให้ผู้ประสานแล้ว" };
  }
  check(
    !node ||
      node.kind === "contact" ||
      (node.kind === "member" && node.enrollment && c.a.role === "X"),
  );
  const editVersion = node?.personal?.version ?? node?.version ?? 0;
  if (node) fresh(editVersion === p.num("version", 0, 1e9), stale);
  const id = key || uid(),
    version = editVersion + 1;
  const prior =
    node?.kind === "contact"
      ? found(c.f.get<Contact>("networkContact", id))
      : undefined;
  if (action === "network.archive") {
    check(prior);
    c.f.set<Contact>("networkContact", id, {
      ...prior,
      version,
      listing: undefined,
      archived: true,
      audit: [
        change(c, "เก็บรายชื่อ", {
          fields: prior.listing ? ["สถานะรายชื่อ", "การแชร์หัวข้อ"] : ["สถานะรายชื่อ"],
        }),
        ...(prior.audit ?? []),
      ],
    });
    return { id, message: "เก็บรายชื่อออกจากเครือข่ายแล้ว" };
  }
  check(action === "network.save");
  const isMember = node?.kind === "member";
  // A note patch must not replace the rest of an entry with empty form
  // defaults, or copy the organization's fields into a personal notebook.
  const previous = isMember
    ? c.f.get<Annotation>("networkMember", memberKey(c, id))
    : prior;
  const edit = (field: string, limit: number, value?: string) =>
    p.has(field) ? p.text(field, limit, true) : (value ?? "");
  const topic = edit("topic", 100, previous?.topic),
    place = edit("place", 80, previous?.place);
  const base: Annotation = {
    version,
    topic,
    place,
    lastContact: networkDate(edit("lastContact", 10, previous?.lastContact)),
    note: edit("note", 5000, previous?.note),
    links: p.has("links") ? readLinks(p, network, id) : (previous?.links ?? []),
  };
  const deals = p.has("deals")
    ? p.ids("deals", true, 20)
    : (prior?.deals ?? []);
  const shared = p.has("shared") ? p.bool("shared") : !!prior?.listing;
  if (isMember) {
    check(!shared && !deals.length);
    const diff = difference(c, previous ?? {}, base);
    if (!diff.fields.length) return { id, message: "ข้อมูลตรงกับที่บันทึกไว้แล้ว" };
    base.audit = [
      change(c, "แก้ไขสมุดส่วนตัวของสมาชิก", diff),
      ...(previous?.audit ?? []),
    ];
    c.f.set<Annotation>("networkMember", memberKey(c, id), base);
    return { id, message: "บันทึกข้อมูลเครือข่ายของสมาชิกแล้ว" };
  }
  if (p.has("deals"))
    check(
      deals.every((key) =>
        d.deals.some((t) => t.id === key && t.contactAllowed && !t.paused),
      ),
      "ดีลนี้ปิดหรือเปลี่ยนสิทธิ์แล้ว กรุณาเลือกดีลอีกครั้ง",
    );
  const name = edit("name", 120, prior?.name),
    company = edit("company", 160, prior?.company);
  assert(name, "กรุณาระบุชื่อ");
  const position = edit("position", 100, prior?.position);
  if (shared) {
    assert(topic, "กรุณาระบุเรื่องที่ช่วยได้ก่อนเปิดให้ทีมค้นหา");
    const summary = publicText(topic + " " + place).toLowerCase();
    assert(
      ![name, company].some(
        (s) => s.length >= 3 && summary.includes(s.toLowerCase()),
      ),
      "ระบุเฉพาะเรื่องที่ช่วยได้และพื้นที่ โดยเว้นชื่อบุคคลและบริษัท",
    );
  }
  // Revoke the old listing on unshare or change of public subject. A stale
  // request cannot attach itself to a different offer or another contact.
  const listing = shared
    ? prior?.listing &&
      prior.topic === topic &&
      prior.place === place &&
      prior.name === name &&
      prior.company === company
      ? prior.listing
      : uid()
    : undefined;
  const next: Contact = {
    ...base,
    id,
    by: actor(c),
    contributed: prior?.contributed,
    channel: p.has("channel") ? p.text("channel", 160, true) : prior?.channel,
    name,
    company,
    position,
    listing,
    deals,
  };
  const diff = difference(c, prior ?? {}, next);
  if (!diff.fields.length) return { id, message: "ข้อมูลตรงกับที่บันทึกไว้แล้ว" };
  next.audit = [
    change(c, prior ? "แก้ไขรายชื่อส่วนตัว" : "เพิ่มรายชื่อส่วนตัว", diff),
    ...(prior?.audit ?? []),
  ];
  c.f.set<Contact>("networkContact", id, next);
  return {
    id,
    message: shared
      ? "บันทึกและเปิดให้ทีมค้นหัวข้อแล้ว"
      : prior?.listing
        ? "หยุดแชร์หัวข้อแล้ว"
        : "บันทึกรายชื่อส่วนตัวแล้ว",
  };
}
