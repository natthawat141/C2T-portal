import { cancelReminders } from "./event-outreach.js";
import { mirrorMaterials, resolveMaterials } from "./materials.js";
import { createHash } from "node:crypto";
import type {
  AudienceRow,
  PublicationPreview,
  Invite,
  Notice,
  CommandResponse,
} from "@c2t/types/office";
import {
  type Ctx,
  check,
  assert,
  fresh,
  found,
  extra,
  meta,
  eventMeta,
  Facts,
  fmtStudent,
  now,
  pushNotice,
  staffFor,
} from "./facts.js";
import { Input } from "./input.js";
import { programme, readEvent, eligibleRoster } from "./programme.js";
import { learning } from "./learning.js";

type Ref = { scope: string; event: string };
type SharedEvent = { host: string; events: Ref[] };
type Replica = Ref & { ctx: Ctx };
type Seat = { space: Replica; invite: Invite; member: string };
function authorize(c: Ctx, scope: string, command: string) {
  check(
    c.contexts?.some(
      (g) =>
        g.cohort === scope &&
        g.role === c.a.role &&
        g.actions.includes(command),
    ),
    "ต้องได้รับสิทธิ์จัดการกิจกรรมในทุกรุ่นที่เลือก",
  );
}

export async function audience(
  c: Ctx,
  event: string,
  scopes: string[],
): Promise<PublicationPreview> {
  const meeting = await readEvent(c, event);
  const info = eventMeta(c.f, meeting.id);
  fresh(info.state === "draft", "นัดนี้เผยแพร่แล้ว");
  assert(
    scopes.length <= 20 && scopes[0] === c.cohort,
    "ต้องเลือกรุ่นที่เป็นเจ้าของนัดไว้",
  );
  const rows: AudienceRow[] = [];
  const versions: { scope: string; version: number }[] = [];
  for (const scope of scopes) {
    authorize(c, scope, "event.publish");
    const batch = found(await c.tx.cohort.findUnique({ where: { id: scope } }));
    const f = scope === c.cohort ? c.f : await Facts.load(c.tx, scope);
    assert(meta(f).state !== "alumni", "ไม่สามารถเชิญทั้งรุ่นที่ปิดแล้ว");
    versions.push({ scope, version: f.version });
    const target = scope === c.cohort ? info.target : "all";
    const list = await eligibleRoster(c.tx, scope, target);
    const people = await c.tx.enrollment.findMany({
      where: { cohortId: scope, id: { in: list.map((p) => p.id) } },
      include: { member: true },
      orderBy: { studentNumber: "asc" },
    });
    const names = new Map(
      (await c.tx.publishedGroup.findMany({ where: { cohortId: scope } })).map(
        (g) => [g.groupId, g.name],
      ),
    );
    const managers = new Map(
      (await staffFor(c.tx, c.sys, scope)).map((g) => [g.id, g.name]),
    );
    const memberships = new Map(
      (
        await c.tx.publishedGroupMembership.findMany({
          where: { cohortId: scope },
        })
      ).map((m) => [m.enrollmentId, names.get(m.groupId)]),
    );
    for (const e of people)
      rows.push({
        id: e.id,
        scope,
        cohort: batch.number ?? 0,
        name: e.member.displayName,
        member: e.memberId,
        code: extra(f, e.id).code ?? "",
        student: fmtStudent(e.studentNumber, batch.number),
        group: memberships.get(e.id) ?? "",
        reachable: !!e.member.contact,
        assigned: managers.has(e.rmGrantId ?? ""),
        ownerName:
          managers.get(e.rmGrantId ?? "") ??
          (meta(f).operationsOwner ? "Root ดูแลอยู่" : ""),
      });
  }
  const fingerprint = createHash("sha256")
    .update(JSON.stringify([event, versions, rows]))
    .digest("hex");
  return { rows, fingerprint };
}
async function replica(c: Ctx, ref: Ref): Promise<Replica> {
  const ctx =
    ref.scope === c.cohort
      ? c
      : {
          ...c,
          cohort: ref.scope,
          staff: await staffFor(c.tx, c.sys, ref.scope),
          f: await Facts.load(c.tx, ref.scope),
        };
  return { ...ref, ctx };
}
function linked(c: Ctx, event: string) {
  return c.sys.get<SharedEvent>("shared-event", event);
}
async function allReplicas(c: Ctx, b: SharedEvent) {
  const result: Replica[] = [];
  for (const ref of b.events) result.push(await replica(c, ref));
  return result;
}
async function seats(replicas: Replica[]) {
  const rows: Seat[] = [];
  for (const space of replicas) {
    const people = new Map(
      (
        await space.ctx.tx.enrollment.findMany({
          where: { cohortId: space.scope },
          select: { id: true, memberId: true },
        })
      ).map((e) => [e.id, e.memberId]),
    );
    for (const i of space.ctx.f.list<Invite>("invite")) {
      if (i.event !== space.event) continue;
      rows.push({ space, invite: i, member: found(people.get(i.person)) });
    }
  }
  return rows;
}
function primarySeat(list: Seat[], member: string) {
  return found(
    list.find((s) => s.member === member && !s.invite.shadow),
    "ไม่มีเจ้าภาพของคำเชิญนี้",
  );
}
function writeAnswer(seat: Seat, answer: Invite["rsvp"]) {
  const old = seat.invite;
  const value: Invite = {
    ...old,
    rsvp: answer,
    status: "done",
    version: old.version + 1,
    updated: now(),
    answerAt: now(),
  };
  seat.space.ctx.f.set("invite", old.id, value);
  cancelReminders(seat.space.ctx.f, old.event, [old.person], "ได้รับคำตอบแล้ว");
  return value;
}
async function flush(c: Ctx, list: Replica[]) {
  for (const { ctx, scope } of list)
    if (scope !== c.cohort) await ctx.f.save(c.tx);
}

export async function publishAcross(
  c: Ctx,
  p: Input,
): Promise<CommandResponse> {
  const event = p.id("event");
  if (!p.has("cohorts")) {
    assert(!p.has("fingerprint"), "ต้องตรวจผู้รับก่อนยืนยัน");
    return programme(c, "event.publish", p);
  }
  const scopes = p.ids("cohorts");
  const source = await readEvent(c, event);
  const config = eventMeta(c.f, event);
  assert(source.endsAt > new Date(), "กรุณาเลือกเวลาที่กิจกรรมยังไม่สิ้นสุด");
  const preview = await audience(c, event, scopes);
  fresh(
    preview.fingerprint === p.text("fingerprint", 72),
    "รายชื่อหรือข้อมูลกิจกรรมเปลี่ยนไป กรุณาเปิดรายชื่อผู้รับล่าสุดก่อนเผยแพร่",
  );
  const chosen = new Set(p.ids("ids", false, 5000));
  const visible = preview.rows.filter((e) => chosen.has(e.id));
  check(chosen.size === visible.length);
  const included = new Set(visible.map((e) => e.member));
  // Each selected member is invited once, including all selected enrolments for that person.
  const all = preview.rows.filter((row) => included.has(row.member));
  const shared: SharedEvent = { host: event, events: [] };
  const first = new Set<string>();
  for (const scope of scopes) {
    const recipients = all.filter((x) => x.scope === scope);
    assert(
      recipients.length > 0,
      "เลือกรายชื่ออย่างน้อยหนึ่งคนต่อรุ่น หรือเอารุ่นที่ไม่มีผู้รับออก",
    );
    const host = scope === c.cohort;
    const id = host
      ? event
      : (
          await c.tx.programmeSession.create({
            data: {
              cohortId: scope,
              title: source.title,
              description: source.description,
              startsAt: source.startsAt,
              endsAt: source.endsAt,
              venue: source.venue,
            },
          })
        ).id;
    const ref = { scope, event: id };
    shared.events.push(ref);
    const { ctx } = await replica(c, ref);
    const f = ctx.f;
    mirrorMaterials(c.f, f, config.materialFiles);
    f.set("event", id, {
      ...config,
      target: host ? config.target : "all",
      shared: scopes.length > 1,
      mirror: !host,
    });
    await programme(
      ctx,
      "event.publish",
      new Input({
        event: id,
        ids: recipients.map((x) => x.id),
        fingerprint: preview.fingerprint,
      }),
    );
    for (const row of recipients) {
      if (!first.has(row.member)) {
        first.add(row.member);
        continue;
      }
      const alias = found(f.get<Invite>("invite", id + ":" + row.id));
      f.set("invite", alias.id, {
        ...alias,
        shadow: true,
        owner: "",
        status: "hold",
      });
      for (const n of f.list<Notice>("notice"))
        if (n.event === id && n.person === row.id) f.remove("notice", n.id);
    }
    if (!host) {
      await c.tx.staffAction.create({
        data: {
          administratorId: c.a.id,
          permission: c.a.role,
          action: "event.publish",
          cohortId: scope,
          entityId: id,
        },
      });
      await f.save(c.tx);
    }
  }
  if (shared.events.length > 1)
    for (const item of shared.events)
      c.sys.set("shared-event", item.event, shared);
  return {
    id: event,
    count: first.size,
    message:
      "เผยแพร่ " +
      scopes.length +
      " รุ่นให้ " +
      first.size +
      " คนแล้ว · คนละหนึ่งคำเชิญ",
  };
}

export async function sharedChange(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  if (key === "event.materials") {
    const id = (await readEvent(c, p.id("event"))).id;
    const bundle = linked(c, id);
    check(!bundle || bundle.host === id, "กรุณาแก้เอกสารที่รุ่นเจ้าของนัด");
    const source = eventMeta(c.f, id);
    fresh(source.version === p.num("version", 1, Number.MAX_SAFE_INTEGER));
    const materialFiles = resolveMaterials(c, p, id);
    const material = p.has("material") ? p.map("material") : source.material;
    const copies = bundle
      ? await allReplicas(c, bundle)
      : [{ ctx: c, event: id, scope: c.cohort }];
    for (const { ctx, event, scope } of copies) {
      authorize(c, scope, key);
      const current = eventMeta(ctx.f, event);
      check(meta(ctx.f).state !== "alumni");
      fresh(
        ["published", "done"].includes(current.state),
        "นัดนี้ยังไม่เผยแพร่หรือถูกยกเลิกแล้ว",
      );
      mirrorMaterials(c.f, ctx.f, materialFiles);
      ctx.f.set("event", event, {
        ...current,
        material,
        materialFiles,
        version: current.version + 1,
      });
      if (scope !== c.cohort)
        await c.tx.staffAction.create({
          data: {
            administratorId: c.a.id,
            permission: c.a.role,
            action: key,
            cohortId: scope,
            entityId: event,
          },
        });
    }
    await flush(c, copies);
    return { id, message: "อัปเดตเอกสารสำหรับผู้ได้รับเชิญแล้ว" };
  }
  if (key !== "event.change" || !p.has("range") || p.text("range") === "one")
    return changeOccurrence(c, key, p);
  const range = p.one("range", ["from", "series"]);
  const initial = await readEvent(c, p.id("event"));
  const root = eventMeta(c.f, initial.id);
  fresh(
    !!root.series && !root.mirror && root.state === "published",
    "กรุณาแก้จากกิจกรรมที่เผยแพร่ในรุ่นผู้จัด",
  );
  const cutoff = Date.now();
  const sessions = await c.tx.programmeSession.findMany({
    where: { cohortId: c.cohort, endsAt: { gt: new Date(cutoff) } },
    orderBy: { startsAt: "asc" },
  });
  const active = sessions.filter((x) => {
    const meta = eventMeta(c.f, x.id);
    return (
      meta.series === root.series &&
      !meta.mirror &&
      meta.state === "published" &&
      (range === "series" || x.startsAt >= initial.startsAt)
    );
  });
  const confirmed = new Set(p.ids("occurrences"));
  fresh(
    confirmed.size === active.length &&
      active.some((x) => x.id === initial.id) &&
      active.every((x) => confirmed.has(x.id)),
    "รายการในชุดเปลี่ยนแล้ว กรุณาตรวจวันที่อีกครั้ง",
  );
  let count = 0;
  for (const instance of active) {
    const delta = instance.startsAt.getTime() - initial.startsAt.getTime();
    const raw: Record<string, unknown> = {
      ...p.raw,
      event: instance.id,
      range: "one",
    };
    if (!p.bool("cancel")) {
      for (const field of [
        "starts",
        "ends",
        "replyBy",
        "remindAt",
        "followUpAt",
      ]) {
        const value = p.date(field, true);
        if (value)
          raw[field] = new Date(Date.parse(value) + delta).toISOString();
      }
      assert(Date.parse(String(raw.ends)) > cutoff, "เวลาใหม่ของบางครั้งอยู่ในอดีต");
    }
    const result = await changeOccurrence(c, key, new Input(raw));
    count += result.count ?? 0;
    if (instance.id !== initial.id)
      await c.tx.staffAction.create({
        data: {
          administratorId: c.a.id,
          cohortId: c.cohort,
          entityId: instance.id,
          permission: c.a.role,
          action: key,
          reason: p.text("reason", 600),
        },
      });
  }
  return {
    id: initial.id,
    count,
    message: "แจ้งการเปลี่ยนแปลง " + active.length + " นัด · " + count + " คำเชิญ",
  };
}

async function changeOccurrence(c: Ctx, key: string, p: Input) {
  const id = p.id("event");
  const bundle = linked(c, id);
  if (!bundle) return programme(c, key, p);
  check(bundle.host === id, "กรุณาแก้ไขที่รุ่นเจ้าของนัด");
  for (const ref of bundle.events) authorize(c, ref.scope, key);
  const copies = await allReplicas(c, bundle);
  const list = await seats(copies);
  const unique = list.filter((s) => !s.invite.shadow);
  if (key === "event.roster") {
    const people = await c.tx.enrollment.findMany({
      where: { cohortId: c.cohort, id: { in: p.ids() } },
    });
    assert(
      people.every((r) => !unique.some((s) => s.member === r.memberId)),
      "มีสมาชิกได้รับเชิญจากอีกรุ่นแล้ว กรุณาตรวจผู้รับใหม่",
    );
    return programme(c, key, p);
  }
  if (key === "event.change" && !p.bool("cancel") && !p.bool("reset")) {
    const capacity = p.num("capacity", 0, 1000);
    assert(
      !capacity ||
        capacity >= unique.filter((s) => s.invite.rsvp === "yes").length,
      "ที่นั่งน้อยกว่าผู้ยืนยันจากทุกผู้รับเชิญ",
    );
  }
  for (const { ctx, event, scope } of copies) {
    const noticeIds = new Set(ctx.f.list<Notice>("notice").map((n) => n.id));
    await programme(ctx, key, new Input({ ...p.raw, event }));
    const shadow = ctx.f
      .list<Invite>("invite")
      .filter((i) => i.event === event && i.shadow);
    for (const invite of shadow)
      if (invite.rsvp === "pending")
        ctx.f.set("invite", invite.id, {
          ...invite,
          status: "hold",
          owner: "",
        });
    for (const n of ctx.f.list<Notice>("notice"))
      if (!noticeIds.has(n.id) && shadow.some((i) => i.person === n.person))
        ctx.f.remove("notice", n.id);
    if (scope !== c.cohort)
      await c.tx.staffAction.create({
        data: {
          administratorId: c.a.id,
          permission: c.a.role,
          action: key,
          cohortId: scope,
          entityId: event,
          reason: p.text("reason", 600, true),
        },
      });
  }
  await flush(c, copies);
  return {
    id,
    count: unique.length,
    message: "อัปเดต " + copies.length + " รุ่นแล้ว · " + unique.length + " คนไม่ซ้ำ",
  };
}

export async function sharedAnswer(
  c: Ctx,
  old: Invite,
  choice: "yes" | "no",
  local: (c: Ctx, row: Invite, value: "yes" | "no") => Invite,
) {
  const host = linked(c, old.event);
  if (!host) {
    const result = local(c, old, choice);
    cancelReminders(c.f, old.event, [old.person], "ได้รับคำตอบแล้ว");
    return result;
  }
  const meeting = eventMeta(c.f, old.event);
  fresh(meeting.state === "published", "กิจกรรมนี้ปิดรับคำตอบแล้ว");
  const copies = await allReplicas(c, host);
  const rows = await seats(copies);
  const current = found(rows.find((r) => r.invite.id === old.id));
  const others = rows.filter(
    (s) => s.member !== current.member && !s.invite.shadow,
  );
  const full =
    meeting.capacity > 0 &&
    others.filter((r) => r.invite.rsvp === "yes").length >= meeting.capacity;
  const value = choice === "yes" && full ? "waitlist" : choice;
  let out: Invite | undefined;
  for (const seat of rows.filter((s) => s.member === current.member)) {
    const reply = writeAnswer(seat, value);
    if (seat.invite.id === old.id) out = reply;
  }
  if (old.rsvp === "yes" && choice === "no") {
    const waiting = others
      .filter((r) => r.invite.rsvp === "waitlist")
      .sort((a, b) => a.invite.updated.localeCompare(b.invite.updated))[0];
    if (waiting) {
      for (const s of rows.filter((s) => s.member === waiting.member))
        writeAnswer(s, "yes");
      const primary = primarySeat(rows, waiting.member);
      pushNotice(
        primary.space.ctx.f,
        primary.invite.person,
        "event",
        "ได้สิทธิ์เข้าร่วมแล้ว",
        "มีที่นั่งว่างจากคิวสำรอง",
        primary.space.event,
        primary.space.event,
      );
    }
  }
  await flush(c, copies);
  return found(out);
}

// Check-in stays a single physical record for each person. Other enrolments
// receive the attendance status for display without receiving the staff note.
export async function sharedAttendance(c: Ctx, key: string, p: Input) {
  const id = p.id("event");
  const bundle = linked(c, id);
  if (!bundle) return learning(c, key, p);
  const copies = await allReplicas(c, bundle);
  if (key === "attendance.open" || key === "attendance.end") {
    for (const ref of bundle.events) authorize(c, ref.scope, key);
    check(bundle.host === id, "กรุณาเปิดและปิดรอบจากรุ่นเจ้าของนัด");
    for (const { ctx, event } of copies)
      await learning(ctx, key, new Input({ ...p.raw, event }));
    await flush(c, copies);
    return {
      id,
      message:
        key === "attendance.open"
          ? "เปิดเช็กชื่อทุกกลุ่มผู้รับแล้ว"
          : "ปิดเช็กชื่อทุกกลุ่มผู้รับแล้ว",
    };
  }
  const list = await seats(copies);
  const own = key === "member.checkin";
  const selected = own ? [c.a.id] : p.ids();
  for (const enrollment of selected) {
    const source = found(
      list.find((s) => s.invite.person === enrollment && s.space.event === id),
    );
    const primary = primarySeat(list, source.member);
    const ctx = primary.space.ctx;
    const status = own
      ? "present"
      : p.one("status", ["present", "late", "absent", "excused"]);
    if (primary.space.scope !== c.cohort && !own)
      authorize(
        c,
        primary.space.scope,
        key === "attendance.scan" ? "attendance.scan" : "attendance.mark",
      );
    const target = own
      ? { ...ctx, a: { ...c.a, id: primary.invite.person } }
      : ctx;
    await learning(
      target,
      key,
      new Input({
        ...p.raw,
        event: primary.space.event,
        ids: [primary.invite.person],
      }),
    );
    for (const alias of list.filter(
      (s) => s.member === source.member && s.invite.shadow,
    )) {
      alias.space.ctx.f.set("invite", alias.invite.id, {
        ...alias.invite,
        attendance: status,
        checkedAt: now(),
        checkedVia: "กิจกรรมร่วม",
        version: alias.invite.version + 1,
      });
    }
  }
  await flush(c, copies);
  return {
    id,
    count: selected.length,
    message: "บันทึกผู้เข้าร่วม " + selected.length + " คนแล้ว",
  };
}
