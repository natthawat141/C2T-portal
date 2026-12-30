import { cancelReminders } from "./event-outreach.js";
import { turns } from "./service-times.js";
import type {
  ChatReview,
  ChatThread,
  ChatPost,
  OfficeAttachment,
  Person,
  CommandResponse,
} from "@c2t/types/office";
import type { Enrollment } from "../../generated/prisma/client.js";
import {
  check,
  assert,
  found,
  fresh,
  extra,
  eventMeta,
  findInvite,
  statusFor,
  callClaim,
  holdsCall,
  meta,
  assignedTo,
  now,
  uid,
  addHistory,
  type Ctx,
} from "./facts.js";
import type { Input } from "./input.js";
import { storeChatMedia } from "./attachments.js";

type RecordRow = Pick<
  Enrollment,
  | "id"
  | "team"
  | "rmGrantId"
  | "careCoverGrantId"
  | "careCoverUntil"
  | "careReadThrough"
  | "status"
> & { member: { displayName: string } };
type DirectCover = { grant: string; user: string; until: string; name: string };
function rights(c: Ctx, e: RecordRow) {
  const { f, a } = c;
  const owner = c.staff.find(
    (s) => s.id === e.rmGrantId && s.role === "R" && s.team === e.team,
  );
  const person = extra(f, e.id);
  const substitute =
    person.coverageTo && person.coverageTo > now()
      ? c.staff.find((g) => g.id === person.coverage && g.role === "R")
      : undefined;
  const cover = f.get<DirectCover>("chatCover", e.id);
  const current =
    cover &&
    cover.until > now() &&
    (c.staff.some((g) => g.id === cover.grant) ||
      cover.grant === "root:" + c.cohort)
      ? cover
      : undefined;
  const shared =
    e.careCoverUntil && e.careCoverUntil > new Date()
      ? c.staff.find((x) => x.id === e.careCoverGrantId)
      : undefined;
  const agent = current || shared || substitute || owner;
  const self = a.role === "M" && a.id === e.id;
  const scoped =
    a.role === "R" && assignedTo(a, f, e) && e.status === "approved";
  const supervisor =
    ["X", "L"].includes(a.role) || (a.role === "H" && e.team === a.team);
  const canOpen =
    self ||
    scoped ||
    current?.grant === a.grant ||
    shared?.id === a.grant ||
    (!agent &&
      (a.role === "L" || (a.role === "X" && !!meta(f).operationsOwner)));
  return {
    self,
    scoped,
    supervisor,
    canOpen,
    agent: agent?.name || "ทีมดูแล",
    until:
      current?.until ||
      (shared ? e.careCoverUntil?.toISOString() : undefined) ||
      (substitute ? person.coverageTo : undefined),
  };
}
export async function directThreads(c: Ctx, people: Map<string, RecordRow>) {
  const roles = ["M", "X", "L", "H", "R"];
  if (!roles.includes(c.a.role)) return [];
  const selection = [...people.values()]
    .filter((e) => e.status === "approved")
    .map((e) => ({ e, ...rights(c, e) }))
    .filter((row) => row.canOpen || row.supervisor);
  const ids = selection.filter((x) => x.canOpen).map((x) => x.e.id);
  const data = ids.length
    ? await c.tx.careMessage.findMany({
        where: { enrollmentId: { in: ids } },
        orderBy: { seq: "asc" },
        include: {
          replyTo: {
            select: {
              id: true,
              text: true,
              authorName: true,
              enrollmentId: true,
            },
          },
        },
      })
    : [];
  const privateIds = selection
    .filter((x) => x.supervisor && !x.canOpen)
    .map((x) => x.e.id);
  // Only the age of an unanswered message is visible before a supervisor
  // takes over. Message bodies, IDs, sender names and attachments stay out.
  const times = privateIds.length
    ? await c.tx.careMessage.findMany({
        where: {
          enrollmentId: { in: privateIds },
          author: { in: ["member", "staff"] },
        },
        select: { enrollmentId: true, createdAt: true, author: true },
        orderBy: { seq: "asc" },
      })
    : [];
  const open = turns([...data, ...times]).open;
  const byPerson = new Map<string, typeof data>();
  for (const post of data) {
    if (!byPerson.has(post.enrollmentId)) byPerson.set(post.enrollmentId, []);
    byPerson.get(post.enrollmentId)!.push(post);
  }
  return selection.map(({ e, self, agent, canOpen, until }): ChatThread => {
    const rows = byPerson.get(e.id) || [];
    const last = rows.at(-1);
    const posts = rows.map((u): ChatPost => ({
      id: u.id,
      name: u.authorName || "C2T",
      at: u.createdAt.toISOString(),
      staff: u.author === "staff",
      system: u.author === "system",
      text: u.text,
      self: self
        ? u.author === "member"
        : u.author === "staff" && u.authorGrantId === c.a.grant,
      file: c.f.get<OfficeAttachment>("directFile", u.id),
      stickerId: c.f.get<string>("directSticker", u.id),
      links: self ? undefined : c.f.get<ChatPost["links"]>("chatLink", u.id),
      quote:
        u.replyTo && u.replyTo.enrollmentId === e.id
          ? {
              id: u.replyTo.id,
              text: u.replyTo.text.slice(0, 180),
              name: u.replyTo.authorName,
            }
          : undefined,
    }));
    const unread = rows.filter((u) =>
      self
        ? u.author !== "member" && e.careReadThrough < u.seq
        : u.author === "member" && !u.staffReadAt,
    ).length;
    const waiting = open.has(e.id);
    return {
      id: "rm." + e.id,
      person: e.id,
      kind: "direct",
      name: self ? agent : e.member.displayName,
      posts,
      last: last?.createdAt.toISOString() || "",
      subtitle: self ? "ผู้ดูแลของฉัน" : "ผู้ดูแล · " + agent,
      managerName: agent,
      leaderUntil: until,
      restricted: !canOpen,
      unread,
      awaiting: waiting,
      waitingSince:
        !self && waiting ? new Date(open.get(e.id)!).toISOString() : undefined,
      readOnly: !canOpen
        ? c.a.role === "X"
          ? "เปิดอ่านได้ รับช่วงเมื่อต้องการตอบ"
          : "ต้องรับช่วงก่อนอ่านบทสนทนา"
        : !self && extra(c.f, e.id).paused && !waiting
          ? "สมาชิกขอพักการติดต่อเชิงรุก"
          : undefined,
      revision: rows.length,
    };
  });
}
// An inspection never creates a handover, changes read receipts, or grants file access.
export async function reviewConversation(
  c: Ctx,
  person: string,
  before?: number,
  purpose: "chat.inspect" | "assistant.inspect" = "chat.inspect",
): Promise<ChatReview> {
  const { tx, a, cohort, f } = c;
  check(
    a.role === "X" &&
      a.pages.includes("chats") &&
      a.actions.includes("chat.inspect"),
  );
  found(
    await tx.enrollment.findFirst({
      where: { id: person, cohortId: cohort, status: "approved" },
      select: { id: true },
    }),
  );
  const rows = await tx.careMessage.findMany({
    where: { enrollmentId: person, ...(before ? { seq: { lt: before } } : {}) },
    select: {
      id: true,
      seq: true,
      author: true,
      authorName: true,
      text: true,
      createdAt: true,
    },
    orderBy: { seq: "desc" },
    take: 101,
  });
  const more = rows.length > 100;
  const batch = rows.slice(0, 100).reverse();
  const log = await tx.staffAction.create({
    data: {
      administratorId: a.id,
      cohortId: cohort,
      grantId: a.grant,
      action: purpose,
      entityId: person,
      permission: a.role,
      reason:
        purpose === "assistant.inspect"
          ? "สรุปแชต RM ด้วยผู้ช่วย"
          : "ตรวจอ่านแชต RM โดยไม่รับช่วง",
    },
  });
  return {
    posts: batch.map((r) => ({
      id: r.id,
      at: r.createdAt.toISOString(),
      name: r.authorName || "C2T",
      staff: r.author === "staff",
      system: r.author === "system",
      text: r.text,
      hasFile: !!f.get("directFile", r.id),
    })),
    before: more ? batch[0]?.seq : undefined,
    checkedAt: log.occurredAt.toISOString(),
  };
}
// A call can move to another operator while the RM still owns the chat.
// Recheck the invitation inside the send transaction, before storing files.
async function checkFollowUp(c: Ctx, person: string, p: Input) {
  const event = p.id("followUpEvent");
  const version = p.num("followUpVersion", 1, 1000000);
  const invite = findInvite(c, event, person);
  check(
    invite.event === event &&
      invite.person === person &&
      invite.owner === c.a.grant,
  );
  const claim = callClaim(c, invite);
  fresh(!claim || holdsCall(c, claim), "มีคนกำลังติดตามรายนี้ กรุณาเลือกคนถัดไป");
  const meeting = eventMeta(c.f, event);
  const time = new Date();
  fresh(
    invite.version === version &&
      invite.rsvp === "pending" &&
      !invite.shadow &&
      !invite.attendance &&
      statusFor(invite) === "due" &&
      (!invite.due || Date.parse(invite.due) <= time.getTime()) &&
      !extra(c.f, person).paused &&
      meeting.state === "published" &&
      meeting.respond !== false,
    "คิวติดตามเปลี่ยนแล้ว กรุณาตรวจคำตอบล่าสุดก่อนส่งข้อความ",
  );
  fresh(
    await c.tx.programmeSession.findFirst({
      where: {
        id: event,
        cohortId: c.cohort,
        startsAt: { gt: time },
        endsAt: { gt: time },
        attendance: { none: { enrollmentId: person } },
      },
      select: { id: true },
    }),
    "พ้นช่วงติดตามการเข้าร่วมหรือบันทึกการเข้าเรียนแล้ว",
  );
}

export async function directCommand(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, tx, f } = c;
  const id = p.id("person");
  const e = found(
    await tx.enrollment.findFirst({
      where: { id, status: "approved", cohortId: c.cohort },
      include: { member: true },
    }),
  );
  const right = rights(c, e);
  if (action === "chat.takeover") {
    check(right.supervisor);
    const until = p.date("until", false, true),
      reason = p.text("reason", 400);
    const dateEnd = c.staff.find((t) => t.id === a.grant)?.validTo;
    assert(!dateEnd || until <= dateEnd, "ช่วงรับงานต้องสิ้นสุดก่อนสิทธิ์ของคุณหมด");
    const old = f.get<DirectCover>("chatCover", id);
    fresh(!old || old.until <= now() || old.grant === a.grant, "มีผู้รับช่วงอยู่แล้ว");
    f.set<DirectCover>("chatCover", id, {
      grant: a.grant,
      user: a.id,
      until,
      name: a.name,
    });
    addHistory(c, id, "assignment", "รับช่วงแชตถึง " + until + " · " + reason, {
      owner: a.grant,
    });
    await tx.careMessage.create({
      data: {
        enrollmentId: id,
        author: "system",
        authorName: a.name,
        notice: "handover",
        coverUntil: new Date(until),
        text: a.name + " รับช่วงดูแลห้องนี้เป็นการชั่วคราว",
      },
    });
    return { id, message: "รับช่วงแล้ว สมาชิกเห็นชื่อผู้รับช่วง" };
  }
  check(right.canOpen);
  const self = right.self;
  if (action === "chat.read") {
    const target = found(
      await tx.careMessage.findFirst({
        where: { enrollmentId: id, id: p.id("last") },
      }),
    );
    if (self)
      await tx.enrollment.updateMany({
        where: { id, careReadThrough: { lt: target.seq } },
        data: { careReadThrough: target.seq },
      });
    else
      await tx.careMessage.updateMany({
        where: {
          enrollmentId: id,
          author: "member",
          seq: { lte: target.seq },
          staffReadAt: null,
        },
        data: { staffReadAt: new Date() },
      });
    return { id, message: "" };
  }
  check(action === "chat.send" || action === "member.message");
  if (
    action === "chat.send" &&
    (p.has("followUpEvent") || p.has("followUpVersion"))
  ) {
    check(
      right.scoped &&
        a.actions.includes("call.log") &&
        a.pages.includes("queue"),
    );
    await checkFollowUp(c, id, p);
  }
  const text = p.text("text", 3000, !!p.raw.file || !!p.raw.stickerId);
  const quote = p.id("quote", true);
  if (quote)
    check(
      !!(await tx.careMessage.findFirst({
        where: { id: quote, enrollmentId: id, author: { not: "system" } },
      })),
    );
  const last = await tx.careMessage.findFirst({
    where: { enrollmentId: id },
    orderBy: { seq: "desc" },
  });
  if (action === "chat.send")
    fresh(
      (last?.id || "") === p.id("last", true),
      "มีข้อความใหม่ ตรวจบทสนทนาก่อนส่งอีกครั้ง ร่างของคุณยังอยู่",
    );
  if (!self && extra(f, id).paused) {
    const current = await tx.careMessage.findFirst({
      where: { enrollmentId: id, author: { not: "system" } },
      orderBy: { seq: "desc" },
    });
    check(current?.author === "member", "สมาชิกขอพักการติดต่อเชิงรุก");
  }
  const key = uid();
  const { file, stickerId } = await storeChatMedia(c, "direct." + key, p);
  const value =
    text || (stickerId ? "สติกเกอร์" : "ไฟล์แนบ · " + found(file).name);
  const msg = await tx.careMessage.create({
    data: {
      id: key,
      enrollmentId: id,
      author: self ? "member" : "staff",
      authorGrantId: self ? null : a.grant,
      authorName: self ? e.member.displayName : a.name,
      text: value,
      replyToId: quote || null,
      clientMessageId: c.request,
    },
  });
  if (
    a.role === "R" &&
    a.grant === e.rmGrantId &&
    text &&
    !p.has("followUpEvent")
  ) {
    const intro = f.get<Person["introduction"]>("introduction", id);
    if (intro && intro.owner === a.grant && !intro.sentAt)
      f.set("introduction", id, { ...intro, sentAt: now() });
  }
  if (file) f.set("directFile", msg.id, file);
  if (stickerId) f.set("directSticker", msg.id, stickerId);
  if (!self)
    await tx.careMessage.updateMany({
      where: {
        enrollmentId: id,
        author: "member",
        seq: { lt: msg.seq },
        staffReadAt: null,
      },
      data: { staffReadAt: new Date() },
    });
  else
    await tx.enrollment.update({
      where: { id },
      data: { careReadThrough: msg.seq },
    });
  const event =
    !self && action === "chat.send" && p.has("followUpEvent")
      ? p.id("followUpEvent")
      : undefined;
  if (event) cancelReminders(f, event, [id], "RM ทักแชตเรื่องนัดนี้แล้ว");
  addHistory(
    c,
    id,
    "message",
    self ? "สมาชิกส่งข้อความในแชต RM" : "ส่งข้อความถึงสมาชิกในแชต RM",
    {
      owner: a.grant,
      ...(event ? { event, status: "chat" } : {}),
    },
  );
  return { id: msg.id, message: "" };
}
export async function checkDirectFile(c: Ctx, key: string) {
  const post = found(
    await c.tx.careMessage.findFirst({
      where: {
        id: key,
        enrollment: { cohortId: c.cohort, status: "approved" },
      },
      include: { enrollment: { include: { member: true } } },
    }),
  );
  check(rights(c, post.enrollment).canOpen);
}

export async function linkFromChat(
  c: Ctx,
  p: Input,
  person: string,
  page: "cases" | "needs",
  id: string,
) {
  const origin = p.id("origin", true);
  if (!origin) return;
  const post = found(
    await c.tx.careMessage.findFirst({
      where: {
        id: origin,
        enrollmentId: person,
        enrollment: { cohortId: c.cohort },
      },
      include: { enrollment: { include: { member: true } } },
    }),
  );
  check(rights(c, post.enrollment).canOpen);
  c.f.set("chatLink", origin, [
    ...(c.f.get<ChatPost["links"]>("chatLink", origin) || []),
    { id, page },
  ]);
}
