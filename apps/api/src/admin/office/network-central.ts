import type {
  CommandResponse,
  NetworkChange,
  NetworkData,
  NetworkEvent,
  NetworkLink,
  NetworkNode,
} from "@c2t/types/office";
import { assert, check, found, fresh, now, uid, type Ctx } from "./facts.js";
import { Input } from "./input.js";
import {
  change,
  difference,
  linkDifference,
  rejectAttribution,
  type Evidence,
} from "./network-audit.js";
import {
  entryKind,
  introKind,
  networkDate,
  normalize,
  publicText,
  staffLabel,
  stale,
  type Entry,
  type Introduction,
} from "./network-directory.js";

const keyOf = (entry: Pick<NetworkNode, "name" | "company">) =>
  JSON.stringify([normalize(entry.name), normalize(entry.company)]);
const visible = (network: NetworkData, id: string) =>
  found(
    network.nodes.find((n) => n.id === id),
    stale,
  );

function blank(c: Ctx, kind: Entry["kind"], id: string = uid()): Entry {
  return {
    id,
    kind,
    version: 0,
    topic: "",
    place: "",
    cohort: c.cohort,
    links: [],
    events: [],
    primary: "root",
    availability: "check",
  };
}

function editEntry(c: Ctx, node: NetworkNode, p: Input) {
  check(node.central || node.kind === "member");
  fresh(node.version === p.num("version", 0, 1e9), stale);
  const entry = c.sys.get<Entry>(entryKind, node.id);
  if (entry)
    return { ...entry, primary: node.primary ?? "root", backup: node.backup };
  check(node.kind === "member" && c.a.role === "X");
  return { ...blank(c, "member", node.id), version: node.version };
}

// Store the immutable change description alongside the current record.
// Knowledge entries and legacy interactions keep their own body once, with
// the same server id as their audit entry. No note text enters the audit.
function store(
  c: Ctx,
  row: Entry,
  description: string,
  diff: Pick<NetworkChange, "fields" | "changes">,
  options: {
    event?: Pick<NetworkEvent, "text" | "date" | "knowledge" | "outcome">;
    linkTarget?: string;
    ai?: Evidence;
  } = {},
) {
  const record = change(c, description, diff, options.ai);
  const { id, at, by } = record;
  const audit = [
    { ...record, linkTarget: options.linkTarget },
    ...(row.audit ?? []),
  ];
  const events = options.event
    ? [{ id, at, by, ...options.event }, ...row.events]
    : row.events;
  c.sys.set<Entry>(entryKind, row.id, {
    ...row,
    version: row.version + 1,
    audit,
    events,
  });
}

function uniqueEntry(
  c: Ctx,
  network: NetworkData,
  p: Input,
  existing?: Entry,
): Entry {
  rejectAttribution(p);
  const kind = p.one("kind", ["person", "organization", "member", "route"]);
  check(
    existing
      ? kind === existing.kind
      : kind === "person" || kind === "organization",
  );
  const row = existing ?? blank(c, kind);
  const primary = p.has("primary")
    ? p.id("primary", true) || "root"
    : row.primary;
  const backup = p.has("backup") ? p.id("backup", true) : row.backup;
  for (const grant of [primary, backup]) {
    if (!grant || grant === "root") continue;
    check(
      kind !== "member" &&
        (row.cohort === c.cohort
          ? c.staff.some(
              (s) => s.id === grant && (s.role === "R" || s.role === "L"),
            )
          : (grant === row.primary || grant === row.backup) &&
            network.coordinators?.some((s) => s.id === grant)),
      "เลือกผู้ดูแลที่ยังทำงานอยู่ในรุ่นต้นทาง หรือเลือก Root Admin",
    );
  }
  assert(primary !== backup, "เลือกผู้รับช่วงที่ต่างจากผู้ดูแลหลัก");
  const edit = (field: keyof Entry, limit: number) =>
    p.has(field) ? p.text(field, limit, true) : String(row[field] ?? "");
  const editableIdentity = kind === "person" || kind === "organization";
  const name = editableIdentity ? edit("name", 120) : undefined;
  const company = editableIdentity ? edit("company", 160) : undefined;
  if (editableIdentity) assert(name, "กรุณาระบุชื่อ");
  const topic = edit("topic", 160),
    place = edit("place", 80);
  if (kind === "route") {
    assert(topic, "ระบุเรื่องที่ช่วยได้");
    publicText(topic + " " + place);
  }
  return {
    ...row,
    name,
    company,
    primary,
    backup,
    topic,
    place,
    position: edit("position", 100),
    aliases: edit("aliases", 300),
    need: edit("need", 500),
    source: edit("source", 160),
    note: edit("note", 5000),
    via: kind === "route" ? row.via : edit("via", 120),
    channel: kind === "route" ? row.channel : edit("channel", 160),
    lastContact: networkDate(edit("lastContact", 10)),
    availability: p.has("availability")
      ? p.one("availability", ["ready", "check", "closed"])
      : row.availability,
  };
}

function saveCentral(c: Ctx, network: NetworkData, p: Input) {
  check(c.a.role === "X");
  const id = p.id("id", true);
  const original = id ? editEntry(c, visible(network, id), p) : undefined;
  const row = uniqueEntry(c, network, p, original);
  if (row.name && (!original || keyOf(original) !== keyOf(row)))
    fresh(
      !network.nodes.some(
        (n) =>
          (n.central || n.kind === "member") &&
          n.id !== row.id &&
          keyOf(n) === keyOf(row),
      ),
      "มีชื่อนี้และบริษัทเดียวกันในทะเบียนแล้ว กรุณาตรวจรายการเดิม",
    );
  const diff = difference(c, original ?? blank(c, row.kind, row.id), row);
  if (!diff.fields.length)
    return { id: row.id, message: "ข้อมูลตรงกับที่บันทึกไว้แล้ว" };
  const message = !original
    ? "เพิ่มข้อมูลในทะเบียนกลางแล้ว"
    : diff.fields.length === 1 && original.note !== row.note
      ? original.note
        ? "แก้ไขโน้ตหลัก"
        : "เขียนโน้ตหลัก"
      : original.primary !== row.primary || original.backup !== row.backup
        ? "ปรับผู้ดูแลและการรับช่วงแล้ว"
        : original.availability !== row.availability
          ? "ปรับความพร้อมรับการแนะนำแล้ว"
          : "แก้ไขข้อมูลในทะเบียนกลางแล้ว";
  store(c, row, message, diff);
  return { id: row.id, message };
}

function importCentral(c: Ctx, network: NetworkData, p: Input) {
  check(c.a.role === "X");
  assert(p.bool("confirm"), "ยืนยันสิทธิ์นำข้อมูลชุดนี้เข้าเครือข่ายก่อน");
  const known = new Set(
    network.nodes.filter((n) => n.central || n.kind === "member").map(keyOf),
  );
  const rows = p.rows("rows", 50).map((input, i) => {
    input.one("kind", ["person", "organization"]);
    input.text("source", 160);
    const row = {
      ...uniqueEntry(c, network, input),
      availability: "check" as const,
    };
    const key = keyOf(row);
    fresh(
      !known.has(key),
      "แถวที่ " + (i + 1) + " มีชื่อและบริษัทซ้ำ กรุณาตรวจข้อมูลก่อนนำเข้า",
    );
    known.add(key);
    return row;
  });
  for (const row of rows)
    store(c, row, "นำเข้ารายชื่อ", difference(c, blank(c, row.kind, row.id), row));
  return {
    id: rows[0]!.id,
    count: rows.length,
    message: "นำเข้าทะเบียนกลาง " + rows.length + " รายการแล้ว",
  };
}

// Copy only explicitly approved fields. The durable directory has an independent
// id and a separate person for the introducer, never the private party's details.
export function contribute(c: Ctx, node: NetworkNode, p: Input) {
  check((c.a.role === "B" || c.a.role === "X") && node.kind === "contact");
  fresh(node.version === p.num("version", 0, 1e9) && !node.contributed, stale);
  assert(p.bool("confirm"), "ยืนยันให้บริษัทใช้เส้นทางนี้ต่อได้");
  const topic = p.text("topic", 160),
    place = p.text("place", 80, true);
  const summary = normalize(publicText(topic + " " + place));
  const channel = p.text("channel", 160);
  const contact = normalize(channel);
  const compact = (s: string) => s.replace(/[()+.-]/gu, "");
  const privateChannel = compact(normalize(node.channel));
  assert(
    ![node.name, node.company].some(
      (s) => s && (summary.includes(normalize(s)) || contact === normalize(s)),
    ),
    "ระบุเฉพาะหัวข้อและพื้นที่ โดยเว้นชื่อและบริษัทของคนรู้จัก",
  );
  assert(
    !privateChannel ||
      (!compact(contact).includes(privateChannel) &&
        !compact(summary).includes(privateChannel)),
    "ระบุช่องทางติดต่อของคุณเอง ไม่ใช้ช่องทางส่วนตัวของคนรู้จัก",
  );
  const via = staffLabel(c.a.name, c.a.title);
  const isBD = c.a.role === "B";
  const existing = c.sys
    .list<Entry>(entryKind)
    .find(
      (n) =>
        n.kind === "person" &&
        n.introducer?.account === c.a.id &&
        n.cohort === c.cohort,
    );
  const person = existing?.id ?? uid();
  const introducer = { account: c.a.id, grant: c.a.grant, person, bd: isBD };
  if (!existing)
    store(
      c,
      {
        ...blank(c, "person", person),
        name: via,
        source: "ผู้แนะนำของ C2T",
        introducer,
      },
      "ยืนยันเป็นผู้แนะนำให้ C2T",
      { fields: ["ชื่อ", "ที่มา", "ผู้แนะนำ"] },
    );
  else if (existing.introducer?.grant !== c.a.grant)
    store(c, { ...existing, introducer }, "ยืนยันการเป็นผู้แนะนำอีกครั้ง", {
      fields: ["ผู้แนะนำ"],
    });
  const source = "ยืนยันให้บริษัทประสานผ่านผู้แนะนำต่อได้";
  const route = {
    ...blank(c, "route"),
    topic,
    place,
    via,
    channel,
    source,
    introducer,
    links: [{ id: uid(), target: person, label: "แนะนำผ่าน", source }],
    availability: "ready" as const,
  };
  store(c, route, source, difference(c, blank(c, "route", route.id), route));
  return { id: node.id, message: "ส่งหัวข้อและเส้นทางให้ C2T แล้ว" };
}

function updateLink(c: Ctx, network: NetworkData, row: Entry, p: Input) {
  check(c.a.role === "X");
  const input = new Input(p.raw.link);
  rejectAttribution(input);
  const target = input.id("target"),
    id = input.id("id", true);
  check(
    network.nodes.some(
      (n) => n.id === target && (n.central || n.kind === "member"),
    ),
  );
  assert(row.id !== target, "เชื่อมกับรายการอื่นที่ไม่ใช่ตัวเอง");
  const prior = id
    ? found(
        row.links.find((link) => link.id === id),
        stale,
      )
    : undefined;
  check(
    !(prior && row.kind === "route" && row.links[0]?.id === id),
    "คงเส้นทางผ่านผู้แนะนำเดิมไว้",
  );
  const link: NetworkLink = {
    id: id || uid(),
    target,
    label: input.text("label", 60),
    level: input.text("level", 80, true),
    source: input.text("source", 160, true),
    detail: input.text("detail", 500, true),
    start: networkDate(input.text("start", 10, true)),
    end: networkDate(input.text("end", 10, true)),
  };
  assert(
    !link.end || !link.start || link.start <= link.end,
    "วันสิ้นสุดต้องไม่มาก่อนวันเริ่ม",
  );
  fresh(
    !row.links.some(
      (l) =>
        l.id !== id &&
        l.target === target &&
        normalize(l.label) === normalize(link.label) &&
        !l.end &&
        !link.end,
    ),
    "มีความสัมพันธ์นี้อยู่แล้ว",
  );
  const diff = linkDifference(prior, link);
  if (!diff.fields.length)
    return { id: row.id, message: "ข้อมูลตรงกับที่บันทึกไว้แล้ว" };
  const links = prior
    ? row.links.map((l) => (l.id === id ? link : l))
    : [...row.links, link];
  const message =
    link.end && link.end !== prior?.end
      ? "บันทึกวันสิ้นสุดความสัมพันธ์แล้ว"
      : prior
        ? "แก้ไขความสัมพันธ์แล้ว"
        : "เพิ่มความสัมพันธ์แล้ว";
  store(c, { ...row, links }, message, diff, { linkTarget: target });
  return { id: row.id, message };
}

export function requestCentral(c: Ctx, node: NetworkNode, p: Input) {
  check(c.a.role !== "B" && node.central);
  fresh(node.version === p.num("version", 0, 1e9), stale);
  check(node.canRequest, "เส้นทางนี้ยังไม่พร้อมรับคำขอแนะนำ");
  fresh(
    !c.sys
      .list<Introduction>(introKind)
      .some(
        (r) =>
          r.node === node.id &&
          r.from.account === c.a.id &&
          r.status !== "declined" &&
          !r.outcome,
      ),
    "มีคำขอที่ยังไม่จบอยู่แล้ว",
  );
  const id = uid();
  c.sys.set<Introduction>(introKind, id, {
    id,
    node: node.id,
    topic: node.topic || node.name || "ประสานงาน",
    from: {
      account: c.a.id,
      grant: c.a.grant,
      name: staffLabel(c.a.name, c.a.title),
    },
    message: publicText(p.text("message", 300)),
    at: now(),
    status: "pending",
  });
  return { id, message: "ส่งให้ผู้ดูแลภายในแล้ว" };
}

export function respondCentral(
  c: Ctx,
  network: NetworkData,
  action: string,
  p: Input,
) {
  const id = p.id();
  const item = network.requests.find((r) => r.id === id);
  check(item?.central && item.incoming);
  const request = found(c.sys.get<Introduction>(introKind, id), stale);
  const row = found(c.sys.get<Entry>(entryKind, request.node), stale);
  if (action === "network.reply") {
    fresh(request.status === "pending", "คำขอนี้ได้รับคำตอบแล้ว");
    const status = p.one("status", ["accepted", "declined"]);
    check(
      status === "declined" || row.availability === "ready",
      "เส้นทางนี้ไม่พร้อมรับคำขอแล้ว",
    );
    c.sys.set<Introduction>(introKind, id, {
      ...request,
      status,
      reply: publicText(p.text("reply", 300, true)),
      repliedAt: now(),
    });
    return {
      id,
      message: status === "accepted" ? "รับประสานแล้ว" : "แจ้งผู้ขอแล้วว่ายังไม่สะดวก",
    };
  }
  check(action === "network.outcome");
  fresh(
    request.status === "accepted" && !request.outcome,
    "รับเรื่องก่อนบันทึกผล และบันทึกได้ครั้งเดียว",
  );
  const outcome = p.one("outcome", ["introduced", "unreachable", "declined"]);
  check(
    outcome !== "introduced" || row.availability === "ready",
    "เส้นทางนี้ไม่พร้อมให้แนะนำแล้ว",
  );
  c.sys.set<Introduction>(introKind, id, {
    ...request,
    outcome,
    repliedAt: now(),
  });
  const summary = {
    introduced: "แนะนำแล้ว",
    unreachable: "ยังติดต่อไม่ได้",
    declined: "ไม่สะดวก",
  }[outcome];
  store(
    c,
    row,
    "บันทึกผลการประสาน",
    { fields: ["ผลการประสาน"] },
    {
      event: { text: "ผลการประสาน · " + summary, outcome },
    },
  );
  return { id, message: "บันทึกผลแล้ว · " + summary };
}

export function centralCommand(
  c: Ctx,
  network: NetworkData,
  action: string,
  p: Input,
  ai?: Evidence,
): CommandResponse {
  check(c.a.role === "X" || c.a.role === "R" || c.a.role === "L");
  if (action === "network.central") return saveCentral(c, network, p);
  if (action === "network.import") return importCentral(c, network, p);
  if (action === "network.gap") {
    const topic = publicText(p.text("topic", 160)),
      place = publicText(p.text("place", 80, true));
    const key = JSON.stringify([c.cohort, normalize(topic), normalize(place)]);
    const prior = c.sys.get<{ id: string; count: number }>("networkGap", key);
    const id = prior?.id ?? uid();
    c.sys.set("networkGap", key, {
      id,
      cohort: c.cohort,
      topic,
      place,
      count: (prior?.count ?? 0) + 1,
      at: now(),
    });
    return { id, message: "บันทึกความต้องการที่ยังหาไม่ได้แล้ว" };
  }
  const row = editEntry(c, visible(network, p.id()), p);
  if (action === "network.link") return updateLink(c, network, row, p);
  check(action === "network.log");
  const text = p.text("text", 2000);
  if (p.bool("knowledge")) {
    assert(!p.has("date"), "โน้ตไม่ใช้วันที่ติดต่อ");
    store(
      c,
      row,
      "เพิ่มโน้ต",
      { fields: ["โน้ต"] },
      {
        event: { text, knowledge: true },
        ai,
      },
    );
    return { id: row.id, message: "เพิ่มโน้ตแล้ว" };
  }
  const date = networkDate(p.text("date", 10));
  const next = {
    ...row,
    lastContact:
      row.lastContact && row.lastContact > date ? row.lastContact : date,
  };
  const diff = difference(c, row, next);
  diff.fields.unshift("บันทึกการพูดคุย");
  store(c, next, "บันทึกการพูดคุย", diff, { event: { text, date } });
  return { id: row.id, message: "บันทึกการพูดคุยแล้ว" };
}
