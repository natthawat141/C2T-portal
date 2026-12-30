import type {
  BoardJob,
  CaseItem,
  CommandResponse,
  InternalMessage,
  TeamData,
  TeamScheduleDraft,
} from "@c2t/types/office";
import { type Ctx, assert, check, fresh, now, uid } from "./facts.js";
import type { Input } from "./input.js";
import { storeChatMedia } from "./attachments.js";
import {
  actorKey,
  allowed,
  directory,
  readableMessages,
  staffRoom,
  validGroup,
  visibleTo,
  type StoredMessage,
  type StoredGroup,
  type TeamDirectory,
} from "./team-access.js";

const chronological = (a: { at: string }, b: { at: string }) =>
  a.at.localeCompare(b.at);

function projectMessage(
  scope: TeamDirectory,
  row: StoredMessage,
): InternalMessage {
  const { audience, receipts, readAs, ...post } = row;
  if (!audience) return post;
  const { me, peers } = scope;
  if (post.from === me)
    return {
      ...post,
      recipientCount: audience.length - Object.keys(readAs ?? {}).length,
      readCount: Object.keys(receipts ?? {}).length,
    };
  // A public message can carry a display name across teams, never a hidden DM target.
  return {
    ...post,
    from: peers.has(post.from) ? post.from : "staff:author",
    read: receipts?.[readAs?.[me] ?? me],
  };
}

export async function projectTeam(
  c: Ctx,
  cases: CaseItem[],
): Promise<TeamData> {
  await c.f.loadTeam(c.tx, actorKey(c.a));
  const scope = await directory(
    c,
    cases.filter((t) => t.canOpen).map((t) => t.id),
  );
  const { me, peers, groups } = scope;
  const messages = c.f
    .list<StoredMessage>("internalMessage")
    .filter((item) => visibleTo(scope, item))
    .map((row) => projectMessage(scope, row))
    .sort(chronological);
  const jobs = c.f
    .list<BoardJob>("internalJob")
    .filter((item) => visibleTo(scope, item))
    .sort(chronological);
  return {
    me,
    peers: [...peers.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    ),
    groups: [...groups.values()],
    messages,
    jobs,
    unread: messages.filter((m) => m.from !== me && !m.read).length,
    waiting: jobs.filter((j) => j.to === me && j.state === "pending").length,
  };
}

async function createGroup(c: Ctx, p: Input): Promise<CommandResponse> {
  const name = p.text("name", 80).replace(/\s+/gu, " ");
  const members = p.ids("members");
  const me = actorKey(c.a);
  await c.f.loadTeam(c.tx, me, "internalGroup");
  const { peers, groups, people } = await directory(c, []);
  check(
    members.every((person) => peers.has(person)),
    "กรุณาเลือกเฉพาะเจ้าหน้าที่ในขอบเขตที่คุณติดต่อได้",
  );
  const audience = [me, ...members];
  check(
    validGroup(audience.map((person) => people.get(person)!)),
    "กรุณาเลือกคนละบัญชี และเลือกเฉพาะทีมที่หัวหน้า RM ดูแล",
  );
  const normalized = name.normalize("NFC").toLowerCase();
  fresh(
    ![...groups.values()].some(
      (g) => g.name.normalize("NFC").toLowerCase() === normalized,
    ),
    "คุณอยู่ในกลุ่มชื่อนี้แล้ว กรุณาตั้งชื่อใหม่",
  );
  const id = "staff:" + uid();
  c.f.set<StoredGroup>("internalGroup", id, { id, name, audience });
  return { id, message: "สร้างกลุ่มแชตแล้ว" };
}

function addressRoom(c: Ctx, scope: TeamDirectory, to: string) {
  const group = scope.groups.get(to);
  check(group, "เปิดกลุ่มนี้ไม่ได้ กรุณาเลือกห้องอีกครั้ง");
  const audience = (
    group.kind === "all" ? [...scope.people.keys()] : group.members
  ).filter((id) => id !== scope.me);
  assert(audience.length, "ยังไม่มีเจ้าหน้าที่คนอื่นในห้องนี้");
  // Keep visibility tied to the grants that existed when the message was sent.
  // Two active grants can read the same staff notice, but count only once.
  const byAccount = new Map<string, string>();
  const readAs: Record<string, string> = {};
  for (const grant of audience) {
    const account = scope.people.get(grant)!.id;
    const first = byAccount.get(account);
    if (first) readAs[grant] = first;
    else byAccount.set(account, grant);
  }
  return {
    audience,
    ...(byAccount.size < audience.length ? { readAs } : {}),
    senderName: c.sys.get<string>("name", c.a.id) || c.a.title,
  };
}

export async function sendScheduleDraft(
  c: Ctx,
  draft: TeamScheduleDraft,
): Promise<CommandResponse> {
  check(c.a.actions.includes("event.save"));
  const scope = await directory(c, []);
  const meetings = [draft, ...(draft.occurrences ?? [])];
  const keys = new Set(
    meetings.map((item) => JSON.stringify([item.event, item.version])),
  );
  assert(keys.size === meetings.length, "รายการนัดในชุดซ้ำกัน");
  for (const key of keys)
    fresh(!c.f.get("sharedSchedule", key), "แชร์ร่างฉบับนี้ในห้องเจ้าหน้าที่แล้ว");
  const id = uid();
  const room = addressRoom(c, scope, staffRoom);
  c.f.set<StoredMessage>("internalMessage", id, {
    id,
    kind: "message",
    at: now(),
    from: scope.me,
    to: staffRoom,
    ...room,
    text:
      meetings.length === 1
        ? "ร่างกำหนดการ · " + draft.title
        : "ร่างกำหนดการภายใน · " + meetings.length + " นัด · " + draft.title,
    schedule: draft,
  });
  for (const key of keys) c.f.set("sharedSchedule", key, id);
  return {
    id,
    count: room.audience.length - Object.keys(room.readAs ?? {}).length,
    message: "แชร์ร่างในห้องเจ้าหน้าที่ทั้งรุ่นแล้ว",
  };
}

export async function teamCommand(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  check(c.a.pages.includes("team") && c.a.actions.includes(action));
  const me = actorKey(c.a);
  if (action === "internal.group") return createGroup(c, p);
  if (action === "internal.read") {
    const messages = await readableMessages(c, p.ids("ids", false, 100));
    const at = now();
    for (const m of messages) {
      check(m.from !== me);
      if (m.audience) {
        const recipient = m.readAs?.[me] ?? me;
        if (!m.receipts?.[recipient])
          c.f.set<StoredMessage>("internalMessage", m.id, {
            ...m,
            receipts: { ...m.receipts, [recipient]: at },
          });
      } else if (!m.read) c.f.set("internalMessage", m.id, { ...m, read: at });
    }
    return { message: "" };
  }
  if (action === "internal.move") {
    const id = p.id();
    await c.f.loadTeam(c.tx, me, "internalJob", [id]);
    const job = c.f.get<BoardJob>("internalJob", id);
    check(job && (job.from === me || job.to === me));
    const next = p.one("next", ["doing", "done", "cancelled"]);
    const { peers } = await directory(c, job.caseId ? [job.caseId] : []);
    check(allowed(peers, job.from === me ? job.to : job.from, job.caseId));
    const cancel = next === "cancelled";
    check(
      cancel ? job.from === me && peers.get(job.to)?.assignable : job.to === me,
      cancel ? "เฉพาะผู้มอบงานที่ยังมีสิทธิ์ยกเลิกได้" : "เฉพาะผู้รับงานทำรายการนี้ได้",
    );
    fresh(
      job.state === p.one("state", ["pending", "doing"]),
      "สถานะเปลี่ยนแล้ว กรุณาตรวจบอร์ดอีกครั้ง",
    );
    assert(
      cancel ||
        (next === "doing" ? job.state === "pending" : job.state === "doing"),
      "รับงานก่อนแจ้งผล",
    );
    c.f.set<BoardJob>("internalJob", job.id, {
      ...job,
      state: next,
      ...(next === "doing"
        ? { accepted: now() }
        : { closed: now(), result: p.text("result", 1000) }),
    });
    return {
      id: job.id,
      message: cancel
        ? "ยกเลิกงานภายในแล้ว"
        : next === "doing"
          ? "รับงานแล้ว"
          : "บันทึกผลและปิดงานภายในแล้ว",
    };
  }

  check(action === "internal.send" || action === "internal.create");
  const to = p.id("to"),
    caseId = p.id("caseId", true) || undefined;
  if (to.startsWith("staff:") && to !== staffRoom)
    await c.f.loadTeam(c.tx, me, "internalGroup", [to]);
  const scope = await directory(c, caseId ? [caseId] : []);
  const { peers } = scope;
  const group = scope.groups.has(to);
  if (group) {
    check(
      action === "internal.send" && !caseId,
      "แชร์เคสและมอบงานในแชตส่วนตัวเท่านั้น",
    );
  } else
    check(allowed(peers, to, caseId), "ผู้รับหรือสิทธิ์เข้าถึงเคสเปลี่ยนไป กรุณาตรวจอีกครั้ง");
  const id = uid(),
    at = now();
  if (action === "internal.send") {
    const address = group ? addressRoom(c, scope, to) : {};
    const text = p.text("text", 3000, true);
    const media = await storeChatMedia(c, "team." + id, p);
    assert(
      text || caseId || media.file || media.stickerId,
      "กรุณาพิมพ์ข้อความ แนบไฟล์ หรือเลือกสติกเกอร์",
    );
    c.f.set<StoredMessage>("internalMessage", id, {
      id,
      at,
      to,
      from: me,
      kind: "message",
      caseId,
      text,
      ...address,
      ...media,
    });
    return { id, message: "" };
  }
  check(peers.get(to)?.assignable);
  const text = p.text("text", 250);
  const due = p.date("due", true, true) || undefined;
  const grant = c.staff.find((s) => s.id === to);
  assert(
    !due || !grant?.validTo || due <= grant.validTo,
    "สิทธิ์ของผู้รับสิ้นสุดก่อนกำหนดงาน",
  );
  await c.f.loadTeam(c.tx, me, "internalJob");
  fresh(
    !c.f
      .list<BoardJob>("internalJob")
      .some(
        (j) =>
          j.from === me &&
          j.to === to &&
          j.caseId === caseId &&
          j.text === text &&
          ["pending", "doing"].includes(j.state),
      ),
    "มีงานเดียวกันบนบอร์ดแล้ว",
  );
  c.f.set<BoardJob>("internalJob", id, {
    id,
    at,
    to,
    from: me,
    caseId,
    kind: "job",
    text,
    due,
    state: "pending",
  });
  return { id, message: "มอบงานในแชตและบอร์ดแล้ว" };
}
