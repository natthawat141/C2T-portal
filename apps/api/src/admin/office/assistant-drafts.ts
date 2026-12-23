import { z } from "zod";
import type {
  AssistantDraft,
  CommandResponse,
  Invite,
  Meeting,
  OfficeContext,
} from "@c2t/types/office";
import { allow } from "./access.js";
import {
  assert,
  check,
  type Ctx,
  eventMeta,
  found,
  fresh,
  meta,
  now,
  uid,
} from "./facts.js";
import { Input } from "./input.js";
import { programme, readEvent } from "./programme.js";
import { sharedAttendance } from "./shared-events.js";

// Keep only a reference. An independent edit, publication or roll opening
// changes the meeting version and retires the proposal without changing history.
type Draft = Pick<
  AssistantDraft,
  "id" | "event" | "kind" | "revision" | "by" | "at"
> & {
  eventVersion: number;
};
const bucket = "assistantDraft";
const changed = "ร่างหรือกิจกรรมเปลี่ยนแล้ว กรุณาตรวจข้อมูลล่าสุดอีกครั้ง";
const writable = (kind: Draft["kind"]) =>
  kind === "event" ? "event.save" : "attendance.open";
function current(c: Ctx, draft: Draft) {
  const e = eventMeta(c.f, draft.event);
  return (
    e.version === draft.eventVersion &&
    (draft.kind === "event"
      ? e.state === "draft"
      : e.state === "published" &&
        e.checkin === "waiting" &&
        !e.shared &&
        !e.mirror)
  );
}

export function assistantDrafts(
  c: Ctx,
  meetings: Meeting[],
  approved: number,
): AssistantDraft[] {
  if (
    meta(c.f).state === "alumni" ||
    !c.a.actions.some(
      (action) => action === "event.save" || action === "attendance.open",
    )
  )
    return [];
  const rows = new Map(meetings.map((e) => [e.id, e]));
  const counts = new Map<string, number>();
  for (const i of c.f.list<Invite>("invite"))
    counts.set(i.event, (counts.get(i.event) ?? 0) + 1);
  const result: AssistantDraft[] = [];
  for (const d of c.f.list<Draft>(bucket)) {
    if (!c.a.actions.includes(writable(d.kind)) || !current(c, d)) continue;
    const meeting = rows.get(d.event);
    if (!meeting) continue;
    const { title, type, venue, starts, ends, map, description } = meeting;
    result.push({
      id: d.id,
      event: d.event,
      kind: d.kind,
      revision: d.revision,
      by: d.by,
      at: d.at,
      title,
      type,
      venue,
      starts,
      ends,
      map,
      description,
      count: d.kind === "event" ? approved : (counts.get(d.event) ?? 0),
    });
  }
  return result.sort((a, b) => b.at.localeCompare(a.at));
}

// Run after resolving the active grant and before replaying a command receipt.
export function allowDraft(actor: OfficeContext, action: string, p: Input) {
  check(action === "draft.save" || action === "draft.approve");
  const kind = p.one("kind", ["event", "attendance"]);
  check(
    action === "draft.save" || kind === "attendance",
    "กรุณาตรวจรายชื่อและเผยแพร่จากหน้ากิจกรรม",
  );
  allow(actor, writable(kind));
}

// AI-originated events always require the existing human audience preview,
// even when the proposed audience is the whole cohort.
export function checkDraftAudience(c: Ctx, p: Input) {
  const d = c.f.get<Draft>(bucket, p.id("event"));
  if (d?.kind === "event" && current(c, d))
    assert(
      p.has("cohorts") && p.has("fingerprint"),
      "กรุณาตรวจรายชื่อผู้รับก่อนอนุมัติเผยแพร่",
    );
}

function only(p: Input, fields: string[]) {
  const accepted = new Set(["id", "revision", "kind", ...fields]);
  assert(
    Object.keys(p.raw).every((k) => accepted.has(k)),
    "พบข้อมูลนอกขอบเขตของร่าง",
  );
}
async function saveMeeting(c: Ctx, p: Input, id: string) {
  only(p, ["title", "venue", "type", "starts", "ends", "description", "map"]);
  const date = (key: string) => {
    const raw = p.text(key, 60);
    assert(
      z.iso.datetime({ offset: true }).safeParse(raw).success,
      "กรุณาระบุวันเวลาและเขตเวลาให้ครบ",
    );
    return p.date(key);
  };
  const starts = date("starts"),
    ends = date("ends");
  assert(Date.parse(ends) > Date.now(), "กรุณาเลือกกิจกรรมที่ยังไม่สิ้นสุด");
  const title = p.text("title", 160),
    venue = p.text("venue", 200);
  const existing = await c.tx.programmeSession.findMany({
    where: { cohortId: c.cohort, title, venue, startsAt: new Date(starts) },
    select: { id: true },
  });
  fresh(
    !existing.some(
      (row) => row.id !== id && eventMeta(c.f, row.id).state !== "cancelled",
    ),
    "มีกิจกรรมชื่อนี้ในเวลาและสถานที่เดียวกันแล้ว กรุณาตรวจตารางกิจกรรม",
  );
  const result = await programme(
    c,
    "event.save",
    new Input({
      id,
      title,
      venue,
      starts,
      ends,
      type: p.has("type")
        ? p.one("type", ["event", "network", "class"])
        : "event",
      description: p.text("description", 1500, true),
      map: p.map(),
      target: "all",
    }),
  );
  return found(result.id);
}

export async function draftCommand(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  allowDraft(c.a, action, p);
  assert(meta(c.f).state !== "alumni", "รุ่นนี้จบแล้ว เปิดรุ่นอีกครั้งก่อนจัดการร่าง");
  const kind = p.one("kind", ["event", "attendance"]);
  const id = p.id("id", action === "draft.save");
  const previous = id
    ? found(c.f.get<Draft>(bucket, id), "ไม่พบร่างในรุ่นนี้")
    : undefined;
  if (previous) {
    check(previous.kind === kind);
    fresh(
      previous.revision === p.num("revision", 1, 1e9) && current(c, previous),
      changed,
    );
  } else {
    assert(!p.has("revision"), "กรุณาเลือกร่างที่ต้องการแก้ไข");
  }

  if (action === "draft.approve") {
    only(p, ["confirm"]);
    assert(previous && p.bool("confirm"), "กรุณาตรวจและยืนยันเปิดเช็กชื่อด้วยตนเอง");
    return sharedAttendance(
      c,
      "attendance.open",
      new Input({ event: previous.event }),
    );
  }

  let event: string;
  if (kind === "event") {
    event = await saveMeeting(c, p, id);
  } else {
    only(p, ["event"]);
    event = (await readEvent(c, p.id("event"))).id;
    const meeting = eventMeta(c.f, event);
    assert(
      !meeting.shared && !meeting.mirror,
      "นัดร่วมหลายรุ่นต้องเปิดจากหน้าเช็กชื่อของรุ่นเจ้าของนัด",
    );
    fresh(
      meeting.state === "published" && meeting.checkin === "waiting",
      "เลือกกิจกรรมที่เผยแพร่แล้วและยังไม่เคยเปิดเช็กชื่อ",
    );
    assert(
      c.f.list<Invite>("invite").some((i) => i.event === event),
      "ไม่พบผู้ได้รับเชิญในนัดนี้",
    );
    fresh(
      !c.f
        .list<Draft>(bucket)
        .some(
          (d) =>
            d.id !== id &&
            d.kind === kind &&
            d.event === event &&
            current(c, d),
        ),
      "มีร่างเช็กชื่อสำหรับกิจกรรมนี้แล้ว กรุณาเปิดร่างเดิม",
    );
  }
  const row: Draft = {
    id: kind === "event" ? event : id || uid(),
    event,
    kind,
    by: c.a.name,
    at: now(),
    revision: (previous?.revision ?? 0) + 1,
    eventVersion: eventMeta(c.f, event).version,
  };
  c.f.set(bucket, row.id, row);
  return {
    id: row.id,
    message:
      kind === "event"
        ? "เก็บร่างกิจกรรมแล้ว ยังไม่ได้ส่งคำเชิญ"
        : "เก็บร่างเช็กชื่อแล้ว ยังไม่เปิดรอบ",
  };
}
