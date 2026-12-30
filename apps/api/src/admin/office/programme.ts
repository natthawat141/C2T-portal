import { invalidateInvitation } from "./invitations.js";
import { resolveMaterials } from "./materials.js";
import { notifications } from "./notifications.js";
import {
  contactIndex,
  reminderEligible,
  sendEventReminder,
} from "./event-outreach.js";
import { sendScheduleDraft } from "./team.js";
import { actorKey } from "./team-access.js";
import { contactSchema } from "../../validation.js";
import { sessionImpacts } from "../session-impact.js";
import { readPolls } from "./polls.js";
import { stopFollowUps } from "./follow-ups.js";
import {
  type Ctx,
  meta,
  courseDefaults,
  extra,
  eventMeta,
  eventDefaults,
  now,
  uid,
  pushNotice,
  found,
  assert,
  check,
  fresh,
  getPerson,
  assignedTo,
  callClaim,
  createInvite,
  reassign,
  addHistory,
  Facts,
} from "./facts.js";
import type {
  CommandResponse,
  Invite,
  Notice,
  Poll,
  Review,
  Post,
} from "@c2t/types/office";
import { Input } from "./input.js";
import type { CaseMeta } from "./case-access.js";
import type { Tx } from "../policy.js";
import { gradebook } from "./gradebook.js";
export const features = [
  "groups",
  "surveys",
  "scores",
  "community",
  "cards",
  "circles",
];
export async function eligibleRoster(tx: Tx, cohort: string, target: string) {
  const people = await tx.enrollment.findMany({
    where: { cohortId: cohort, status: "approved" },
    select: { id: true, rmGrantId: true },
  });
  if (target === "all") return people;
  const published = await tx.cohort.findUniqueOrThrow({
    where: { id: cohort },
  });
  assert(published.groupsPublished, "กรุณาเผยแพร่กลุ่มก่อน");
  const list = await tx.publishedGroupMembership.findMany({
    where: { cohortId: cohort, groupId: target },
  });
  const ids = new Set(list.map((a) => a.enrollmentId));
  return people.filter((p) => ids.has(p.id));
}
export async function readEvent(c: Ctx, id: string) {
  return found(
    await c.tx.programmeSession.findFirst({
      where: { id, cohortId: c.cohort },
    }),
    "ไม่พบนัดในรุ่นนี้",
  );
}
async function shareDraft(c: Ctx, p: Input) {
  const { a, cohort, tx, f } = c;
  check(
    a.actions.includes("event.save") && a.actions.includes("internal.send"),
  );
  const rows = p.has("occurrences") ? [p, ...p.rows("occurrences", 51)] : [p];
  const versions = new Map(
    rows.map((row) => [row.id("event"), row.num("version", 1, 1_000_000)]),
  );
  assert(versions.size === rows.length, "วันที่ในชุดมีรายการซ้ำ");
  const meetings = await tx.programmeSession.findMany({
    where: { cohortId: cohort, id: { in: [...versions.keys()] } },
    orderBy: { startsAt: "asc" },
  });
  found(meetings.length === rows.length ? meetings : undefined, "ไม่พบนัดในรุ่นนี้");
  const series = eventMeta(f, p.id("event")).series;
  const snapshots = meetings.map((event) => {
    const draft = eventMeta(f, event.id);
    check(
      rows.length === 1 || (!!series && series === draft.series),
      "เลือกได้เฉพาะร่างในชุดเดียวกัน",
    );
    fresh(
      draft.state === "draft" && draft.version === versions.get(event.id),
      "มีการแก้ไขหรือเผยแพร่ร่างแล้ว กรุณาตรวจเนื้อหาล่าสุดก่อนแชร์",
    );
    return {
      event: event.id,
      version: draft.version,
      title: event.title,
      start: event.startsAt.toISOString(),
      end: event.endsAt.toISOString(),
      venue: event.venue,
      detail: event.description,
    };
  });
  const [first, ...occurrences] = snapshots;
  return sendScheduleDraft(c, {
    ...found(first),
    ...(occurrences.length ? { occurrences } : {}),
  });
}

export async function saveRoster(c: Ctx, event: string) {
  const ids = c.f
    .list<Invite>("invite")
    .filter((i) => i.event === event)
    .map((i) => i.person);
  const enrollmentIds = JSON.stringify(ids);
  await c.tx.sessionRoster.upsert({
    where: { sessionId: event },
    create: { sessionId: event, enrollmentIds },
    update: { enrollmentIds },
  });
}
function config(p: Input) {
  const starts = p.date("starts"),
    ends = p.date("ends");
  assert(Date.parse(ends) > Date.parse(starts), "วันสิ้นสุดต้องอยู่หลังวันเริ่มเรียน");
  return {
    course: p.text("course", 120),
    capacity: p.num("capacity", 1, 1000),
    starts,
    ends,
  };
}
function cleanContact(raw: string) {
  const contact = contactSchema.safeParse(raw);
  assert(contact.success, "ตรวจอีเมลหรือหมายเลขโทรศัพท์");
  return contact.data;
}
export function requestReview(
  c: Ctx,
  kind: string,
  person: string,
  event: string,
  text: string,
  details = "",
  newValue = "",
  target = "",
) {
  const id = uid();
  c.f.set<Review>("review", id, {
    id,
    kind,
    person,
    event,
    text,
    details,
    newValue,
    target,
    state: "pending",
    at: now(),
    by: c.a.id,
  });
  return id;
}
async function addPeople(c: Ctx, p: Input, newOnly = false) {
  const rows = p.rows("people");
  const { tx, cohort, f } = c;
  const existing = await tx.enrollment.count({
    where: { cohortId: cohort, status: { not: "suspended" } },
  });
  assert(rows.length + existing <= meta(f).capacity, "จำนวนรายชื่อเกินความจุของรุ่น");
  const contacts = new Set<string>();
  const entries = rows.map((row, index) => {
    const contact = cleanContact(row.text("contact", 150));
    assert(!contacts.has(contact), "ช่องทางติดต่อซ้ำที่แถว " + (index + 1));
    contacts.add(contact);
    return {
      name: row.text("name", 120),
      contact,
      language: row.one("language", ["th", "zh", "en"]),
      company: row.text("company", 140, true),
    };
  });
  const previous = await tx.member.findMany({
    where: { contact: { in: [...contacts] } },
    select: {
      id: true,
      contact: true,
      displayName: true,
      registeredName: true,
      enrollments: {
        where: { OR: [{ cohortId: cohort }, { rmGrantId: { not: null } }] },
        orderBy: { createdAt: "desc" },
        select: {
          cohortId: true,
          rmGrant: { select: { administratorId: true } },
        },
      },
    },
  });
  const known = new Map(previous.map((m) => [m.contact, m]));
  const additions: { id: string; displayName: string; contact: string }[] = [];
  const importedAt = new Date();
  const enrollments = entries.map(
    ({ name, contact, language, company }, index) => {
      const existingMember = known.get(contact);
      const memberId = existingMember?.id ?? uid();
      if (existingMember) {
        fresh(!newOnly, "มีข้อมูลสมาชิกเดิมแล้ว กรุณาตรวจทะเบียนก่อนเชิญ");
        const label = "แถว " + (index + 1) + " · ";
        assert(
          (
            existingMember.registeredName ?? existingMember.displayName
          ).toLowerCase() === name.toLowerCase(),
          label + "ชื่อและช่องทางติดต่อไม่ตรงกับข้อมูลสมาชิกเดิม โปรดตรวจยืนยัน",
        );
        assert(
          !existingMember.enrollments.some((e) => e.cohortId === cohort),
          label + "มีสมาชิก " + name + " ในรุ่นนี้แล้ว กรุณาตรวจรายการซ้ำ",
        );
      } else additions.push({ id: memberId, contact, displayName: name });
      const priorOwner =
        existingMember?.enrollments[0]?.rmGrant?.administratorId;
      const owner = c.staff.find(
        (s) => s.role === "R" && s.account === priorOwner,
      );
      const id = uid();
      f.set("person", id, {
        code: memberId.startsWith("member-")
          ? memberId.replace("member-", "M-")
          : "M-" + memberId.slice(0, 8).toUpperCase(),
        language,
        company,
        importRow: index + 1,
        hours: "09:00–17:00",
      });
      return {
        id,
        memberId,
        cohortId: cohort,
        createdAt: importedAt,
        rmGrantId: owner?.id,
        team: owner?.team ?? "main",
      };
    },
  );
  if (additions.length) await tx.member.createMany({ data: additions });
  await tx.enrollment.createMany({ data: enrollments });
  const last = enrollments.at(-1)!.id;
  return {
    id: last,
    count: rows.length,
    message: "เพิ่ม " + rows.length + " คนเข้าคิวตรวจทะเบียนแล้ว",
  };
}
function recordRegistration(
  c: Ctx,
  id: string,
  target: string,
  reason: string,
) {
  const { f } = c;
  const old = extra(f, id);
  f.set("person", id, {
    ...old,
    reason,
    ...(target === "approved" && !old.activated
      ? { accessState: "new", accessAt: "", accessUntil: "" }
      : {}),
  });
  addHistory(c, id, "registration", reason || "อนุมัติทะเบียนแล้ว");
  if (target === "approved")
    pushNotice(
      f,
      id,
      "member",
      "ยินดีต้อนรับสู่หลักสูตร",
      "ตรวจตารางและติดต่อทีมดูแลได้แล้ว",
    );
}

// Preserve the caller's order when assigning student numbers. The same checks
// apply to a single row and to selections that span several pages.
async function roster(c: Ctx, ids: string[], pending = false) {
  const rows = await c.tx.enrollment.findMany({
    where: { cohortId: c.cohort, id: { in: ids } },
    select: {
      id: true,
      team: true,
      rmGrantId: true,
      status: true,
      studentNumber: true,
      member: { select: { contact: true } },
    },
  });
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.map((id) => {
    const row = found(byId.get(id));
    check(assignedTo(c.a, c.f, row));
    assert(
      row.status === (pending ? "pending" : "approved"),
      pending ? "รายการนี้พิจารณาแล้ว" : "ทะเบียนนี้ยังไม่พร้อมใช้งาน",
    );
    return row;
  });
}

async function approveRoster(c: Ctx, ids: string[]) {
  const { tx, cohort, f } = c;
  const rows = await roster(c, ids, true);
  const count = await tx.enrollment.count({
    where: { cohortId: cohort, status: "approved" },
  });
  assert(count + rows.length <= meta(f).capacity, "รับผู้เรียนครบจำนวนแล้ว");
  const amount = rows.filter((r) => !r.studentNumber).length;
  let next = 0;
  if (amount) {
    const updated = await tx.cohort.update({
      where: { id: cohort },
      data: { lastStudentNumber: { increment: amount } },
    });
    next = updated.lastStudentNumber - amount;
  }
  const assigned = rows.map((r) => ({
    id: r.id,
    num: r.studentNumber ?? ++next,
  }));
  if (process.env.C2T_POSTGRES_URL) {
    const changed = await tx.$executeRaw`UPDATE "Enrollment" AS e
      SET status='approved', "studentNumber"=a.num
      FROM jsonb_to_recordset(${JSON.stringify(assigned)}::jsonb) AS a(id text, num int)
      WHERE e.id=a.id AND e."cohortId"=${cohort} AND e.status='pending'`;
    fresh(changed === rows.length);
  } else {
    for (const r of assigned)
      await tx.enrollment.update({
        where: { id: r.id },
        data: { status: "approved", studentNumber: r.num },
      });
  }
  for (const row of rows) {
    recordRegistration(c, row.id, "approved", "");
    if (row.rmGrantId)
      f.set("introduction", row.id, {
        owner: row.rmGrantId,
        by: c.a.name,
        at: now(),
      });
  }
  return { count: ids.length, message: "อนุมัติทะเบียนแล้ว " + ids.length + " คน" };
}
// A link addressed only by name must never inherit a former learner's grant.
export async function enrolNewInvitee(
  c: Ctx,
  name: string,
  email: string,
  language: string,
) {
  assert(meta(c.f).state !== "alumni", "ปิดรับรายชื่อของรุ่นนี้แล้ว");
  const { id } = await addPeople(
    c,
    new Input({ people: [{ name, contact: email, language }] }),
    true,
  );
  await approveRoster(c, [id]);
  c.f.set("setupProfile", id, true);
  return id;
}

export async function programme(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, tx, cohort, f } = c;
  const info = meta(f);
  if (key === "course.create") {
    const number = p.num("number", 1, 9999),
      label = p.text("label", 120);
    assert(
      !(await tx.cohort.findFirst({ where: { number } })),
      "มีรุ่นหมายเลขนี้อยู่แล้ว",
    );
    const open = p.bool("open");
    if (open) check(a.actions.includes("course.update"));
    const row = await tx.cohort.create({ data: { number, label } });
    const dest = await Facts.load(tx, row.id);
    dest.set("cohort", "main", {
      ...courseDefaults,
      ...config(p),
      state: open ? "open" : "planning",
      features: p.bool("copy")
        ? info.features
        : ["community", "cards", "groups", "scores", "surveys"],
      operationsOwner: a.role === "X" ? a.id : info.operationsOwner,
      scoreMode: info.scoreMode ?? "during",
    });
    if (a.role === "P")
      await tx.staffGrant.create({
        data: {
          administratorId: a.id,
          cohortId: row.id,
          role: "P",
          state: "active",
          reason: "ผู้สร้างรุ่นและผู้ประสานงานตั้งต้น",
        },
      });
    if (p.bool("copy")) {
      const base = Date.parse(config(p).starts) - Date.parse(info.starts);
      if (Number.isFinite(base))
        for (const e of await tx.programmeSession.findMany({
          where: { cohortId: cohort },
        })) {
          const n = await tx.programmeSession.create({
            data: {
              cohortId: row.id,
              title: e.title,
              description: e.description,
              venue: e.venue,
              startsAt: new Date(+e.startsAt + base),
              endsAt: new Date(+e.endsAt + base),
            },
          });
          const m = eventMeta(f, e.id);
          dest.set("event", n.id, {
            ...eventDefaults,
            type: m.type,
            map: m.map,
            required: m.required,
          });
        }
    }
    await dest.save(tx);
    return { id: row.id, message: "สร้างรุ่นแล้ว รายชื่อและประวัติของรุ่นเดิมยังอยู่แยกกัน" };
  }
  if (key === "course.update") {
    const body = config(p);
    assert(
      body.capacity >=
        (await tx.enrollment.count({
          where: { cohortId: cohort, status: { not: "suspended" } },
        })),
      "ความจุต่ำกว่าจำนวนผู้เรียนและคนที่รออนุมัติ",
    );
    const state = p.one("state", ["planning", "open", "alumni"]);
    if (state === "alumni" && info.state !== "alumni") {
      assert(!f.list("paper").length, "ตรวจยอดทะเบียนสำรองก่อนจบรุ่น");
      const active = f
        .list<import("./facts.js").EventMeta>("event")
        .filter((x) => x.state === "published");
      const polls = (await readPolls(c)).filter((x) =>
        ["open", "scheduled", "paused"].includes(x.status),
      );
      assert(
        !active.length && !polls.length,
        "ยังมีกิจกรรม " +
          active.length +
          " นัด และแบบสำรวจ " +
          polls.length +
          " รอบที่ต้องปิดก่อนจบรุ่น",
      );
    }
    const coordinator = p.id("coordinator", true);
    assert(
      !coordinator ||
        c.staff.some((s) => s.id === coordinator && s.role === "P"),
      "ผู้ประสานงานไม่ได้รับสิทธิ์ในรุ่นนี้",
    );
    await tx.cohort.update({
      where: { id: cohort },
      data: { label: p.text("label", 120) },
    });
    f.set("cohort", "main", { ...info, ...body, state, coordinator });
    if (state === "alumni" && info.state !== "alumni") {
      for (const e of await tx.enrollment.findMany({
        where: { cohortId: cohort, status: "approved" },
      }))
        pushNotice(
          f,
          e.id,
          "alumni",
          "จบหลักสูตรแล้ว",
          "ยังเข้าถึงประวัติและส่งคำขอถึงทีมดูแลได้",
        );
    }
    return { id: cohort, message: "บันทึกข้อมูลรุ่นแล้ว" };
  }
  if (key === "course.features") {
    const enabled = p.ids("features", true);
    assert(
      enabled.every((x) => features.includes(x)),
      "ไม่พบฟีเจอร์นี้",
    );
    assert(
      !enabled.includes("circles") || enabled.includes("community"),
      "เปิดชุมชนก่อนเปิดห้องย่อย",
    );
    const scoreMode = p.has("scoreMode")
      ? p.one("scoreMode", ["hidden", "during", "end"])
      : info.scoreMode;
    if (
      process.env.C2T_POSTGRES_URL &&
      enabled.includes("scores") &&
      !info.features.includes("scores") &&
      (scoreMode === "during" || info.scoreReleased)
    )
      check(
        a.actions.includes("score.release"),
        "ผู้ที่ได้รับมอบหมายเท่านั้นที่เปิดคะแนนได้",
      );
    if (scoreMode !== info.scoreMode && info.scoreMode)
      check(
        a.role === "X" &&
          (scoreMode !== "during" || a.actions.includes("score.release")),
      );
    if (p.has("topicSummary")) {
      check(a.role === "X");
      if (!info.topicSummary && p.bool("topicSummary"))
        f.set("topics", "since", now());
    }
    f.set("cohort", "main", {
      ...info,
      features: enabled,
      scoreMode,
      scoreReleased: scoreMode === info.scoreMode && info.scoreReleased,
      topicSummary: p.has("topicSummary")
        ? p.bool("topicSummary")
        : info.topicSummary,
    });
    return { id: cohort, message: "ปรับเมนูของสมาชิกรุ่นนี้แล้ว" };
  }
  if (key === "member.add") {
    assert(info.state !== "alumni", "ปิดรับรายชื่อของรุ่นนี้แล้ว");
    return addPeople(c, p);
  }
  if (key === "member.review" && p.has("ids")) {
    assert(!p.has("id") && p.raw.status === "approved", "กรุณาตรวจรายชื่อที่รออนุมัติ");
    return approveRoster(c, p.ids());
  }
  if (
    ["member.review", "member.status", "member.edit", "member.move"].includes(
      key,
    )
  ) {
    const row = await getPerson(c, p.id(), true);
    const old = extra(f, row.id);
    if (key === "member.edit") {
      const contact = cleanContact(p.text("contact", 150));
      const dup = await tx.member.findUnique({ where: { contact } });
      assert(!dup || dup.id === row.memberId, "ช่องทางนี้มีเจ้าของแล้ว");
      if (contact !== row.member.contact) {
        // CRM contact is shared across the member's enrollments.
        for (const enrollment of await tx.enrollment.findMany({
          where: { memberId: row.memberId },
          select: { id: true },
        }))
          await invalidateInvitation(tx, enrollment.id);
      }
      const name = p.text("name", 120);
      await tx.member.update({
        where: { id: row.memberId },
        data: {
          displayName: name,
          contact,
          ...(row.member.registeredName && name !== row.member.displayName
            ? { registeredName: name }
            : {}),
        },
      });
      f.set("person", row.id, {
        ...old,
        language: p.one("language", ["th", "zh", "en"]),
        company: p.text("company", 140, true),
        hours: p.text("hours", 90, true),
      });
      const reason = p.text("reason", 400);
      addHistory(c, row.id, "change", "แก้ไขทะเบียน · " + reason);
      return { id: row.id, message: "บันทึกข้อมูลสมาชิกแล้ว" };
    }
    if (key === "member.move") {
      const other = p.id("target");
      assert(cohort !== other, "กรุณาเลือกรุ่นใหม่");
      check(
        a.role === "X" ||
          (await tx.staffGrant.count({
            where: {
              administratorId: a.id,
              role: "P",
              cohortId: other,
              state: "active",
              startsAt: { lte: new Date() },
              OR: [{ endsAt: null }, { endsAt: { gt: new Date() } }],
            },
          })) > 0,
      );
      const dest = await Facts.load(tx, other);
      assert(meta(dest).state !== "alumni", "รุ่นปลายทางปิดแล้ว");
      assert(
        !(await tx.enrollment.findFirst({
          where: { cohortId: other, memberId: row.memberId },
        })),
        "มีทะเบียนปลายทางแล้ว",
      );
      assert(
        (await tx.enrollment.count({
          where: { cohortId: other, status: { not: "suspended" } },
        })) < meta(dest).capacity,
        "รุ่นปลายทางเต็มแล้ว",
      );
      const next = await tx.enrollment.create({
        data: {
          cohortId: other,
          memberId: row.memberId,
          createdAt: new Date(),
        },
      });
      dest.set("person", next.id, {
        code: old.code,
        company: old.company,
        language: old.language,
        hours: old.hours,
      });
      await dest.save(tx);
    }
    const target =
      key === "member.move"
        ? "suspended"
        : p.one("status", ["approved", "pending", "suspended"]);
    if (key === "member.review")
      assert(
        row.status === "pending" && target !== "suspended",
        "รายการนี้พิจารณาแล้ว",
      );
    else
      assert(
        row.status !== "pending" &&
          row.status !== target &&
          target !== "pending",
        "กรุณาตรวจสถานะล่าสุด",
      );
    if (key === "member.review" && target === "approved") {
      await approveRoster(c, [row.id]);
      return { id: row.id, message: "บันทึกสถานะทะเบียนแล้ว" };
    }
    const reason = p.text("reason", 400);
    if (target === "approved")
      assert(
        (await tx.enrollment.count({
          where: { cohortId: cohort, status: "approved" },
        })) < info.capacity,
        "รับผู้เรียนครบจำนวนแล้ว",
      );
    let num = row.studentNumber;
    if (!num && target === "approved")
      num = (
        await tx.cohort.update({
          where: { id: cohort },
          data: { lastStudentNumber: { increment: 1 } },
        })
      ).lastStudentNumber;
    await tx.enrollment.update({
      where: { id: row.id },
      data: { status: target, studentNumber: num },
    });
    if (target === "suspended") {
      await invalidateInvitation(tx, row.id);
      await tx.loginSession.deleteMany({ where: { enrollmentId: row.id } });
      await tx.publishedGroupMembership.deleteMany({
        where: { cohortId: cohort, enrollmentId: row.id },
      });
      for (const inv of f.list<Invite>("invite"))
        if (inv.person === row.id && inv.rsvp === "pending")
          f.set("invite", inv.id, {
            ...inv,
            status: "hold",
            version: inv.version + 1,
          });
    }
    recordRegistration(c, row.id, target, reason);
    return {
      id: row.id,
      message:
        key === "member.move"
          ? "ย้ายไปคิวตรวจของรุ่นใหม่แล้ว ประวัติเดิมยังอยู่"
          : target === "pending"
            ? "ส่งกลับให้ตรวจข้อมูลแล้ว"
            : "บันทึกสถานะทะเบียนแล้ว",
    };
  }
  if (key === "member.access") {
    const ids = p.ids();
    const mode = process.env.C2T_POSTGRES_URL
      ? p.one("mode", ["notified", "failed", "help"])
      : p.one("mode", ["notified", "resend", "failed", "help"]);
    const reason =
      mode === "notified"
        ? p.one("via", ["โทรศัพท์", "แชต", "อีเมล", "แจ้งต่อหน้า"])
        : p.text("reason", 400);
    const selected = new Set(ids);
    for (const n of f.list<Notice>("notice"))
      if (selected.has(n.person) && n.type === "access" && n.status !== "read")
        f.set("notice", n.id, { ...n, status: "cancelled" });
    for (const e of await roster(c, ids)) {
      const id = e.id;
      const data = extra(f, id);
      fresh(!data.activated, "สมาชิกเปิดใช้งานแล้ว กรุณาตรวจรายชื่อใหม่");
      const sending = mode === "resend";
      if (sending) assert(!!e.member.contact, "กรุณาเพิ่มช่องทางติดต่อก่อนออกคำเชิญ");
      const accessUntil = sending
        ? new Date(Date.now() + 72 * 3600000).toISOString()
        : "";
      const accessState = sending ? "sent" : mode;
      f.set("person", e.id, {
        ...data,
        accessState,
        accessAt: now(),
        accessUntil,
      });
      if (sending)
        pushNotice(
          f,
          id,
          "access",
          "คำเชิญเข้าร่วมรุ่น",
          "เปิดบัญชีด้วยทะเบียนเดิมภายใน 72 ชั่วโมง",
        );
      addHistory(
        c,
        id,
        "access",
        (mode === "notified"
          ? "ทีมแจ้งวิธีเข้า Portal แล้ว"
          : sending
            ? "ออกคำเชิญใหม่ในโหมดสาธิต"
            : mode === "failed"
              ? "แจ้งว่าส่งไม่ถึง"
              : "ต้องการความช่วยเหลือเข้าใช้งาน") +
          " · " +
          reason,
        { owner: e.rmGrantId ?? undefined },
      );
    }
    return {
      count: ids.length,
      message:
        mode === "notified"
          ? "บันทึกว่าแจ้งแล้ว " + ids.length + " คน"
          : mode === "resend"
            ? "ออกคำเชิญสาธิตแล้ว " + ids.length + " คน · ไม่มีการส่งออกนอกระบบ"
            : "บันทึกปัญหาการเข้าใช้งานแล้ว",
    };
  }
  if (
    [
      "member.assign",
      "member.dispatch",
      "member.cover",
      "service.update",
    ].includes(key)
  ) {
    const ids = p.ids();
    const reason = p.text("reason", 400);
    let count = 0;
    const selected = await roster(c, ids);
    if (key === "service.update") {
      const extraTo = p.date("extraTo", true, true);
      for (const { id } of selected) {
        f.set("person", id, { ...extra(f, id), extraTo });
        addHistory(c, id, "service", reason);
      }
      return { count: selected.length, message: "บันทึกขอบเขตบริการแล้ว" };
    }
    const dispatch = key === "member.dispatch";
    const ownerId = p.id("owner");
    const owner = found(
      c.staff.find(
        (s) => s.id === ownerId && s.role === (dispatch ? "H" : "R"),
      ),
      dispatch ? "ไม่พบหัวหน้า RM ที่เปิดใช้งานในรุ่นนี้" : "ไม่พบผู้ดูแลที่เปิดใช้งาน",
    );
    check(a.role !== "H" || owner.team === a.team);
    if (dispatch) {
      check(a.role === "X" || a.role === "L");
      assert(info.state !== "alumni", "รุ่นนี้จบแล้ว กรุณาเลือก RM โดยตรง");
      const group = new Set(ids);
      for (const row of selected) {
        fresh(!row.rmGrantId, "มีผู้ดูแลแล้ว กรุณาตรวจทะเบียนก่อนส่งให้หัวหน้าอีกครั้ง");
        fresh(
          f.get<{ manager: string }>("rmHandoff", row.id)?.manager !== owner.id,
          "ส่งให้หัวหน้าคนนี้แล้ว",
        );
        const until = extra(f, row.id).coverageTo;
        const cover = f.get<{ until: string }>("chatCover", row.id);
        fresh(
          !(until && until > now()) && !(cover && cover.until > now()),
          "มีผู้รับเวรอยู่ กรุณาตรวจผู้ดูแลก่อนส่งเรื่อง",
        );
      }
      fresh(
        !f
          .list<Invite>("invite")
          .some((i) => group.has(i.person) && callClaim(c, i)),
        "ทีมกำลังโทรหาสมาชิก กรุณารอให้บันทึกผลก่อนเปลี่ยนทีม",
      );
    }
    const changes = dispatch
      ? selected
      : key === "member.assign"
        ? selected.filter((e) => e.rmGrantId !== owner.id)
        : [];
    const activeCases = changes.length
      ? await tx.supportRequest.findMany({
          where: {
            enrollmentId: { in: changes.map((r) => r.id) },
            status: { not: "resolved" },
          },
        })
      : [];
    if (changes.length) {
      const result = await tx.enrollment.updateMany({
        where: {
          cohortId: cohort,
          id: { in: changes.map((r) => r.id) },
          status: "approved",
        },
        data: {
          rmGrantId: dispatch ? null : owner.id,
          team: owner.team,
          careCoverGrantId: null,
          careCoverUntil: null,
        },
      });
      fresh(result.count === changes.length);
      if (!dispatch)
        await tx.careMessage.createMany({
          data: changes.map((e) => ({
            author: "system" as const,
            authorName: owner.name,
            enrollmentId: e.id,
            authorGrantId: owner.id,
            notice: "assigned",
            text: owner.name + " เป็นผู้ดูแลของคุณแล้ว",
          })),
        });
    }
    for (const e of selected) {
      const id = e.id;
      const prev = extra(f, e.id);
      if (key === "member.cover") {
        assert(e.rmGrantId !== owner.id, "กรุณาเลือกผู้รับเวรคนอื่น");
        f.set("person", id, {
          ...prev,
          coverage: owner.id,
          coverageTo: p.date("until", false, true),
        });
        addHistory(
          c,
          id,
          "assignment",
          "รับเวรโดย " + owner.name + " · " + reason,
          { owner: owner.id },
        );
      } else {
        if (owner.id === e.rmGrantId) continue;
        const old = e.rmGrantId;
        if (!dispatch) reassign(c, id, old ?? "", owner.id);
        f.remove("chatCover", id);
        f.set("person", id, {
          ...prev,
          coverage: undefined,
          coverageTo: undefined,
        });
        if (e.team !== owner.team) {
          const { rehome } = await import("./follow-ups.js");
          rehome(f, id, owner.team);
        }
        for (const t of activeCases) {
          if (t.enrollmentId !== id) continue;
          const details = f.get<CaseMeta>("case", t.id);
          if (!details || details.takeover) continue;
          const moveRM =
            !dispatch && t.ownerGrantId === old && details.type === "private";
          const moveQueue =
            owner.team !== e.team &&
            c.staff.some(
              (s) => s.id === t.ownerGrantId && ["H", "C"].includes(s.role),
            );
          if (moveRM || moveQueue)
            await tx.supportRequest.update({
              where: { id: t.id },
              data: moveRM
                ? { ownerGrantId: owner.id }
                : { ownerGrantId: null, status: "received" },
            });
          if (
            moveRM ||
            moveQueue ||
            (details.offered &&
              (details.offered === old || e.team !== owner.team))
          )
            f.set("case", t.id, {
              ...details,
              offered: undefined,
              due: undefined,
              waiting: "staff",
              updated: now(),
            });
        }
        if (e.team !== owner.team)
          for (const i of f.list<Invite>("invite")) {
            if (
              i.person === id &&
              !i.shadow &&
              i.rsvp === "pending" &&
              c.staff.some(
                (g) =>
                  g.id === i.owner && g.role === "C" && g.team !== owner.team,
              )
            )
              f.set("invite", i.id, {
                ...i,
                owner: dispatch ? "" : owner.id,
                version: i.version + 1,
              });
          }
        if (dispatch) {
          f.set("rmHandoff", id, {
            manager: owner.id,
            name: owner.name,
            by: a.name,
            sender: actorKey(a),
            note: reason,
            at: now(),
          });
          addHistory(
            c,
            id,
            "assignment",
            "ส่งให้ " + owner.name + " จัด RM · " + reason,
            { owner: owner.id },
          );
          count++;
          continue;
        }
        f.remove("rmHandoff", id);
        f.set("introduction", id, { owner: owner.id, by: a.name, at: now() });
        addHistory(
          c,
          id,
          "assignment",
          "ผู้ดูแลหลัก · " + owner.name + " · " + reason,
          { owner: owner.id },
        );
        pushNotice(
          f,
          id,
          "assignment",
          "ผู้ดูแลของคุณคือ " + owner.name,
          "ติดต่อได้ผ่านห้องแชตผู้ดูแล",
        );
      }
      count++;
    }
    return {
      count,
      message: dispatch
        ? "ส่งให้ " + owner.name + " จัด RM แล้ว " + count + " คน"
        : "เปลี่ยนผู้รับผิดชอบ " + count + " คนแล้ว",
    };
  }
  if (key === "event.save") {
    assert(info.state !== "alumni", "รุ่นนี้จบแล้ว กรุณาเปิดรุ่นก่อนสร้างนัด");
    const id = p.id("id", true),
      title = p.text("title", 160),
      venue = p.text("venue", 200),
      description = p.text("description", 1500, true);
    const hostGroup = p.id("hostGroup", true);
    if (hostGroup)
      check(
        !!(await tx.publishedGroup.findFirst({
          where: { cohortId: c.cohort, groupId: hostGroup },
        })),
        "เจ้าภาพต้องเป็นกลุ่มที่เผยแพร่ในรุ่นนี้",
      );
    const repeat = p.num("repeat", 1, 52, 1);
    const weeks = p.num("weeks", 1, 12, 1);
    const skip = new Set(p.has("skip") ? p.ids("skip", true, 52) : []);
    assert(
      [...skip].every((n) => /^\d+$/.test(n) && Number(n) < repeat) &&
        skip.size < repeat,
      "ต้องมีอย่างน้อย 1 ครั้งที่จะสร้าง",
    );
    const series = id
      ? eventMeta(f, id).series
      : repeat > 1
        ? uid()
        : undefined;
    const respond = !p.bool("informOnly");
    if (id) {
      await readEvent(c, id);
      assert(
        eventMeta(f, id).state === "draft" && repeat === 1,
        "แก้ไขได้เฉพาะนัดฉบับร่าง",
      );
    }
    const start = Date.parse(p.date("starts")),
      end = Date.parse(p.date("ends"));
    assert(start < end, "เวลาจบต้องหลังเวลาเริ่ม");
    const target = p.id("target");
    if (target !== "all")
      assert(
        (await eligibleRoster(tx, cohort, target)).length > 0,
        "ไม่พบสมาชิกในกลุ่มที่เลือก",
      );
    const firstDeadline = respond ? p.date("replyBy", true) : "",
      firstReminder = respond ? p.date("remindAt", true) : "",
      firstFollowUp = respond ? p.date("followUpAt", true) : "";
    assert(
      !firstFollowUp ||
        Date.parse(firstFollowUp) <
          (firstDeadline ? Date.parse(firstDeadline) : start),
      "ตั้งเวลาให้ RM ติดตามก่อนปิดรับคำตอบหรือก่อนเริ่มกิจกรรม",
    );
    assert(
      !firstDeadline ||
        !firstReminder ||
        Date.parse(firstReminder) < Date.parse(firstDeadline),
      "กรุณาตั้งการเตือนก่อนปิดรับคำตอบ",
    );
    assert(
      !firstDeadline || Date.parse(firstDeadline) <= start,
      "กำหนดตอบต้องไม่เกินเวลาเริ่ม",
    );
    assert(
      !firstReminder || Date.parse(firstReminder) < start,
      "ตั้งการเตือนก่อนเริ่มกิจกรรม",
    );
    const materialFiles = resolveMaterials(c, p, id);
    const material =
      !p.has("material") && id ? eventMeta(f, id).material : p.map("material");
    let first = "";
    for (let i = 0; i < repeat; i++) {
      if (skip.has(String(i))) continue;
      const ms = 7 * 86400000 * i * weeks;
      const data = {
        title,
        venue,
        description,
        startsAt: new Date(start + ms),
        endsAt: new Date(end + ms),
      };
      const row = id
        ? await tx.programmeSession.update({ where: { id }, data })
        : await tx.programmeSession.create({
            data: { ...data, cohortId: cohort },
          });
      if (!first) first = row.id;
      const shift = (v: string) =>
        v ? new Date(Date.parse(v) + ms).toISOString() : "";
      f.set("event", row.id, {
        ...eventDefaults,
        version: eventMeta(f, row.id).version + 1,
        type: p.one("type", ["class", "event", "network"]),
        map: p.map(),
        contact: p.text("contact", 100, true),
        material,
        materialFiles,
        organizer: p.text("organizer", 135, true) || a.name,
        hostGroup: p.id("hostGroup", true) || undefined,
        respond,
        series,
        target,
        required: p.bool("required"),
        capacity: p.num("capacity", 0, 1000, 0),
        replyBy: shift(firstDeadline),
        remindAt: shift(firstReminder),
        followUpAt: shift(firstFollowUp),
      });
    }
    return {
      id: first,
      count: repeat - skip.size,
      message: "เก็บร่าง " + (repeat - skip.size) + " นัดแล้ว ตรวจรายชื่อก่อนส่งคำเชิญ",
    };
  }
  if (key === "event.share") return shareDraft(c, p);
  if (key === "event.remind")
    return sendEventReminder(c, await readEvent(c, p.id("event")), p);
  if (key.startsWith("event.")) return manageEvent(c, key, p);
  if (key.startsWith("notice.")) return notifications(c, key, p);
  if (
    key === "card.issue" ||
    key === "card.revoke" ||
    key === "certificate.issue"
  ) {
    const ids = p.ids();
    const approved =
      key === "certificate.issue"
        ? new Set(
            (await gradebook(c)).transcripts
              .filter((x) => x.certified)
              .map((x) => x.person),
          )
        : undefined;
    for (const id of ids) {
      const person = await getPerson(c, id);
      const prior = extra(f, id);
      assert(person.studentNumber, "ยังไม่มีรหัสผู้เรียน");
      if (key === "certificate.issue") {
        assert(
          prior.certified && approved?.has(id),
          "Director ยังไม่รับรองผลของ " + person.member.displayName,
        );
        f.set("person", id, {
          ...prior,
          certificate: "CERT-" + String(person.studentNumber).padStart(4, "0"),
        });
        pushNotice(
          f,
          id,
          "certificate",
          "ใบรับรองพร้อมแล้ว",
          "เปิดดูได้ที่ประวัติหลักสูตร",
        );
      } else {
        assert(info.features.includes("cards"), "ยังไม่เปิดใช้บัตรในรุ่นนี้");
        if (key === "card.revoke" || prior.card === "issued")
          p.text("reason", 300);
        f.set("person", id, {
          ...prior,
          card: key === "card.issue" ? "issued" : "revoked",
        });
        pushNotice(
          f,
          id,
          "card",
          key === "card.issue" ? "บัตรผู้เรียนพร้อมแล้ว" : "ระงับบัตรผู้เรียนแล้ว",
          "ดูข้อมูลเพิ่มเติมได้ในหน้าบัตรผู้เรียน",
        );
      }
    }
    return { count: ids.length, message: "ดำเนินการแล้ว " + ids.length + " คน" };
  }
  if (key === "post.publish" || key === "post.moderate") {
    if (key === "post.publish") {
      const id = uid(),
        audience = p.id("audience");
      if (!["cohort", "global"].includes(audience))
        assert((await eligibleRoster(tx, cohort, audience)).length, "ไม่พบกลุ่ม");
      if (audience === "global") check(a.role === "X");
      const post: Post = {
        id,
        title: p.text("title", 180),
        text: p.text("text", 3000),
        at: now(),
        author: "ทีมหลักสูตร",
        audience,
        status: "published",
      };
      if (audience === "global") c.sys.set("global", id, post);
      else f.set("post", id, post);
      return { id, message: "เผยแพร่ประกาศของทีมหลักสูตรแล้ว" };
    }
    const id = p.id();
    const store = f.get("post", id) ? f : c.sys;
    if (store === c.sys) check(a.role === "X");
    const kind = store === f ? "post" : "global";
    const old = found(store.get<Post>(kind, id));
    store.set(kind, id, {
      ...old,
      status: p.one("state", ["hidden", "published"]),
      reason: p.text("reason", 400),
    });
    return { id, message: "ปรับการมองเห็นโพสต์แล้ว" };
  }
  throw new Error("Unexpected programme action");
}

async function manageEvent(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { tx, f, cohort } = c;
  const e = await readEvent(c, p.id("event")),
    id = e.id;
  const m = eventMeta(f, id);
  const rows = f.list<Invite>("invite").filter((i) => i.event === id);
  const version = m.version + 1;
  if (key === "event.publish" || key === "event.roster") {
    const publish = key === "event.publish";
    assert(
      e.endsAt > new Date() &&
        (!m.replyBy || Date.parse(m.replyBy) > Date.now()),
      "กรุณาปรับเวลานัดหรือกำหนดปิดรับที่ผ่านไปแล้วก่อนเชิญ",
    );
    fresh(
      publish ? m.state === "draft" : m.state === "published",
      "กิจกรรมเปลี่ยนสถานะแล้ว",
    );
    const roster = await eligibleRoster(tx, cohort, m.target);
    const select = p.ids();
    const recipientIds = new Set(roster.map((x) => x.id));
    assert(
      select.every((x) => recipientIds.has(x)),
      "มีผู้รับที่ไม่มีสิทธิ์เข้าร่วม กรุณาตรวจใหม่",
    );
    if (publish && !p.has("fingerprint"))
      fresh(
        select.length === roster.length,
        "ผู้รับเปลี่ยน กรุณาตรวจจำนวนและรายชื่ออีกครั้ง",
      );
    const liveGroups = new Map(
      (
        await tx.publishedGroupMembership.findMany({
          where: { cohortId: cohort },
        })
      ).map((g) => [g.enrollmentId, g.groupId]),
    );
    const existing = new Set(rows.map((r) => r.person));
    let count = 0;
    for (const item of roster) {
      if (existing.has(item.id) || !select.includes(item.id)) continue;
      const invite = createInvite(id, item.id, item.rmGrantId ?? "", now());
      invite.cohortGroup = liveGroups.get(item.id) || "";
      if (m.followUpAt && Date.parse(m.followUpAt) > Date.now()) {
        invite.due = m.followUpAt;
        invite.status = "later";
      }
      if (extra(f, item.id).paused) invite.status = "hold";
      if (m.respond === false) {
        invite.rsvp = "info";
        invite.status = "hold";
        invite.owner = "";
      }
      f.set("invite", invite.id, invite);
      pushNotice(
        f,
        item.id,
        "event",
        e.title,
        e.venue +
          (m.respond === false ? " · แจ้งเพื่อทราบ" : " · กรุณาตอบรับการเข้าร่วม"),
        id,
        id,
      );
      if (m.remindAt && Date.parse(m.remindAt) > Date.now())
        pushNotice(
          f,
          item.id,
          "reminder",
          e.title,
          "โปรดตรวจสอบเวลานัดและตอบรับ",
          id,
          id,
          { status: "scheduled", scheduled: m.remindAt, attempts: 0 },
        );
      count++;
    }
    fresh(count > 0, "ส่งให้คนกลุ่มนี้แล้ว");
    await saveRoster(c, id);
    if (publish)
      await tx.programmeSession.update({
        where: { id },
        data: { publishedAt: new Date() },
      });
    f.set("event", id, { ...m, state: "published", version });
    return { id, count, message: "ส่งคำเชิญในระบบให้ " + count + " คนแล้ว" };
  }
  fresh(m.state === "published", "กิจกรรมนี้ไม่ได้เปิดอยู่");
  if (key === "event.finish") {
    assert(
      m.checkin !== "open" && (!m.required || m.checkin === "closed"),
      "ปิดรอบเช็กชื่อก่อนจบกิจกรรม",
    );
    for (const n of f.list<Notice>("notice"))
      if (n.event === id && n.status === "scheduled")
        f.set("notice", n.id, { ...n, status: "cancelled" });
    f.set("event", id, { ...m, state: "done", checkin: "closed", version });
    for (const i of rows)
      if (i.status !== "done")
        f.set("invite", i.id, { ...i, status: "hold", version: i.version + 1 });
    return { id, message: "ปิดกิจกรรมและคิวติดตามแล้ว" };
  }
  const cancel = p.bool("cancel");
  assert(m.checkin !== "open", "ปิดรอบเช็กชื่อก่อนเปลี่ยนกำหนดการ");
  const impact = (await sessionImpacts(tx, e.cohortId, [id])).get(id);
  const pollIds = new Set(
    f
      .list<Poll>("poll")
      .filter((poll) => poll.event === id)
      .map((poll) => poll.id),
  );
  const hasAnswers = f
    .list<{ round: string }>("pollAnswer")
    .some((answer) => pollIds.has(answer.round));
  assert(
    impact && !impact.locked && !hasAnswers && m.checkin !== "closed",
    "กิจกรรมเริ่มแล้วหรือมีประวัติการเรียน ไม่สามารถเลื่อนหรือยกเลิกได้",
  );
  if (cancel) f.remove("paper", id);
  const reason = p.text("reason", 600);
  const reset = !cancel && m.respond !== false && p.bool("reset");
  const starts = cancel ? e.startsAt : new Date(p.date("starts")),
    ends = cancel ? e.endsAt : new Date(p.date("ends"));
  assert(starts < ends, "เวลาจบต้องอยู่หลังเวลาเริ่ม");
  const venue = cancel ? e.venue : p.text("venue", 200);
  const replyBy =
    cancel || m.respond === false
      ? ""
      : p.has("replyBy")
        ? p.date("replyBy", true)
        : m.replyBy;
  const remindAt =
    cancel || m.respond === false
      ? ""
      : p.has("remindAt")
        ? p.date("remindAt", true)
        : "";
  const followUpAt =
    cancel || m.respond === false
      ? ""
      : p.has("followUpAt")
        ? p.date("followUpAt", true)
        : m.followUpAt;
  assert(
    !followUpAt ||
      Date.parse(followUpAt) <
        (replyBy ? Date.parse(replyBy) : starts.getTime()),
    "ตั้งเวลาให้ RM ติดตามก่อนปิดรับคำตอบหรือก่อนเริ่มกิจกรรม",
  );
  assert(
    !replyBy || Date.parse(replyBy) <= starts.getTime(),
    "ปิดรับคำตอบหลังเวลาเริ่มไม่ได้",
  );
  assert(
    !reset || !replyBy || Date.parse(replyBy) > Date.now(),
    "เลือกกำหนดตอบใหม่ในอนาคต",
  );
  assert(
    !remindAt ||
      Date.parse(remindAt) < (replyBy ? Date.parse(replyBy) : starts.getTime()),
    "ตั้งเวลาเตือนก่อนปิดรับคำตอบ",
  );
  const show = (dt: Date) =>
    dt.toLocaleString("th-TH-u-ca-gregory", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
      timeZone: "Asia/Bangkok",
    });
  const updated = cancel
    ? "ยกเลิก " + show(e.startsAt) + " · " + e.venue
    : "เดิม " +
      show(e.startsAt) +
      "–" +
      show(e.endsAt).slice(-5) +
      " · " +
      e.venue +
      " → ใหม่ " +
      show(starts) +
      "–" +
      show(ends).slice(-5) +
      " · " +
      venue;
  const capacity = cancel ? m.capacity : p.num("capacity", 0, 1000);
  assert(
    reset ||
      !capacity ||
      capacity >= rows.filter((i) => i.rsvp === "yes").length,
    "ความจุต่ำกว่าจำนวนผู้ตอบรับ",
  );
  await tx.programmeSession.update({
    where: { id },
    data: {
      startsAt: starts,
      endsAt: ends,
      venue,
      ...(cancel ? { publishedAt: null } : {}),
    },
  });
  f.set("event", id, {
    ...m,
    map: cancel ? m.map : p.map(),
    capacity,
    replyBy,
    remindAt,
    followUpAt,
    changed: !cancel,
    state: cancel ? "cancelled" : "published",
    checkin: cancel ? "closed" : m.checkin,
    version,
  });
  for (const poll of f.list<import("@c2t/types/office").Poll>("poll")) {
    if (poll.event !== id || ["draft", "closed"].includes(poll.status))
      continue;
    const status = cancel
      ? "closed"
      : poll.status === "scheduled"
        ? "draft"
        : "paused";
    f.set("poll", poll.id, {
      ...poll,
      status,
      starts: status === "draft" ? undefined : poll.starts,
      version: (poll.version ?? 0) + 1,
      edits: [
        ...(poll.edits || []),
        {
          at: now(),
          actor: c.a.name,
          change: cancel ? "ยกเลิกกิจกรรม" : "พักรอบหลังเปลี่ยนนัด",
        },
      ],
    });
  }
  await tx.reflectionRound.updateMany({
    where: { sessionId: id, state: "open" },
    data: { state: cancel ? "closed" : "paused", version: { increment: 1 } },
  });
  // Preserve read receipts, but retire outdated invitations and reminders.
  for (const n of f.list<Notice>("notice")) {
    if (
      n.event === id &&
      ["sent", "failed", "scheduled"].includes(n.status) &&
      ["event", "change", "reminder"].includes(n.type)
    )
      f.set("notice", n.id, {
        ...n,
        status: "cancelled",
        ...(n.type === "reminder" &&
          n.status === "sent" && { sentBeforeReplacement: true }),
        reason: "มีประกาศใหม่แทนแล้ว",
      });
  }
  let recipientCount = 0;
  let failedCount = 0;
  const rsvpResetAt = reset ? now() : undefined;
  for (const row of rows) {
    stopFollowUps(
      f,
      row.person,
      cancel ? "ยกเลิกกิจกรรม" : "เปลี่ยนกำหนดการ กรุณาตรวจข้อมูลใหม่",
      (t) =>
        t.event === id && ["survey", "attendance", "missed"].includes(t.source),
    );
    if (row.shadow && !cancel && !reset) continue;
    const untouched =
      !row.last &&
      row.rsvp === "pending" &&
      (row.status === "due" ||
        (row.status === "later" && row.due === m.followUpAt));
    const later = !!followUpAt && Date.parse(followUpAt) > Date.now();
    f.set<Invite>("invite", row.id, {
      ...row,
      version: row.version + 1,
      updated: now(),
      ...(untouched &&
        followUpAt !== m.followUpAt && {
          status: later ? "later" : "due",
          due: later ? followUpAt : now(),
        }),
      delivery: row.shadow
        ? row.delivery
        : row.delivery === "failed"
          ? "failed"
          : "sent",
      // Per-round call counters start over only when the organiser asks for
      // a fresh RSVP. The original call notes remain in the member timeline.
      ...(reset && { attempts: 0, last: "", outcome: "", note: undefined }),
      ...((cancel || reset) && {
        status:
          cancel || extra(f, row.person).paused
            ? "hold"
            : later
              ? "later"
              : "due",
        rsvp: cancel ? row.rsvp : "pending",
        answerAt: reset ? undefined : row.answerAt,
        due: later ? followUpAt : now(),
      }),
    });
    if (row.shadow) continue;
    recipientCount++;
    if (row.delivery === "failed") failedCount++;
    pushNotice(
      f,
      row.person,
      "change",
      (cancel ? "ยกเลิก · " : "เปลี่ยนนัด · ") + e.title,
      updated + " · " + reason + (reset ? " กรุณาตอบรับอีกครั้ง" : ""),
      id,
      id,
      {
        ...(rsvpResetAt && { rsvpResetAt }),
        ...(row.delivery === "failed" && {
          status: "failed",
          reason: "ส่งประกาศใหม่ไม่สำเร็จในโหมดสาธิต",
        }),
      },
    );
  }
  if (remindAt && Date.parse(remindAt) > Date.now()) {
    const index = contactIndex(f);
    const tick = Date.now();
    for (const row of rows) {
      const invitation = f.get<Invite>("invite", row.id);
      if (
        invitation &&
        reminderEligible(
          f,
          invitation,
          starts.getTime(),
          index.get(row.id),
          tick,
        )
      )
        pushNotice(
          f,
          row.person,
          "reminder",
          e.title,
          "โปรดตรวจสอบเวลานัดและตอบรับ",
          id,
          id,
          { status: "scheduled", scheduled: remindAt, attempts: 0 },
        );
    }
  }
  return {
    id,
    count: recipientCount,
    message:
      "แจ้งการเปลี่ยนแปลงในระบบแล้ว " +
      (recipientCount - failedCount) +
      " คน" +
      (failedCount ? " · ส่งไม่ถึง " + failedCount + " คน" : ""),
  };
}
