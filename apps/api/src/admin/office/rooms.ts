import type {
  ChatData,
  ChatThread,
  ChatPost,
  RoomReport,
  RoomPerson,
  OfficeAttachment,
  CommandResponse,
  Dimension,
} from "@c2t/types/office";
import {
  type Ctx,
  type Facts,
  uid,
  now,
  meta,
  check,
  assert,
  eventMeta,
  found,
  fresh,
} from "./facts.js";
import type { Input } from "./input.js";
import { storeChatMedia } from "./attachments.js";
type Mate = {
  id: string;
  joined: string;
  helper?: boolean;
  removed?: boolean;
  mutedTo?: string;
};
type Room = {
  id: string;
  kind: "main" | "class" | "circle";
  name: string;
  group?: string;
  revision: number;
  people: Mate[];
  invites: string[];
  captain?: string;
  manager?: string;
  backup?: string;
  pinned?: string;
  frozen?: boolean;
};
type RoomMessage = {
  id: string;
  room: string;
  by: string;
  name: string;
  staff: boolean;
  at: string;
  text: string;
  hidden?: boolean;
  quote?: string;
  file?: OfficeAttachment;
  stickerId?: string;
  event?: string;
  mention?: string;
};
type Finding = RoomReport & {
  from: string;
  authorId: string;
  judgeId?: string;
  authorAccount?: string;
};
type Marker = { muted?: boolean; last?: string };
const operating = ["X", "P", "L"];
const moderators = ["R", "L", "H", "P", "C"];
const actor = (c: Ctx) => (c.a.role === "M" ? c.a.id : "staff:" + c.a.id);
const quiet = (p?: Mate) => !!p?.mutedTo && p.mutedTo > now();
const hasGroups = (f: Facts) => meta(f).features.includes("groups");
const allowCircles = (f: Facts) =>
  meta(f).features.includes("circles") &&
  meta(f).features.includes("community");
const baseRoom = (c: Ctx, id: string, name: string, group?: string): Room => {
  const prior = c.f.get<Room>("room", id);
  return {
    people: [],
    invites: [],
    revision: 0,
    ...prior,
    id,
    name,
    kind: group ? "class" : "main",
    group,
  };
};
// Never keep a revoked manager in the editable room configuration. A
// previously authorised backup can continue without a new grant.
export function releaseRoomDuties(f: Facts, grant: string) {
  for (const room of f.list<Room>("room")) {
    if (
      room.kind === "circle" ||
      (room.manager !== grant && room.backup !== grant)
    )
      continue;
    const next = room.manager === grant ? room.backup : room.manager;
    f.set("room", room.id, {
      ...room,
      manager: next === grant ? undefined : next,
      backup: undefined,
      revision: (room.revision || 0) + 1,
    });
  }
}
export type Directory = {
  people: Map<string, { name: string; from: string }>;
  groups: Map<string, string>;
  joined: Map<string, { group: string; at: string }>;
};
export async function directory(c: Ctx): Promise<Directory> {
  const where = { cohortId: c.cohort };
  const people = await c.tx.enrollment.findMany({
    where: { ...where, status: "approved" },
    select: {
      id: true,
      createdAt: true,
      member: { select: { displayName: true } },
    },
  });
  const groups = await c.tx.publishedGroup.findMany({ where });
  const joined = await c.tx.publishedGroupMembership.findMany({ where });
  return {
    people: new Map(
      people.map((m) => [
        m.id,
        { name: m.member.displayName, from: m.createdAt?.toISOString() || "" },
      ]),
    ),
    groups: new Map(groups.map((g) => [g.groupId, g.name])),
    joined: new Map(
      joined.map((t) => [
        t.enrollmentId,
        { group: t.groupId, at: t.joinedAt.toISOString() },
      ]),
    ),
  };
}
function roomList(c: Ctx, d: Directory) {
  const rooms: Room[] = [];
  if (meta(c.f).features.includes("community"))
    rooms.push(
      baseRoom(
        c,
        "main." + c.cohort,
        meta(c.f).state === "alumni" ? "ห้องศิษย์เก่า" : "ห้องหลักประจำรุ่น",
      ),
    );
  if (hasGroups(c.f))
    for (const [id, label] of d.groups)
      rooms.push(baseRoom(c, "class." + id, label, id));
  if (allowCircles(c.f))
    rooms.push(...c.f.list<Room>("room").filter((r) => r.kind === "circle"));
  return rooms;
}
function postsByRoom(f: Facts) {
  const groups = new Map<string, RoomMessage[]>();
  for (const post of f.list<RoomMessage>("chatPost")) {
    const rows = groups.get(post.room);
    if (rows) rows.push(post);
    else groups.set(post.room, [post]);
  }
  return groups;
}
function policy(c: Ctx, d: Directory, r: Room, posts?: RoomMessage[]) {
  const type = r.kind === "circle",
    member = c.a.role === "M";
  const admin = !type && operating.includes(c.a.role);
  const lead = (id?: string) =>
    c.staff.find((s) => s.id === id && moderators.includes(s.role));
  const manager = lead(r.manager),
    backup = lead(r.backup);
  const assigned = !type && [manager?.id, backup?.id].includes(c.a.grant);
  const eligible = (id: string) =>
    d.people.has(id) &&
    (type || !r.group || d.joined.get(id)?.group === r.group);
  const entries = type
    ? r.people.filter((p) => eligible(p.id))
    : Array.from(d.people.keys())
        .filter(eligible)
        .map((id) => {
          const previous = r.people.find((p) => p.id === id);
          const from = r.group ? d.joined.get(id)!.at : d.people.get(id)!.from;
          return {
            ...previous,
            id,
            joined: previous && previous.joined > from ? previous.joined : from,
          };
        });
  const roster = entries.filter((p) => !p.removed);
  const me = member ? roster.find((p) => p.id === c.a.id) : undefined;
  const owner = !!me && r.captain === c.a.id;
  const invited =
    member && type && !me && r.invites.includes(c.a.id) && eligible(c.a.id);
  const control = admin || assigned || owner || !!me?.helper;
  const allowed = admin || assigned || !!me;
  const noOwner = type && !roster.some((p) => p.id === r.captain);
  const frozen =
    r.frozen ||
    noOwner ||
    (!type && meta(c.f).state === "alumni" && !manager && !backup);
  const since = member ? me?.joined || now() : "";
  const messages = allowed
    ? (posts ?? c.f.list<RoomMessage>("chatPost"))
        .filter((p) => p.room === r.id && (p.at >= since || p.id === r.pinned))
        .sort((a, b) => a.at.localeCompare(b.at))
    : [];
  const denied = frozen
    ? "ห้องนี้อ่านได้อย่างเดียว"
    : quiet(me)
      ? "พักการโพสต์ถึง " + me!.mutedTo
      : "";
  return {
    messages,
    allowed,
    control,
    admin,
    entries,
    roster,
    member,
    owner,
    me,
    invited,
    manager,
    backup,
    eligible,
    denied,
    assigned,
  };
}
function preview(
  c: Ctx,
  r: Room,
  post: RoomMessage,
  visible: ReadonlyMap<string, RoomMessage>,
): ChatPost {
  const self = actor(c) === post.by;
  const hidden = !!post.hidden;
  const quote = post.quote ? visible.get(post.quote) : undefined;
  return {
    id: post.id,
    at: post.at,
    staff: post.staff,
    self,
    name: hidden ? "C2T" : post.name,
    author: hidden ? undefined : post.by,
    hidden,
    text: hidden ? "ข้อความถูกซ่อนโดยผู้ดูแล" : post.text,
    file: hidden ? undefined : post.file,
    stickerId: hidden ? undefined : post.stickerId,
    event: hidden ? undefined : post.event,
    mentioned: !hidden && post.mention === actor(c),
    quote:
      !hidden && quote && !quote.hidden
        ? { id: quote.id, name: quote.name, text: quote.text.slice(0, 150) }
        : undefined,
  };
}
function projectRoom(
  c: Ctx,
  d: Directory,
  r: Room,
  messages: RoomMessage[],
): ChatThread | undefined {
  const p = policy(c, d, r, messages);
  if (!p.allowed && !p.invited) return;
  const sub = r.kind === "circle";
  if (p.invited)
    return {
      id: r.id,
      name: r.name,
      kind: r.kind,
      unread: 0,
      posts: [],
      subtitle: "คำเชิญจาก " + (d.people.get(r.captain || "")?.name || "สมาชิก"),
      last: "",
      awaiting: false,
      invited: true,
      revision: r.revision,
    };
  const marker = c.f.get<Marker>("roomRead", r.id + ":" + c.a.grant);
  // A quoted post must be visible to this reader, including the join date.
  const visible = new Map(
    p.messages.filter((m) => !m.hidden).map((m) => [m.id, m]),
  );
  const posts = p.messages.map((t) => preview(c, r, t, visible));
  const index = posts.findIndex((t) => t.id === marker?.last);
  const unread = posts
    .slice(index + 1)
    .filter((m) => !m.self && !m.hidden).length;
  const members: RoomPerson[] = (p.control ? p.entries : p.roster).map((t) => ({
    id: t.id,
    name: d.people.get(t.id)!.name,
    owner: t.id === r.captain,
    helper: t.helper,
    removed: t.removed,
    mutedTo: p.control || t.id === c.a.id ? t.mutedTo : undefined,
    joined: p.control ? t.joined : undefined,
  }));
  const manager = p.manager || p.backup;
  for (const staff of [p.manager, p.backup])
    if (staff)
      members.push({
        id: "staff:" + staff.account,
        name: staff.name,
        staff: true,
      });
  const subtitle = sub
    ? "กลุ่มย่อย · " + p.roster.length + " คน"
    : (r.kind === "class" ? "กลุ่มเรียน" : "ห้องหลัก") +
      " · " +
      p.roster.length +
      " คน";
  return {
    id: r.id,
    kind: r.kind,
    name: r.name,
    subtitle,
    revision: r.revision,
    posts,
    unread,
    last: posts.at(-1)?.at || "",
    awaiting: false,
    manager: r.manager,
    backup: r.backup,
    managerName: manager?.name,
    backupName: p.manager ? p.backup?.name : undefined,
    captain: r.captain,
    eligible: p.entries.length,
    size: p.roster.length,
    members,
    pinned: posts.find((x) => x.id === r.pinned && !x.hidden),
    readOnly: p.denied,
    control: p.control,
    owner: p.owner,
    manage: p.admin,
    frozen: r.frozen,
    muted: marker?.muted,
    active: p.assigned,
    invitedPeople: p.control ? r.invites : undefined,
  };
}
function canJudge(c: Ctx, x: Finding) {
  return (
    operating.includes(c.a.role) &&
    actor(c) !== x.from &&
    actor(c) !== x.authorId &&
    (x.state !== "appeal" || x.judgeId !== c.a.id)
  );
}
function viewReports(c: Ctx) {
  return c.f
    .list<Finding>("chatReport")
    .flatMap((x): RoomReport[] => {
      const ownPost = x.authorId === actor(c),
        byMe = x.from === actor(c);
      const canReview = canJudge(c, x);
      if (!byMe && !canReview && !(ownPost && x.result)) return [];
      const mine = ownPost || byMe;
      return [
        {
          id: x.id,
          room: x.room,
          label: x.label,
          message: x.message,
          state: x.state,
          at: x.at,
          version: x.version,
          byMe,
          ownPost,
          canReview,
          canAppeal: mine && x.state === "resolved" && !x.appeal,
          reason: byMe || canReview ? x.reason : "ทีมงานตรวจสอบข้อความนี้",
          evidence: x.evidence,
          author: x.author,
          result: x.result,
          decision: x.decision,
          appeal: canReview ? x.appeal : undefined,
        },
      ];
    })
    .sort(
      (a, b) =>
        Number(a.state === "resolved") - Number(b.state === "resolved") ||
        b.at.localeCompare(a.at),
    );
}
export function roomSnapshot(
  c: Ctx,
  d: Directory,
  direct: ChatThread[],
): ChatData {
  const circles = allowCircles(c.f) && c.a.role === "M";
  const messages = postsByRoom(c.f);
  const groups = roomList(c, d)
    .map((r) => projectRoom(c, d, r, messages.get(r.id) ?? []))
    .filter((r): r is ChatThread => !!r);
  const contacts = circles
    ? [...d.people]
        .filter(([id]) => id !== c.a.id)
        .map(([id, p]) => ({ id, name: p.name }))
    : [];
  const agents = operating.includes(c.a.role)
    ? c.staff
        .filter((s) => moderators.includes(s.role))
        .map((s) => ({ id: s.id, name: s.name + " · " + s.role }))
    : [];
  return {
    threads: [...direct, ...groups],
    contacts,
    agents,
    allowCircles: circles,
    reports: viewReports(c),
  };
}
export async function officialTopics(c: Ctx) {
  check(["X", "L"].includes(c.a.role));
  const since = meta(c.f).topicSummary && c.f.get<string>("topics", "since");
  if (!since) return;
  const d = await directory(c);
  const messages = postsByRoom(c.f);
  const rows = roomList(c, d)
    .filter((room) => room.kind === "main" || room.kind === "class")
    .flatMap((room) => policy(c, d, room, messages.get(room.id) ?? []).messages)
    .filter(
      (x) => !x.staff && !x.hidden && x.at >= since && d.people.has(x.by),
    );
  const categories = [
    ["วันเวลาและสถานที่", /เวลา|ที่ไหน|ตาราง|schedule|场地|时间|地点/i],
    ["เอกสารการเรียน", /เอกสาร|สไลด์|slides?|materials?|文件|资料/i],
    ["การเดินทาง", /เดินทาง|จอดรถ|เที่ยวบิน|transport|parking|交通|停车/i],
    ["ความร่วมมือทางธุรกิจ", /พันธมิตร|คู่ค้า|จับคู่|partner|合作|对接/i],
  ] as const;
  return categories.flatMap(([label, pattern]) =>
    new Set(rows.filter((x) => pattern.test(x.text)).map((x) => x.by)).size >= 3
      ? [label]
      : [],
  );
}
export function roomMetrics(c: Ctx, d: Directory): Dimension[] {
  const main = roomList(c, d).filter((r) => r.kind !== "circle");
  const rows = c.f
    .list<RoomMessage>("chatPost")
    .filter((t) => main.some((r) => t.room === r.id) && !t.hidden && !t.staff);
  const active = rows.filter(
    (t) => Date.parse(t.at) > Date.now() - 30 * 86400000,
  );
  const people = new Set(active.map((m) => m.by));
  const flags = c.f.list<Finding>("chatReport");
  const open = flags.filter((x) => x.state !== "resolved");
  return [
    { id: "rooms", name: "ห้องทางการ", value: main.length, unit: "ห้อง" },
    {
      id: "noLeader",
      name: "ยังไม่มีผู้ดูแล",
      value: main.filter(
        (r) =>
          ![r.manager, r.backup].some((g) => c.staff.some((s) => s.id === g)),
      ).length,
      unit: "ห้อง",
    },
    {
      id: "noBackup",
      name: "ไม่มีคนสำรองที่ยังมีสิทธิ์",
      value: main.filter((r) => !c.staff.some((s) => s.id === r.backup)).length,
      unit: "ห้อง",
    },
    {
      id: "activeRooms",
      name: "ห้องมีสมาชิกสนทนาใน 30 วัน",
      value: new Set(active.map((m) => m.room)).size,
      total: main.length,
      unit: "ห้อง",
    },
    {
      id: "roomPeople",
      name: "ผู้ร่วมสนทนา 30 วัน",
      value: [...people].filter((id) => d.people.has(id)).length,
      total: d.people.size,
      unit: "คน",
      note: "คนไม่ซ้ำในห้องทางการ ไม่รวมเจ้าหน้าที่และแชตส่วนตัว",
    },
    {
      id: "issues",
      name: "เรื่องรอตรวจหรือขอทบทวน",
      value: open.length,
      unit: "เรื่อง",
    },
    ...(open.length
      ? [
          {
            id: "wait",
            name: "เรื่องค้างนานที่สุด",
            value: Math.floor(
              (Date.now() - Math.min(...open.map((x) => Date.parse(x.at)))) /
                60000,
            ),
            unit: "นาที",
          },
        ]
      : []),
  ];
}
export async function checkRoomFile(c: Ctx, id: string) {
  const row = found(c.f.get<RoomMessage>("chatPost", id));
  const d = await directory(c);
  const room = found(roomList(c, d).find((r) => r.id === row.room));
  check(
    !row.hidden && policy(c, d, room).messages.some((t) => t.id === row.id),
  );
}
function record(c: Ctx, row: Room, fields: Partial<Room>) {
  return c.f.set<Room>("room", row.id, {
    ...row,
    ...fields,
    revision: row.revision + 1,
  });
}
function regulate(c: Ctx, r: Room, t: Mate, action: string, p: Input) {
  const room = policyChange(t, action, p);
  record(c, r, { people: [...r.people.filter((x) => x.id !== t.id), room] });
}
function policyChange(t: Mate, action: string, p: Input): Mate {
  if (action === "remove") return { ...t, removed: true, helper: false };
  if (action === "restore")
    return {
      ...t,
      removed: false,
      mutedTo: undefined,
      joined: t.removed ? now() : t.joined,
    };
  if (action === "mute") return { ...t, mutedTo: p.date("until", false, true) };
  return { ...t, helper: action === "helper" };
}
async function resolve(c: Ctx, d: Directory, p: Input, action: string) {
  const id = p.id("report");
  const x = found(c.f.get<Finding>("chatReport", id));
  fresh(x.version === p.num("version", 1, 1e9));
  const reason = p.text("reason", 500);
  if (action === "room.appeal") {
    check(actor(c) === x.from || actor(c) === x.authorId);
    fresh(!x.appeal && x.state === "resolved");
    c.f.set<Finding>("chatReport", id, {
      ...x,
      appeal: reason,
      state: "appeal",
      version: x.version + 1,
    });
    return { id, message: "ส่งให้ผู้ตรวจคนอื่นทบทวนแล้ว" };
  }
  check(canJudge(c, x));
  fresh(x.state === "pending" || x.state === "appeal");
  const decision = p.one("decision", [
    "warn",
    "hide",
    "mute",
    "remove",
    "restore",
    "clear",
  ]);
  const post = found(c.f.get<RoomMessage>("chatPost", x.message));
  const r =
    roomList(c, d).find((t) => t.id === x.room) ??
    c.f.get<Room>("room", x.room);
  if (decision === "mute" || decision === "remove") {
    check(!post.staff && !!r, "ต้องเปลี่ยนสิทธิ์เจ้าหน้าที่ผ่านผู้ดูแลระบบ");
    const t = found(policy(c, d, r).roster.find((t) => t.id === post.by));
    regulate(c, r, t, decision, p);
  }
  if (decision === "hide" || decision === "restore")
    c.f.set("chatPost", post.id, { ...post, hidden: decision === "hide" });
  if (
    decision === "restore" &&
    r &&
    x.decision &&
    ["mute", "remove"].includes(x.decision)
  ) {
    const t = policy(c, d, r).entries.find((t) => t.id === post.by);
    if (t) regulate(c, r, t, "restore", p);
  }
  const value: Finding = {
    ...x,
    result: reason,
    state: "resolved",
    decision,
    judgeId: c.a.id,
    judge: c.a.name,
    version: x.version + 1,
  };
  c.f.set("chatReport", id, value);
  c.f.set("chatDecision", uid(), {
    id,
    judge: c.a.id,
    at: now(),
    reason,
    decision,
  });
  return { id, message: "บันทึกผลแล้ว ผู้เกี่ยวข้องดูผลได้ในแชต" };
}
export async function roomCommand(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, f } = c;
  const d = await directory(c);
  const self = actor(c);
  if (action === "room.decide" || action === "room.appeal")
    return resolve(c, d, p, action);
  if (action === "room.create") {
    check(a.role === "M" && allowCircles(f) && d.people.has(a.id));
    const id = "circle." + uid(),
      name = p.text("name", 72),
      invites = p.ids("ids", false, 100);
    check(invites.every((t) => d.people.has(t) && t !== a.id));
    const count = f
      .list<Room>("room")
      .filter(
        (r) => r.kind === "circle" && r.captain === a.id && r.name === name,
      );
    assert(!count.length, "คุณมีห้องชื่อนี้อยู่แล้ว");
    f.set<Room>("room", id, {
      kind: "circle",
      name,
      revision: 1,
      people: [{ id: a.id, joined: now() }],
      invites,
      captain: a.id,
      id,
    });
    return { id, message: "สร้างห้องและส่งคำเชิญแล้ว" };
  }
  const room = found(roomList(c, d).find((r) => r.id === p.id("room")));
  const right = policy(c, d, room);
  const id = room.id;
  if (action === "room.reply") {
    check(right.invited);
    const yes = p.bool("accept");
    record(c, room, {
      invites: room.invites.filter((x) => x !== a.id),
      people: yes
        ? [
            ...room.people.filter((t) => t.id !== a.id),
            { id: a.id, joined: now() },
          ]
        : room.people,
    });
    return { id, message: yes ? "เข้าห้องแล้ว" : "ปฏิเสธคำเชิญแล้ว" };
  }
  check(right.allowed);
  const key = id + ":" + a.grant,
    marker = f.get<Marker>("roomRead", key) || {};
  if (action === "room.read" || action === "room.mute") {
    let value: Marker;
    if (action === "room.read") {
      const last = p.id("last");
      const index = right.messages.findIndex((t) => t.id === last);
      check(index >= 0);
      value = {
        ...marker,
        last:
          index > right.messages.findIndex((t) => t.id === marker.last)
            ? last
            : marker.last,
      };
    } else value = { ...marker, muted: p.bool("muted") };
    f.set("roomRead", key, value);
    return {
      id,
      message:
        action === "room.read"
          ? ""
          : value.muted
            ? "ปิดการแจ้งเตือนห้องแล้ว"
            : "เปิดการแจ้งเตือนห้องแล้ว",
    };
  }
  if (action === "room.send") {
    check(!right.denied, "ห้องนี้ยังไม่เปิดให้คุณโพสต์");
    const text = p.text(
        "text",
        3000,
        !!p.raw.file || !!p.raw.event || !!p.raw.stickerId,
      ),
      quote = p.id("quote", true),
      event = p.id("event", true),
      mention = p.id("mention", true);
    if (quote)
      check(right.messages.some((row) => row.id === quote && !row.hidden));
    if (mention)
      check(
        right.roster.some((t) => t.id === mention) ||
          [right.manager, right.backup].some(
            (x) => x && "staff:" + x.account === mention,
          ),
      );
    let eventText = "";
    if (event) {
      check(
        right.control &&
          room.kind !== "circle" &&
          eventMeta(f, event).state === "published",
      );
      const meet = found(
        await c.tx.programmeSession.findFirst({
          where: { id: event, cohortId: c.cohort, publishedAt: { not: null } },
        }),
      );
      const audience = new Set(
        f
          .list<{ event: string; person: string }>("invite")
          .filter((x) => x.event === event)
          .map((x) => x.person),
      );
      assert(
        right.roster.every((p) => audience.has(p.id)),
        "เลือกกิจกรรมที่เชิญสมาชิกในห้องครบทุกคน",
      );
      eventText = meet.title;
    }
    const post = uid();
    const { file, stickerId } = await storeChatMedia(c, "post." + post, p);
    f.set<RoomMessage>("chatPost", post, {
      id: post,
      room: id,
      by: self,
      name: a.name,
      staff: !right.member,
      at: now(),
      text: text || eventText || (stickerId ? "สติกเกอร์" : found(file).name),
      stickerId,
      quote,
      file,
      event,
      mention,
    });
    f.set("roomRead", key, { ...marker, last: post });
    return { id: post, message: "" };
  }
  if (action === "room.report") {
    const post = found(
      right.messages.find((t) => t.id === p.id("message") && !t.hidden),
    );
    check(post.by !== self);
    const key = uid();
    assert(
      !f
        .list<Finding>("chatReport")
        .some(
          (x) =>
            x.from === self && x.message === post.id && x.state !== "resolved",
        ),
      "มีรายงานนี้รอตรวจอยู่แล้ว",
    );
    f.set<Finding>("chatReport", key, {
      id: key,
      room: id,
      from: self,
      authorId: post.by,
      message: post.id,
      label: room.name,
      at: now(),
      reason: p.text("reason", 500),
      state: "pending",
      author: post.name,
      evidence: post.text,
      version: 1,
    });
    return { id: key, message: "ส่งข้อความที่เลือกให้ทีมตรวจแล้ว" };
  }
  fresh(
    room.revision === p.num("revision", 0, 1e9),
    "ห้องมีการเปลี่ยนแปลง กรุณาตรวจสมาชิกและผู้ดูแลอีกครั้ง",
  );
  if (action === "room.manage") {
    check(right.admin);
    const manager = p.id("manager", true),
      backup = p.id("backup", true),
      frozen = p.bool("frozen");
    const valid = (grant: string) =>
      c.staff.find((s) => s.id === grant && moderators.includes(s.role));
    if (manager) check(!!valid(manager));
    if (backup)
      check(
        !!manager &&
          !!valid(backup) &&
          valid(backup)?.account !== valid(manager)?.account,
      );
    assert(frozen || manager, "เลือกผู้ดูแลก่อนเปิดห้อง");
    p.text("reason", 500);
    record(c, room, { manager, backup, frozen });
    return {
      id,
      message: frozen ? "เก็บห้องแบบอ่านอย่างเดียวแล้ว" : "บันทึกผู้ดูแลห้องแล้ว",
    };
  }
  if (action === "room.leave") {
    check(room.kind === "circle" && right.me);
    assert(
      !right.owner || right.roster.length === 1,
      "โอนเจ้าของให้สมาชิกคนอื่นก่อนออก",
    );
    record(c, room, {
      people: room.people.filter((x) => x.id !== a.id),
      frozen: right.owner || room.frozen,
      invites: right.owner ? [] : room.invites,
    });
    return { id, message: "ออกจากห้องแล้ว" };
  }
  check(right.control);
  if (action === "room.pin") {
    const row = p.id("message", true);
    if (row) check(right.messages.some((t) => t.id === row && !t.hidden));
    record(c, room, { pinned: row });
    return { id, message: row ? "ปักหมุดแล้ว" : "เอาหมุดออกแล้ว" };
  }
  if (action === "room.invite") {
    check(room.kind === "circle" && !right.denied);
    const ids = p.ids();
    check(
      ids.every(
        (id) =>
          d.people.has(id) &&
          !room.people.some((m) => m.id === id) &&
          !room.invites.includes(id),
      ),
    );
    record(c, room, { invites: [...room.invites, ...ids] });
    return { id, message: "ส่งคำเชิญแล้ว" };
  }
  const t = found(right.entries.find((x) => x.id === p.id("person")));
  check(t.id !== a.id && t.id !== room.captain);
  if (action === "room.transfer" || action === "room.helper") {
    check(right.owner && !t.removed && !quiet(t));
    if (action === "room.transfer")
      record(c, room, {
        captain: t.id,
        people: room.people.map((x) =>
          x.id === t.id ? { ...x, helper: false } : x,
        ),
      });
    else regulate(c, room, t, t.helper ? "member" : "helper", p);
    return {
      id,
      message: action === "room.transfer" ? "โอนเจ้าของแล้ว" : "ปรับผู้ช่วยแล้ว",
    };
  }
  check(action === "room.participant" && (!t.helper || right.owner));
  const op = p.one("op", ["restore", "remove", "mute"]);
  p.text("reason", 500);
  check(op === "restore" || !t.removed);
  regulate(c, room, t, op, p);
  return {
    id,
    message:
      op === "remove"
        ? "นำออกเฉพาะห้องนี้แล้ว"
        : op === "restore"
          ? "คืนสิทธิ์ห้องแล้ว"
          : "พักการโพสต์แล้ว",
  };
}
