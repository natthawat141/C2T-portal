import { readNotice } from "./notifications.js";
import { cancelReminders } from "./event-outreach.js";
import { trackDeal, writeBrief } from "../deal-record.js";
import { markRequest } from "./business-journey.js";
import { linkFromChat } from "./direct.js";
import type { CommandResponse, Invite, Need } from "@c2t/types/office";
import { Input } from "./input.js";
import {
  type Ctx,
  getPerson,
  findInvite,
  addHistory,
  assert,
  check,
  fresh,
  found,
  extra,
  meta,
  eventMeta,
  now,
  uid,
  pushNotice,
  assignedTo,
  callClaim,
  holdsCall,
} from "./facts.js";
import { caseAccess, type CaseMeta } from "./case-access.js";
import {
  awaitingAcceptance,
  contactAllowed,
  publicDeal,
  type DealMeta,
} from "./deal-access.js";
import { finishReview, readReview, reviewNeed } from "./deal-review.js";
import { sharedAnswer } from "./shared-events.js";
import { storeCaseFile, storeReviewImage } from "./attachments.js";
import { readEvent } from "./programme.js";

async function contactRow(c: Ctx, event: string, person: string) {
  const inv = findInvite(c, event, person);
  const e = found(
    await c.tx.enrollment.findFirst({
      where: { id: person, cohortId: c.cohort, status: "approved" },
    }),
  );
  check(
    c.a.role === "C"
      ? e.team === c.a.team &&
          inv.owner === c.a.grant &&
          extra(c.f, e.id).language === c.a.language
      : assignedTo(c.a, c.f, e),
  );
  if (c.a.role === "R") check(inv.owner === c.a.grant);
  return inv;
}
export function answer(c: Ctx, old: Invite, choice: "yes" | "no") {
  const m = eventMeta(c.f, old.event);
  fresh(m.state === "published", "กิจกรรมนี้ปิดรับคำตอบแล้ว");
  const others = c.f
    .list<Invite>("invite")
    .filter((i) => i.event === old.event && i.id !== old.id);
  const full =
    m.capacity && others.filter((i) => i.rsvp === "yes").length >= m.capacity;
  const rsvp = choice === "yes" && full ? "waitlist" : choice;
  const newRow: Invite = {
    ...old,
    rsvp,
    status: "done",
    answerAt: now(),
    updated: now(),
    version: old.version + 1,
  };
  c.f.set("invite", old.id, newRow);
  if (old.rsvp === "yes" && choice === "no") {
    const waiting = others
      .filter((i) => i.rsvp === "waitlist")
      .sort((a, b) => a.updated.localeCompare(b.updated))[0];
    if (waiting) {
      c.f.set("invite", waiting.id, {
        ...waiting,
        rsvp: "yes",
        updated: now(),
        version: waiting.version + 1,
      });
      pushNotice(
        c.f,
        waiting.person,
        "event",
        "ได้สิทธิ์เข้าร่วมแล้ว",
        "มีที่นั่งว่างจากคิวสำรอง",
        old.event,
        old.event,
      );
    }
  }
  return newRow;
}
async function logCall(
  c: Ctx,
  p: Input,
  key: string,
): Promise<CommandResponse> {
  const { a, f, tx } = c;
  const person = p.id("person"),
    event = p.id("event");
  const old = await contactRow(c, event, person);
  const meeting = await readEvent(c, event);
  const claim = callClaim(c, old);
  if (key === "call.end") {
    fresh(!claim || holdsCall(c, claim), "กำลังติดตามโดยเจ้าหน้าที่อีกคน");
    f.remove("callClaim", old.id);
    return { id: old.id, message: "จบสายแล้ว บันทึกผลติดต่อได้ที่หน้าเดิม" };
  }
  const version = p.num("version", 1, 1000000);
  const note = p.text("note", 2000, true);
  const changed = version !== old.version || old.rsvp !== "pending";
  if (changed && p.bool("noteOnly")) {
    assert(note, "กรุณาระบุบันทึก");
    addHistory(c, person, "call", note, {
      event,
      status: "บันทึกหลังได้รับคำตอบ",
      owner: a.grant,
    });
    return { id: old.id, message: "เก็บประวัติแล้ว คงคำตอบล่าสุดของสมาชิกไว้" };
  }
  fresh(!claim || holdsCall(c, claim), "มีคนกำลังติดตามรายนี้ กรุณาเลือกคนถัดไป");
  fresh(!changed, "คำตอบหรือผู้รับผิดชอบเปลี่ยนแล้ว ร่างยังอยู่ กรุณาตรวจข้อมูลล่าสุด");
  fresh(
    eventMeta(f, event).state === "published" && meeting.endsAt > new Date(),
    "ปิดกิจกรรมแล้ว",
  );
  fresh(
    (!!old.owner || (a.role === "X" && !!meta(f).operationsOwner)) &&
      !old.attendance &&
      old.status !== "hold" &&
      !extra(f, person).paused,
    "พักการติดต่อ หรือยังไม่มีผู้รับงาน",
  );
  if (key === "call.begin") {
    fresh(!old.shadow, "ติดตามจากรุ่นผู้จัดแล้ว");
    f.set("callClaim", old.id, {
      workstation: c.workstation,
      by: a.name,
      grant: a.grant,
      version: old.version,
      until: new Date(Date.now() + 15 * 60000).toISOString(),
    });
    return { id: old.id, message: "จองงานโทรไว้ 15 นาที · จำลองการโทรเท่านั้น" };
  }
  const next = p.date("next", true, true);
  if (next)
    assert(
      Date.parse(next) < meeting.startsAt.getTime(),
      "เวลาติดตามต้องอยู่ก่อนเริ่มงาน",
    );
  // Scheduling after a contact is not a second call. Keep the last outcome,
  // attempt count and owner, and reject edits after an RSVP or handover.
  if (key === "call.defer" && p.bool("scheduleOnly")) {
    fresh(
      !claim && !old.shadow && old.status === "unscheduled",
      "คิวนี้เปลี่ยนไปแล้ว โปรดตรวจอีกครั้ง",
    );
    assert(next, "เลือกวันและเวลานัดติดตาม");
    f.set<Invite>("invite", old.id, {
      ...old,
      status: "later",
      due: next,
      updated: now(),
      version: old.version + 1,
    });
    await tx.supportCall.update({
      where: {
        enrollmentId_sessionId: { enrollmentId: person, sessionId: event },
      },
      data: {
        outcome: "retry",
        nextAt: new Date(next),
        version: { increment: 1 },
      },
    });
    addHistory(c, person, "call", "ตั้งนัดติดตาม", { event, next, owner: a.grant });
    return { id: old.id, message: "ตั้งนัดติดตามแล้ว" };
  }
  f.remove("callClaim", old.id);
  const result =
    key === "call.defer"
      ? "retry"
      : p.one("outcome", [
          "reached",
          "unavailable",
          "retry",
          "wrong",
          "declined",
          "chat",
          "review",
        ]);
  const rsvp = p.one("rsvp", ["yes", "no", "pending"]);
  assert(
    ["reached", "chat"].includes(result) || rsvp === "pending",
    "เลือกคำตอบได้เมื่อสมาชิกตอบจริงเท่านั้น",
  );
  assert(!next || rsvp === "pending", "สมาชิกตอบรับแล้ว ไม่ต้องตั้งโทรตามอีก");
  if (
    result === "wrong" ||
    result === "declined" ||
    result === "review" ||
    p.bool("review")
  )
    assert(note, "โปรดระบุเหตุผลให้หัวหน้าตรวจ");
  if (result === "declined") {
    f.set("person", person, { ...extra(f, person), paused: true });
    for (const other of f.list<Invite>("invite"))
      if (
        other.person === person &&
        other.rsvp === "pending" &&
        other.id !== old.id &&
        eventMeta(f, other.event).state === "published"
      )
        f.set("invite", other.id, {
          ...other,
          status: "hold",
          version: other.version + 1,
        });
  }
  const current =
    rsvp !== "pending" ? await sharedAnswer(c, old, rsvp, answer) : old;
  const status =
    rsvp !== "pending"
      ? "done"
      : result === "declined"
        ? "hold"
        : p.bool("review") || result === "review" || result === "wrong"
          ? "review"
          : next
            ? "later"
            : "unscheduled";
  const inv: Invite = {
    ...current,
    status,
    due: status === "unscheduled" ? "" : next || current.due,
    updated: now(),
    version: old.version + 1,
    last: now(),
    attempts: old.attempts + 1,
    outcome: result,
  };
  f.set("invite", old.id, inv);
  if (rsvp === "pending")
    cancelReminders(
      f,
      result === "declined" ? undefined : event,
      [person],
      result === "declined" ? "สมาชิกขอพักการติดต่อ" : "เจ้าหน้าที่บันทึกผลติดต่อแล้ว",
    );
  const summary = {
    reached: "ติดต่อได้",
    unavailable: "ไม่รับสาย",
    retry: "ขอให้ติดต่อกลับ",
    wrong: "เบอร์ไม่ถูกต้อง",
    declined: "ขอให้หยุดติดต่อ",
    chat: "ตอบทางข้อความ",
    review: "ส่งหัวหน้าตรวจ",
  }[result];
  const outcome =
    next || status === "unscheduled"
      ? ("retry" as const)
      : rsvp === "yes"
        ? ("confirmed" as const)
        : ("unavailable" as const);
  const data = { outcome, nextAt: next ? new Date(next) : null };
  await tx.supportCall.upsert({
    where: {
      enrollmentId_sessionId: { enrollmentId: person, sessionId: event },
    },
    create: { enrollmentId: person, sessionId: event, ...data },
    update: { ...data, version: { increment: 1 } },
  });
  addHistory(c, person, "call", note || summary, {
    event,
    status:
      summary +
      (rsvp === "yes" ? " · เข้าร่วม" : rsvp === "no" ? " · ไม่เข้าร่วม" : ""),
    next,
    owner: a.grant,
  });
  if (rsvp !== "pending")
    pushNotice(
      f,
      person,
      "rsvp",
      "บันทึกคำตอบแล้ว",
      meeting.title +
        " · " +
        (inv.rsvp === "waitlist"
          ? "คิวสำรอง"
          : rsvp === "yes"
            ? "เข้าร่วม"
            : "ไม่เข้าร่วม"),
      event,
      event,
    );
  return {
    id: inv.id,
    message:
      status === "unscheduled"
        ? "บันทึกผลแล้ว · อยู่ในคิวยังไม่ได้นัด"
        : status === "later"
          ? "ตั้งนัดติดตามแล้ว"
          : status === "review"
            ? "ส่งเข้าคิวหัวหน้าแล้ว"
            : inv.rsvp === "waitlist"
              ? "ที่นั่งเต็ม บันทึกเป็นคิวสำรองแล้ว"
              : "บันทึกผลติดต่อแล้ว",
  };
}
async function callOwners(c: Ctx, p: Input) {
  const owner = found(
    c.staff.find((x) => x.id === p.id("owner") && ["R", "C"].includes(x.role)),
    "กรุณาเลือกผู้รับงานที่ยังปฏิบัติงานอยู่",
  );
  const event = p.id("event");
  const next = p.date("due", true, true);
  const meeting = await readEvent(c, event);
  assert(
    !next || Date.parse(next) < meeting.startsAt.getTime(),
    "นัดติดตามต้องอยู่ก่อนเวลาเริ่มกิจกรรม",
  );
  fresh(eventMeta(c.f, event).state === "published");
  const ids = p.ids();
  let count = 0;
  for (const id of ids) {
    const old = await contactRow(c, event, id);
    const member = await getPerson(c, id);
    fresh(!callClaim(c, old), "มีคนกำลังโทรอยู่ รอให้จบสายแล้วค่อยมอบหมาย");
    check(
      owner.role === "C"
        ? owner.team === member.team &&
            extra(c.f, id).language === owner.language
        : owner.id === member.rmGrantId ||
            (extra(c.f, id).coverage === owner.id &&
              Date.parse(extra(c.f, id).coverageTo ?? "") > Date.now()),
      "กรุณาเลือก RM ประจำตัวหรือผู้รับเวร หรือทีมกลางที่ตรงภาษาและทีม",
    );
    fresh(
      old.rsvp === "pending" &&
        !old.shadow &&
        !old.attendance &&
        old.status !== "hold",
      "มีสมาชิกตอบแล้วหรือแจ้งงดติดต่อ โปรดตรวจรายการใหม่",
    );
    if (old.owner === owner.id && !next && old.status !== "review") continue;
    const keepUnscheduled = !next && old.status === "unscheduled";
    const due = keepUnscheduled
      ? ""
      : next || (old.status === "later" && old.due) || now();
    c.f.set("invite", old.id, {
      ...old,
      version: old.version + 1,
      owner: owner.id,
      status: keepUnscheduled
        ? "unscheduled"
        : Date.parse(due) > Date.now()
          ? "later"
          : "due",
      due,
    });
    addHistory(
      c,
      id,
      "assignment",
      "มอบหมายให้ " + owner.name + " ติดตามเฉพาะกิจกรรมนี้",
      { event, next, owner: owner.id },
    );
    count++;
  }
  return {
    id: event,
    count,
    message:
      "มอบหมายแล้ว " +
      count +
      " รายการ" +
      (count < ids.length
        ? " · เจ้าของเดิม " + (ids.length - count) + " รายการ"
        : ""),
  };
}
async function ticket(c: Ctx, key: string, p: Input): Promise<CommandResponse> {
  const { a, f, tx } = c;
  if (key === "case.create" || key === "member.ask") {
    const person = key === "member.ask" ? a.id : p.id("person");
    const e = await getPerson(c, person);
    const type = p.one("type", ["private", "general"]);
    const subject = p.text("subject", 160);
    const text = p.text("text", 3000);
    const language =
      key === "member.ask" && p.has("language")
        ? p.one("language", ["th", "en", "zh"])
        : (extra(f, person).language ?? "zh");
    const priority = p.has("priority")
      ? p.one("priority", ["normal", "high"])
      : "normal";
    const category = p.has("category")
      ? p.one("category", ["programme", "membership", "account", "other"])
      : "programme";
    const event = p.id("event", true);
    if (event) findInvite(c, event, person);
    const reference = "HD-" + uid().slice(0, 7).toUpperCase();
    const owner = type === "private" ? e.rmGrantId : null;
    const t = await tx.supportRequest.create({
      data: {
        reference,
        clientRequestId: key === "member.ask" ? c.request : undefined,
        category,
        subject,
        description: text,
        language,
        enrollmentId: person,
        status: owner ? "in_progress" : "received",
        ownerGrantId: owner,
      },
    });
    await linkFromChat(c, p, person, "cases", t.id);
    f.set<CaseMeta>("case", t.id, {
      type,
      priority,
      updated: now(),
      event,
      initiator: a.name,
      source: p.raw.origin ? "chat" : key === "member.ask" ? "member" : "staff",
      waiting: a.role === "M" ? "staff" : "member",
    });
    addHistory(c, person, "case", "เปิดเรื่อง " + reference + " · " + subject, {
      visible: true,
      topic: t.id,
    });
    if (a.role !== "M")
      pushNotice(f, person, "ticket", subject, text, "", t.id);
    return {
      id: t.id,
      message: "เปิดเคส " + reference + " แล้ว",
    };
  }
  const id = p.id();
  const t = found(
    await tx.supportRequest.findFirst({
      where: { id, enrollment: { cohortId: c.cohort } },
      include: { enrollment: true },
    }),
  );
  const info = f.get<CaseMeta>("case", id) ?? {
    type: "general",
    priority: "normal",
    updated: t.createdAt.toISOString(),
  };
  const rights = caseAccess(a, info, t, t.enrollment, f);
  const person = t.enrollmentId;
  if (
    key === "case.accept" ||
    key === "case.decline" ||
    key === "case.cancelTransfer"
  ) {
    fresh(!!info.offered && t.status !== "resolved", "คำขอโอนสิ้นสุดแล้ว");
    if (key === "case.cancelTransfer") check(rights.show);
    else check(rights.toMe);
    if (key === "case.accept") {
      const count = await tx.supportRequest.updateMany({
        where: { id, ownerGrantId: t.ownerGrantId },
        data: { ownerGrantId: a.grant, status: "in_progress" },
      });
      fresh(count.count === 1);
      info.takeover = undefined;
      info.takeoverUntil = undefined;
      info.previous = undefined;
      addHistory(c, person, "case", "ยืนยันรับช่วงโดย " + a.name, {
        caseId: id,
        owner: a.grant,
      });
      pushNotice(
        f,
        person,
        "ticket",
        "ผู้ดูแลเคส " + t.reference + " เปลี่ยนแล้ว",
        a.name,
        "",
        id,
      );
    } else {
      addHistory(
        c,
        person,
        "case",
        (key === "case.cancelTransfer" ? "ยกเลิกคำขอโอน" : "ไม่สามารถรับช่วงได้") +
          " · " +
          p.text("reason", 400),
        { caseId: id, owner: a.grant },
      );
    }
    info.offered = undefined;
    info.waiting = "staff";
  } else if (
    key === "case.claim" ||
    key === "case.claimLead" ||
    key === "root.takeover"
  ) {
    if (key === "case.claim") check(rights.canTake);
    else {
      check(rights.show);
      p.text("reason", 400);
    }
    if (a.role === "X" && key !== "case.claim") {
      check(key === "root.takeover");
      info.previous = t.ownerGrantId ?? undefined;
      info.takeoverUntil = p.date("until", false, true);
    }
    fresh(t.status !== "resolved", "เรื่องนี้ปิดแล้ว");
    const count = await tx.supportRequest.updateMany({
      where: { id, ownerGrantId: t.ownerGrantId },
      data: {
        ownerGrantId: a.role === "X" ? null : a.grant,
        status: "in_progress",
      },
    });
    fresh(count.count === 1, "เรื่องนี้มีคนรับไปแล้ว");
    info.takeover = a.role === "X" ? a.grant : undefined;
    info.offered = undefined;
    info.waiting = "staff";
    if (key !== "case.claim")
      pushNotice(
        f,
        person,
        "ticket",
        "ผู้ดูแลเคส " + t.reference + " เปลี่ยนแล้ว",
        a.name,
        "",
        id,
      );
    addHistory(
      c,
      person,
      "case",
      key === "case.claim"
        ? "รับเรื่อง"
        : "รับช่วง · " +
            p.text("reason", 400) +
            (info.takeoverUntil ? " · ถึง " + info.takeoverUntil : ""),
      { caseId: id, owner: a.grant },
    );
  } else if (key === "case.transfer" || key === "case.escalate") {
    check(rights.show && t.status !== "resolved");
    if (key === "case.escalate") check(rights.canAnswer);
    fresh(!info.offered, "มีคำขอโอนที่กำลังรอรับอยู่แล้ว");
    const destination =
      key === "case.escalate"
        ? t.enrollment.rmGrantId || c.staff.find((s) => s.role === "L")?.id
        : p.id("owner");
    const owner = found(
      c.staff.find((s) => s.id === destination),
      "ยังไม่มีผู้รับในรุ่นนี้",
    );
    assert(
      owner.id !== t.ownerGrantId && owner.id !== a.grant,
      "กรุณาเลือกผู้รับคนใหม่",
    );
    check(
      (owner.role === "R" && owner.id === t.enrollment.rmGrantId) ||
        (owner.role === "H" && owner.team === t.enrollment.team) ||
        (owner.role === "C" &&
          info.type === "general" &&
          owner.language === t.language &&
          owner.team === t.enrollment.team) ||
        owner.role === "L",
    );
    const reason = p.text("reason", 400);
    info.offered = owner.id;
    info.due = p.date("due", false, true);
    addHistory(c, person, "case", "ขอโอนให้ " + owner.name + " · " + reason, {
      caseId: id,
      next: info.due,
      owner: a.grant,
    });
  } else if (key === "case.split") {
    check(rights.canAnswer);
    const subject = p.text("subject", 160),
      text = p.text("text", 2000);
    const linked = await tx.supportRequest.create({
      data: {
        enrollmentId: person,
        language: t.language,
        subject,
        description: text,
        category: t.category,
        reference: "HD-" + uid().slice(0, 7).toUpperCase(),
        ownerGrantId: t.ownerGrantId,
        status: t.ownerGrantId ? "in_progress" : "received",
      },
    });
    f.set("case", linked.id, {
      ...info,
      parent: id,
      source: "staff",
      offered: undefined,
      initiator: a.name,
      waiting: "staff",
      updated: now(),
    });
    addHistory(c, person, "case", "แยกเรื่องเป็น " + linked.reference, {
      caseId: id,
    });
    return { id: linked.id, message: "แยกเรื่องและเชื่อมกับเคสเดิมแล้ว" };
  } else if (key === "case.reply" || key === "member.respond") {
    const member = key === "member.respond";
    check(member ? person === a.id : rights.canAnswer);
    fresh(t.status !== "resolved", "เปิดเคสอีกครั้งก่อนตอบ");
    const text = p.text("text", 3000);
    const visible = member || !p.bool("internal");
    const attachment = await storeCaseFile(c, id, p, visible);
    if (visible) {
      info.waiting = member ? "staff" : "member";
      if (!info.offered) info.due = undefined;
      await tx.supportMessage.create({
        data: {
          requestId: id,
          author: member ? "member" : "staff",
          text,
          clientMessageId: member ? c.request : undefined,
        },
      });
      await tx.supportRequest.update({
        where: { id },
        data: {
          status: t.ownerGrantId || info.takeover ? "in_progress" : "received",
          answer: member ? null : text,
          revision: { increment: 1 },
        },
      });
      if (!member) pushNotice(f, person, "ticket", t.subject, text, "", id);
    }
    addHistory(c, person, visible ? "message" : "note", text, {
      caseId: id,
      visible,
      owner: a.grant,
      attachment,
    });
  } else {
    check(rights.canAnswer);
    const closing = key === "case.close";
    fresh((t.status !== "resolved") === closing);
    const reason = p.text("reason", 500);
    assert(!closing || !!t.answer, "กรุณาตอบสมาชิกก่อนปิดเรื่อง");
    assert(!closing || !info.offered, "รอยืนยันรับช่วงหรือยกเลิกการโอนก่อนปิดเรื่อง");
    info.due = undefined;
    info.waiting = "staff";
    await tx.supportRequest.update({
      where: { id },
      data: {
        revision: { increment: 1 },
        resolvedAt: closing ? new Date() : null,
        status: closing
          ? "resolved"
          : t.ownerGrantId || info.takeover
            ? "in_progress"
            : "received",
      },
    });
    addHistory(c, person, "case", reason, { caseId: id });
    pushNotice(
      f,
      person,
      "ticket",
      closing ? "ปิดเรื่องแล้ว" : "เปิดเรื่องอีกครั้ง",
      t.subject,
      "",
      id,
    );
  }
  f.set("case", id, { ...info, updated: now() });
  return {
    id,
    message:
      (
        {
          "case.accept": "รับช่วงและแจ้งสมาชิกแล้ว",
          "case.decline": "ส่งเคสกลับเจ้าของเดิมแล้ว",
          "case.transfer": "ส่งคำขอแล้ว เจ้าของเดิมดูแลต่อจนกว่าผู้รับยืนยัน",
          "case.escalate": "ส่งให้ทีมดูแลยืนยันรับช่วงแล้ว",
          "case.claim": "รับเคสแล้ว",
          "case.reply": p.bool("internal")
            ? "เก็บโน้ตเฉพาะทีมแล้ว"
            : "ส่งคำตอบถึงสมาชิกแล้ว",
          "case.close": "ปิดเคสแล้ว",
          "member.respond": "ส่งข้อความแล้ว",
          "case.reopen": "เปิดเคสอีกครั้งแล้ว",
        } as Record<string, string>
      )[key] ?? "ปรับผู้รับผิดชอบเคสแล้ว",
  };
}
function sharedHeading(summary: string) {
  return Array.from(summary.trim().split(/\r?\n/, 1)[0]!)
    .slice(0, 150)
    .join("");
}

// A pause blocks outreach without changing the named consent. The member
// can still withdraw it and the team can continue internal review.
function requireActiveContact(c: Ctx, person: string) {
  fresh(
    !extra(c.f, person).paused,
    "สมาชิกขอพักการติดต่อ กรุณารอสมาชิกอนุญาตให้ติดต่ออีกครั้ง",
  );
}

export async function care(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  if (key === "contact.resume") {
    const e = await getPerson(c, p.id("person"));
    const prior = extra(c.f, e.id);
    fresh(!!prior.paused, "ไม่ได้พักการติดต่อ");
    assert(p.bool("confirmed"), "กรุณายืนยันว่าผู้เรียนอนุญาตให้ติดต่ออีกครั้งแล้ว");
    const reason = p.text("reason", 400);
    c.f.set("person", e.id, { ...prior, paused: false });
    for (const i of c.f.list<Invite>("invite"))
      if (
        i.person === e.id &&
        i.status === "hold" &&
        i.rsvp === "pending" &&
        eventMeta(c.f, i.event).state === "published"
      )
        c.f.set("invite", i.id, {
          ...i,
          status: "review",
          version: i.version + 1,
        });
    addHistory(c, e.id, "assignment", "กลับมาติดต่อได้ · " + reason);
    return { id: e.id, message: "ยกเลิกการพักแล้ว กรุณาตรวจคิวก่อนติดตาม" };
  }
  if (key === "call.message") {
    const person = p.id("person"),
      event = p.id("event");
    const old = await contactRow(c, event, person);
    const row = await readEvent(c, event);
    const claim = callClaim(c, old);
    fresh(!claim || holdsCall(c, claim), "มีคนกำลังติดตามรายนี้ กรุณาเลือกคนถัดไป");
    fresh(row.endsAt > new Date(), "ปิดกิจกรรมแล้ว");
    check(
      old.rsvp === "pending" &&
        !old.attendance &&
        !old.shadow &&
        old.status !== "hold" &&
        !extra(c.f, person).paused &&
        eventMeta(c.f, event).state === "published",
    );
    const text = p.text("text", 1200);
    cancelReminders(c.f, event, [person], "เจ้าหน้าที่ส่งคำเตือนรายคนแล้ว");
    pushNotice(c.f, person, "reminder", row.title, text, event, event);
    addHistory(c, person, "message", text, {
      owner: c.a.grant,
      event,
      visible: true,
    });
    return { id: old.id, message: "แจ้งสมาชิกในนัดที่ได้รับมอบหมายแล้ว" };
  }
  if (key === "call.assign") return callOwners(c, p);
  if (["call.log", "call.defer", "call.begin", "call.end"].includes(key))
    return logCall(c, p, key);
  if (key === "member.note") {
    const e = await getPerson(c, p.id("person"));
    addHistory(c, e.id, "note", p.text("text", 3000), {
      next: p.date("next", true, true),
      owner: c.a.grant,
    });
    return { id: e.id, message: "เก็บบันทึกภายในแล้ว" };
  }
  if (key === "member.rsvp") {
    const old = findInvite(c, p.id("event"), c.a.id);
    fresh(old.version === p.num("version", 1, 100000));
    const event = await readEvent(c, old.event);
    const details = eventMeta(c.f, old.event);
    fresh(details.respond !== false, "นัดนี้แจ้งเพื่อทราบเท่านั้น");
    fresh(
      event.endsAt > new Date() &&
        (!details.replyBy || Date.parse(details.replyBy) > Date.now()),
      "ปิดรับคำตอบแล้ว กรุณาติดต่อทีมดูแล",
    );
    const res = await sharedAnswer(
      c,
      old,
      p.one("choice", ["yes", "no"]),
      answer,
    );
    addHistory(
      c,
      c.a.id,
      "rsvp",
      res.rsvp === "yes"
        ? "ตอบเข้าร่วม"
        : res.rsvp === "no"
          ? "ตอบไม่เข้าร่วม"
          : "เข้าคิวสำรอง",
      { event: old.event, visible: true },
    );
    return {
      id: old.id,
      message: res.rsvp === "waitlist" ? "บันทึกเข้าคิวสำรองแล้ว" : "ยืนยันคำตอบแล้ว",
    };
  }
  if (key === "member.read") return readNotice(c, p.id());
  if (
    key.startsWith("case.") ||
    ["member.ask", "member.respond", "root.takeover"].includes(key)
  )
    return ticket(c, key, p);
  return deals(c, key, p);
}

async function deals(c: Ctx, key: string, p: Input): Promise<CommandResponse> {
  const { tx, a, f, cohort } = c;
  if (key === "need.create" || key === "member.feedback") {
    const person = key === "member.feedback" ? a.id : p.id("person");
    const e = await getPerson(c, person);
    const handoff = p.bool("handoff");
    const followUp = p.bool("followUp");
    const internal = handoff || followUp;
    if (internal) {
      check(key === "need.create" && a.role === "R" && e.rmGrantId === a.grant);
      assert(
        !(handoff && followUp) && !p.bool("callback"),
        "เลือกเก็บไว้ตามต่อหรือส่งให้หัวหน้า",
      );
    }
    assert(handoff || !p.has("uploadId"), "แนบรูปเฉพาะเรื่องที่ส่งให้หัวหน้า");
    const subject = internal
        ? followUp
          ? "เรื่องที่เก็บไว้ตามต่อ"
          : "ขอคำปรึกษาจากทีม"
        : p.text("subject", 150),
      description = internal ? "" : p.text("description", 2000),
      id = uid();
    const n: Need = {
      id,
      person,
      subject,
      description,
      callback: key === "member.feedback" || p.bool("callback"),
      ...(followUp && { followUp }),
      due: p.raw.due ? p.date("due", false, true) : undefined,
      consent: false,
      at: now(),
      source: a.role === "M" ? "member" : "rm",
      owner: e.rmGrantId ?? "",
      status: "pending",
    };
    if (n.due) assert(n.callback || followUp, "ระบุว่าสมาชิกขอให้ติดต่อกลับก่อนลงนัด");
    await linkFromChat(c, p, person, "needs", id);
    f.set("need", id, n);
    if (followUp) {
      // Keep the RM's private memo out of any later member-facing projection.
      f.set("rmMemo", id, p.text("text", 6000));
      return { id, message: "เก็บไว้ในงานของคุณแล้ว" };
    }
    if (handoff) {
      const file = p.has("uploadId")
        ? await storeReviewImage(c, id, p.id("uploadId"))
        : undefined;
      const result = reviewNeed(
        c,
        n,
        e.rmGrantId,
        new Input({ action: "submit", text: p.raw.text }),
        file,
      );
      addHistory(c, person, "need", "ส่งเรื่องให้หัวหน้าช่วย", {
        owner: n.owner,
        topic: n.id,
      });
      return result;
    }
    addHistory(c, person, "need", "คำขอ · " + subject, {
      owner: n.owner,
      topic: n.id,
    });
    return { id, message: "บันทึกเรื่องที่ต้องดูแลแล้ว" };
  }
  if (key.startsWith("need.") || key === "member.consent") {
    const n = found(f.get<Need>("need", p.id()));
    const e = await getPerson(c, n.person);
    if (n.followUp) {
      check(a.role === "R" && e.rmGrantId === a.grant);
      check(
        (key === "need.review" && p.raw.action === "submit") ||
          (key === "need.update" &&
            ["contacted", "closed"].includes(String(p.raw.status))),
      );
    }
    if (a.role === "H") {
      // Managers may act only on requests intentionally escalated or already
      // handed over by their team. A guessed request ID does not widen access.
      check(!!n.deal || !!readReview(f, n.id));
      if (key === "need.update") check(p.raw.status === "consent");
    }
    if (key === "need.review") return reviewNeed(c, n, e.rmGrantId, p);
    if (key === "member.consent") {
      const consent = p.bool("consent");
      assert(
        ["consent", "ready", "referred"].includes(n.status),
        "ยังไม่มีคำขออนุญาตสำหรับเรื่องนี้",
      );
      if (consent)
        check(
          n.status === "consent" && !!n.shared && !!n.recipient,
          "โปรดตรวจขอบเขตที่ทีมแจ้งก่อนอนุญาต",
        );
      f.set("handoffLog", uid(), {
        need: n.id,
        person: e.id,
        recipient: n.recipient,
        summary: n.shared,
        via: "portal",
        by: a.id,
        at: now(),
        consent,
      });
      markRequest(f, n.id, consent ? "approved" : "declined");
      if (!consent) finishReview(f, n.id);
      f.set("need", n.id, {
        ...n,
        consent,
        status: consent
          ? n.deal
            ? "referred"
            : "ready"
          : n.deal
            ? "withdrawn"
            : "declined",
        consentBy: consent ? a.id : "",
        via: "portal",
        recordedBy: a.id,
        confirmedAt: now(),
        until: "",
      });
      if (n.deal) {
        const old = found(f.get<DealMeta>("deal", n.deal));
        check(old.need === n.id);
        const row = found(
          await tx.businessDeal.findFirst({
            where: { id: n.deal, officeManaged: true, enrollmentId: n.person },
          }),
        );
        fresh(
          !["won", "lost", "withdrawn"].includes(old.stage ?? row.stage),
          "ดีลนี้ปิดแล้ว",
        );
        f.set<DealMeta>("deal", n.deal, {
          ...old,
          contactAllowed: consent,
          partner: "",
          partnerUntil: "",
          partnerNote: "",
          stage: consent ? old.stage : "withdrawn",
          // Consent renewal cannot resurrect a previous chat room.
          assignment: consent ? { key: uid(), at: now() } : old.assignment,
        });
        await tx.businessDeal.update({
          where: { id: row.id },
          data: { version: { increment: 1 } },
        });
      }
      addHistory(
        c,
        n.person,
        "need",
        consent ? "สมาชิกยืนยันให้ส่งต่อ" : "สมาชิกปฏิเสธหรือถอนการส่งต่อ",
        { topic: n.id },
      );
      return { id: n.id, message: "บันทึกตัวเลือกของคุณแล้ว" };
    }
    if (key === "need.update") {
      fresh(n.status !== "closed" && n.status !== "withdrawn", "คำขอนี้ปิดแล้ว");
      const next = p.one("status", ["contacted", "consent", "closed"]);
      if (next === "consent") requireActiveContact(c, e.id);
      const target =
        next === "consent"
          ? found(
              c.staff.find(
                (s) => s.role === "B" && s.account === p.id("owner"),
              ),
              "เลือก BD ที่จะรับเรื่อง",
            )
          : undefined;
      if (n.deal) {
        fresh(
          next === "consent" &&
            n.status === "referred" &&
            n.consent &&
            !!n.shared &&
            !!n.until &&
            Date.parse(n.until) <= Date.now(),
          "เรื่องนี้ส่งต่อแล้วหรือกำลังรออนุญาต",
        );
        const current = found(f.get<DealMeta>("deal", n.deal));
        const row = found(
          await tx.businessDeal.findFirst({
            where: { id: n.deal, officeManaged: true, enrollmentId: n.person },
          }),
        );
        check(
          current.need === n.id &&
            row.ownerId === target?.account &&
            current.description === n.shared &&
            p.text("text", 1200) === n.shared,
          "ต้องใช้ขอบเขตเดิมของดีลนี้",
        );
        fresh(
          !["won", "lost", "withdrawn"].includes(current.stage ?? row.stage),
          "ดีลนี้ปิดแล้ว",
        );
        f.set<DealMeta>("deal", row.id, {
          ...current,
          contactAllowed: false,
          partner: "",
          partnerUntil: "",
          partnerNote: "",
        });
        await tx.businessDeal.update({
          where: { id: row.id },
          data: { version: { increment: 1 } },
        });
      }
      const text = p.text("text", 1200);
      markRequest(
        f,
        n.id,
        next === "consent"
          ? "confirmed"
          : next === "contacted"
            ? "reached"
            : "closed",
      );
      f.set("need", n.id, {
        ...n,
        status: next,
        via: undefined,
        recordedBy: undefined,
        confirmedAt: undefined,
        recipient: target?.account,
        recipientName: target?.name,
        shared: next === "consent" ? text : n.shared,
        consent: false,
        consentBy: "",
        until: "",
      });
      if (next !== "contacted") finishReview(f, n.id);
      addHistory(c, n.person, "need", text, { topic: n.id });
      if (next === "consent")
        pushNotice(
          f,
          n.person,
          "need",
          "ขออนุญาตส่งให้ BD ภายนอก",
          [target?.name, text].filter(Boolean).join(" · "),
          "",
          n.id,
        );
      return {
        id: n.id,
        message:
          next === "consent" ? "ส่งรายละเอียดให้สมาชิกเลือกแล้ว" : "บันทึกความคืบหน้าแล้ว",
      };
    }
    if (key === "need.reassign") {
      const staff = found(
        c.staff.find((x) => x.id === p.id("owner") && x.role === "R"),
      );
      check(
        staff.id === e.rmGrantId ||
          (extra(f, e.id).coverage === staff.id &&
            Date.parse(extra(f, e.id).coverageTo ?? "") > Date.now()),
      );
      f.set("need", n.id, { ...n, owner: staff.id });
      addHistory(
        c,
        n.person,
        "need",
        "ส่งงานให้ " + staff.name + " · " + p.text("reason", 300),
        { topic: n.id },
      );
      return { id: n.id, message: "มอบหมายคำขอแล้ว" };
    }
    check(key === "need.refer");
    requireActiveContact(c, e.id);
    if (p.has("via")) {
      fresh(
        !n.deal && ["pending", "contacted", "consent"].includes(n.status),
        "เรื่องนี้ไม่อยู่ระหว่างขออนุญาต",
      );
      const owner = found(
        c.staff.find((s) => s.role === "B" && s.account === p.id("owner")),
      );
      check(p.bool("confirmed"), "กรุณายืนยันคำอนุญาตของสมาชิก");
      Object.assign(n, {
        recipient: owner.account,
        recipientName: owner.name,
        via: p.one("via", ["call", "chat"]),
        recordedBy: a.id,
        confirmedAt: now(),
        consentBy: e.id,
        consent: true,
        shared: p.text("text", 1200),
        status: "ready",
        until: "",
      });
      f.set("handoffLog", uid(), {
        need: n.id,
        person: e.id,
        recipient: n.recipient,
        summary: n.shared,
        via: n.via,
        by: a.id,
        at: n.confirmedAt,
        consent: true,
      });
      markRequest(f, n.id, "confirmed");
      markRequest(f, n.id, "approved");
      addHistory(
        c,
        e.id,
        "need",
        "บันทึกคำอนุญาตทาง" +
          (n.via === "call" ? "โทรศัพท์" : "แชต") +
          " ให้ " +
          owner.name +
          " · " +
          n.shared,
        { topic: n.id },
      );
    }
    fresh(!n.deal && n.status === "ready", "เรื่องนี้ส่งไปแล้วหรือยังไม่ได้รับอนุญาต");
    check(
      !!n.recipient &&
        c.staff.some((s) => s.role === "B" && s.account === n.recipient),
      "โปรดขออนุญาตสำหรับผู้รับอีกครั้ง",
    );
    check(
      n.consent &&
        n.consentBy === e.id &&
        (n.until ? Date.parse(n.until) > Date.now() : !!n.recipient) &&
        !!n.shared,
      "ต้องได้รับอนุญาตที่ยังไม่หมดอายุเป็นรายเรื่อง",
    );
    // The RM's internal heading and files never become the public subject.
    const topic = readReview(f, n.id)?.internalTitle
      ? sharedHeading(n.shared)
      : n.subject;
    const deal = await tx.businessDeal.create({
      data: {
        enrollmentId: e.id,
        topic,
        ownerId: n.recipient,
        nextStep: "ติดต่อสมาชิก",
        nextAt: p.raw.due
          ? new Date(p.date("due", false, true))
          : !p.has("due") && n.due && Date.parse(n.due) > Date.now()
            ? new Date(n.due)
            : null,
      },
    });
    await trackDeal(tx, a.id, "deal.referred", null, deal);
    const assignment = { key: uid(), at: deal.createdAt.toISOString() };
    f.set<DealMeta>("deal", deal.id, {
      need: n.id,
      description: n.shared,
      contactAllowed: true,
      assignment,
    });
    finishReview(f, n.id);
    markRequest(f, n.id, "referred");
    f.set("need", n.id, { ...n, status: "referred", deal: deal.id });
    addHistory(c, e.id, "deal", "ส่งให้ทีม BD · " + topic, {
      deal: deal.id,
      dealAssignment: assignment.key,
      visible: true,
    });
    pushNotice(
      f,
      e.id,
      "deal",
      "ส่งเรื่องให้ BD แล้ว",
      [topic === n.shared ? "" : topic, n.recipientName, n.shared]
        .filter(Boolean)
        .join(" · "),
      "",
      deal.id,
    );
    return { id: deal.id, message: "ส่งเฉพาะข้อมูลที่ตกลงให้ BD แล้ว" };
  }
  const id = p.id();
  const row = found(
    await tx.businessDeal.findFirst({
      where: { id, officeManaged: true, enrollment: { cohortId: cohort } },
    }),
  );
  const m = found(f.get<DealMeta>("deal", id));
  const need = found(f.get<Need>("need", m.need));
  check(need.person === row.enrollmentId && need.deal === row.id);
  const person = found(
    await tx.enrollment.findFirst({
      where: { id: row.enrollmentId, cohortId: cohort },
    }),
  );
  check(publicDeal(a, m, row.ownerId, assignedTo(a, f, person)));
  if (key === "deal.income") {
    check(a.role === "X" && row.stage === "won" && m.stage === "won");
    fresh(row.version === p.num("version", 1, 100000));
    const receipt = {
      amount: p.num("income", 0, 999999999999),
      evidence: p.text("evidence", 300),
      by: a.id,
      at: now(),
    };
    f.set("income", id, receipt);
    f.set("incomeLog", uid(), { ...receipt, deal: id });
    await tx.businessDeal.update({
      where: { id },
      data: { version: { increment: 1 } },
    });
    return { id, message: "ยืนยันรายรับ C2T แล้ว" };
  }
  check(!p.has("income"), "Root ยืนยันรายรับแยกจากผลดีล");
  fresh(person.status === "approved", "พักการติดตามระหว่างพักสิทธิ์การเรียน");
  requireActiveContact(c, person.id);
  const stage = m.stage ?? row.stage;
  check(
    need.consent && m.contactAllowed,
    "การอนุญาตสิ้นสุดแล้ว โปรดให้ RM ขออนุญาตอีกครั้ง",
  );
  fresh(row.version === p.num("version", 1, 100000));
  fresh(!["won", "lost", "withdrawn"].includes(stage), "ดีลนี้ปิดแล้ว");
  check(
    contactAllowed(need, m, row.ownerId, stage) ||
      (key === "deal.transfer" && !row.ownerId),
    "การอนุญาตสิ้นสุดแล้ว โปรดให้ RM ขออนุญาตอีกครั้ง",
  );
  const firstAssignment =
    key === "deal.transfer" && !row.ownerId && !m.released && !m.assignment;
  const note =
    key === "deal.accept"
      ? "BD รับเรื่องแล้ว"
      : p.text("text", 900, firstAssignment);
  let updated = { ...m };
  const update: {
    stage?: "new" | "contacted" | "negotiating" | "won" | "lost";
    ownerId?: string | null;
    topic?: string;
    nextAt?: Date | null;
    nextStep?: string;
  } = {};
  // A BD may acknowledge explicitly or start work straight away. Assignment,
  // supervisor edits and a declined handoff never count as pickup. Persist
  // the acknowledgement with the action so both share one assignment key.
  if (
    (key === "deal.accept" || key === "deal.work") &&
    a.role === "B" &&
    awaitingAcceptance(m, row.ownerId, stage)
  ) {
    const assignment = m.assignment ?? {
      key: uid(),
      at: row.createdAt.toISOString(),
    };
    updated.assignment = { ...assignment, acceptedAt: now() };
    markRequest(f, need.id, "bdAccepted");
    addHistory(c, person.id, "deal", "BD รับเรื่องแล้ว", {
      deal: id,
      visible: true,
      dealAssignment: assignment.key,
    });
  }
  if (key === "deal.accept" || key === "deal.return") {
    check(a.role === "B" && row.ownerId === a.id);
    if (key === "deal.accept")
      fresh(awaitingAcceptance(m, row.ownerId, stage), "BD รับเรื่องนี้แล้ว");
    else {
      update.ownerId = null;
      update.nextStep = "รอหัวหน้าทีมมอบหมาย BD ใหม่";
      updated = {
        ...m,
        stage: row.stage,
        partner: "",
        partnerUntil: "",
        partnerNote: "",
        released: { at: now(), by: a.name, reason: note },
      };
      addHistory(c, person.id, "deal", "คืนเรื่องให้หัวหน้าทีม · " + note, {
        deal: id,
        visible: true,
      });
      pushNotice(
        f,
        person.id,
        "need",
        "ทีมกำลังหาผู้รับผิดชอบใหม่",
        row.topic,
        "",
        need.id,
      );
    }
  } else if (key === "deal.updatePartner") {
    check(
      a.id === m.partner &&
        !!m.partnerUntil &&
        Date.parse(m.partnerUntil) > Date.now(),
    );
    addHistory(c, person.id, "partner", note, { deal: id, owner: a.id });
  } else if (key === "deal.partner") {
    check(row.ownerId === a.id || a.role === "X");
    const partner = p.id("partner");
    const trust = c.sys.get<{ role: string; cohort: string }>("trust", partner);
    check(
      !!trust &&
        trust.role === "Y" &&
        trust.cohort === cohort &&
        !!(await tx.administrator.findFirst({
          where: { id: partner, enabled: true },
        })),
    );
    const until = p.date("until", false, true);
    check(
      need.consent &&
        !!need.until &&
        Date.parse(need.until) >= Date.parse(until) &&
        p.bool("confirmed"),
      "โปรดยืนยันขอบเขตและตรวจวันสิ้นสุดที่สมาชิกอนุญาต",
    );
    updated = { ...m, partner, partnerUntil: until, partnerNote: note };
    addHistory(c, person.id, "partner", note, { deal: id, owner: partner });
  } else if (key === "deal.transfer") {
    check(["X", "L", "H"].includes(a.role) && assignedTo(a, f, person));
    const owner = found(
      c.staff.find((s) => s.account === p.id("owner") && s.role === "B"),
    );
    fresh(owner.account !== row.ownerId, "กรุณาเลือกผู้รับผิดชอบใหม่");
    check(p.bool("confirmed"), "ให้สมาชิกอนุญาตผู้รับใหม่ก่อนส่งต่อ");
    const via = p.one("via", ["call", "chat"]);
    const shared = p.has("shared") ? p.text("shared", 1200) : m.description;
    f.set("handoffLog", uid(), {
      need: need.id,
      person: need.person,
      recipient: owner.account,
      summary: shared,
      via,
      by: a.id,
      at: now(),
      consent: true,
    });
    f.set("need", need.id, {
      ...need,
      recipient: owner.account,
      recipientName: owner.name,
      shared,
      consentBy: person.id,
      until:
        need.until && Date.parse(need.until) > Date.now() ? need.until : "",
      recordedBy: a.id,
      confirmedAt: now(),
      via,
    });
    pushNotice(
      f,
      need.person,
      "need",
      row.ownerId ? "เปลี่ยนผู้ดูแลตามที่อนุญาต" : "ส่งเรื่องให้ BD ตามที่อนุญาต",
      owner.name + " · " + shared,
      "",
      need.id,
    );
    update.ownerId = owner.account;
    if (readReview(f, need.id)?.internalTitle)
      update.topic = sharedHeading(shared);
    update.nextStep = "ติดต่อสมาชิก";
    if (p.raw.due) update.nextAt = new Date(p.date("due", false, true));
    else if (p.bool("replaceAppointment")) update.nextAt = null;
    const assignment = { key: uid(), at: now() };
    updated = {
      ...updated,
      description: shared,
      stage: row.stage,
      assignment,
      released: undefined,
      partner: "",
      partnerNote: "",
      partnerUntil: "",
    };
    finishReview(f, need.id);
    addHistory(
      c,
      person.id,
      "deal",
      ["มอบหมายให้ " + owner.name, note].filter(Boolean).join(" · "),
      {
        deal: id,
        visible: true,
      },
    );
  } else if (key === "deal.more") {
    check(row.ownerId && assignedTo(a, f, person) && stage === "returned");
    updated.stage = row.stage;
    update.nextStep = note;
    update.nextAt = p.raw.due ? new Date(p.date("due", false, true)) : null;
    addHistory(c, person.id, "deal", "ตอบข้อมูลที่ BD ขอ · " + note, {
      deal: id,
      dealAssignment: m.assignment?.key,
      dealReply: a.role === "R" ? "rm" : "supervisor",
      visible: true,
    });
  } else {
    check(key === "deal.work");
    const next = p.one("stage", [
      "new",
      "contacted",
      "negotiating",
      "won",
      "lost",
      "returned",
    ]);
    fresh(stage !== "returned", "รอ RM ให้ข้อมูลเพิ่มเติมก่อน");
    fresh(!!row.ownerId, "ให้หัวหน้าทีมมอบหมาย BD ก่อน");
    fresh(next !== "new" || stage === "new", "ไม่สามารถย้อนเป็นยังไม่ได้ติดต่อ");
    check(row.ownerId === a.id || a.role === "X");
    if (p.has("brief")) await writeBrief(tx, id, p.raw.brief);
    const closed = ["lost", "won"].includes(next);
    if (!closed)
      check(
        need.consent && (!need.until || Date.parse(need.until) > Date.now()),
        "การอนุญาตสิ้นสุดแล้ว",
      );
    if (next !== "returned") update.stage = next;
    if (p.has("value") && p.raw.value !== "")
      updated.value = p.num("value", 0, 999999999999);
    if (next === "won") {
      if (!p.has("value") || p.raw.value === "") updated.value = undefined;
    }
    if (next === "lost")
      updated.loss = p.one("loss", [
        "ราคา",
        "ช่วงเวลา",
        "ไม่ตรงความต้องการ",
        "เลือกผู้ให้บริการอื่น",
        "ติดต่อไม่ได้",
        "อื่น ๆ",
      ]);
    if (closed) updated.closedAt = now();
    updated.stage = next;
    update.nextAt =
      closed || !p.raw.due ? null : new Date(p.date("due", false, true));
    update.nextStep = note;
    addHistory(c, person.id, "deal", note, {
      deal: id,
      dealAssignment: updated.assignment?.key,
      status: next,
      visible: true,
    });
    if (closed) {
      updated = { ...updated, partner: "", partnerUntil: "" };
      finishReview(f, need.id);
      f.set("need", need.id, { ...need, status: "closed" });
      pushNotice(
        f,
        person.id,
        "deal",
        "ทีมอัปเดตเรื่องของคุณแล้ว",
        row.topic,
        "",
        id,
      );
    }
  }
  if (updated.assignment && key === "deal.work" && a.role === "B") {
    updated.assignment = {
      ...updated.assignment,
      hasBrief: updated.assignment.hasBrief || p.has("brief"),
      hasEstimate:
        updated.assignment.hasEstimate ||
        (p.has("value") && p.raw.value !== ""),
    };
  }
  const saved = await tx.businessDeal.update({
    where: { id, version: row.version },
    data: { ...update, version: { increment: 1 } },
  });
  await trackDeal(tx, a.id, key, row, saved, note);
  f.set("deal", id, updated);
  const message =
    key === "deal.transfer"
      ? "มอบหมายแล้ว รอ BD รับเรื่อง"
      : key === "deal.accept"
        ? "รับเรื่องแล้ว"
        : key === "deal.return"
          ? "ส่งคืนหัวหน้าทีมแล้ว"
          : "บันทึกความคืบหน้าดีลแล้ว";
  return { id, message };
}
