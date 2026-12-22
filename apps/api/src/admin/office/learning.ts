import type {
  CommandResponse,
  Invite,
  Mark,
  Need,
  Review,
  Post,
} from "@c2t/types/office";
import type { Input } from "./input.js";
import {
  type Ctx,
  now,
  uid,
  getPerson,
  assert,
  check,
  found,
  fresh,
  extra,
  meta,
  eventMeta,
  findInvite,
  addHistory,
  keyFor,
  pushNotice,
} from "./facts.js";
import { readEvent, requestReview } from "./programme.js";
import type { PersonalMark, SurveyMeta } from "./snapshot.js";

async function groupWork(c: Ctx, key: string, p: Input) {
  const { tx, f, cohort } = c;
  const roster = await tx.enrollment.findMany({
    where: { cohortId: cohort, status: "approved" },
    include: { placement: true },
  });
  const teams = await tx.cohortGroup.findMany({ where: { cohortId: cohort } });
  const foundTeam = (id: string) =>
    found(
      teams.find((t) => t.id === id),
      "ไม่พบกลุ่มในรุ่นนี้",
    );
  const capacity = (id: string) => f.get<number>("limit", id) ?? 1000;
  const bump = async () =>
    tx.cohort.update({
      where: { id: cohort },
      data: { rosterVersion: { increment: 1 } },
    });
  if (key === "group.save") {
    const count = p.num("count", 1, 50, 1),
      id = p.id("id", true);
    if (id) foundTeam(id);
    const limit = p.num("limit", 1, 1000);
    const name = p.text("name", 80);
    assert(!id || count === 1, "แก้ไขได้ทีละกลุ่ม");
    assert(
      !id || roster.filter((x) => x.placement?.groupId === id).length <= limit,
      "มีคนมากกว่าความจุใหม่",
    );
    for (let i = 0; i < count; i++) {
      const label =
        count > 1
          ? name + " " + (i < 26 ? String.fromCharCode(65 + i) : i + 1)
          : name;
      const nameKey = label.toLocaleLowerCase().normalize("NFC");
      assert(
        !teams.find((x) => x.nameKey === nameKey && x.id !== id),
        "มีชื่อกลุ่มนี้แล้ว",
      );
      const team = id
        ? await tx.cohortGroup.update({
            where: { id },
            data: { name: label, nameKey, version: { increment: 1 } },
          })
        : await tx.cohortGroup.create({
            data: { cohortId: cohort, name: label, nameKey },
          });
      f.set("limit", team.id, limit);
    }
    await bump();
    return { count, message: "บันทึกกลุ่มฉบับร่างแล้ว" };
  }
  if (key === "group.remove") {
    const id = foundTeam(p.id()).id;
    assert(
      !roster.some((e) => e.placement?.groupId === id),
      "กรุณาย้ายสมาชิกออกก่อนยุบกลุ่ม",
    );
    assert(
      !(await tx.publishedGroup.findFirst({
        where: { cohortId: cohort, groupId: id },
      })),
      "กรุณาเผยแพร่การย้ายสมาชิกก่อนยุบกลุ่ม",
    );
    await tx.classPlacement.updateMany({
      where: { groupId: id },
      data: { groupId: null },
    });
    await tx.cohortGroup.delete({ where: { id } });
    f.remove("limit", id);
    await bump();
    return { id, message: "ลบกลุ่มว่างแล้ว" };
  }
  if (key === "group.place") {
    const moves = p.rows("moves", 1000);
    const next = new Map(roster.map((e) => [e.id, e.placement?.groupId ?? ""]));
    const changed = new Set<string>();
    for (const r of moves) {
      const who = r.id("person"),
        target = r.id("group", true);
      assert(next.has(who) && !changed.has(who), "ตรวจชื่อซ้ำหรือทะเบียนนอกขอบเขต");
      if (target) foundTeam(target);
      next.set(who, target);
      changed.add(who);
    }
    for (const g of teams)
      assert(
        [...next.values()].filter((id) => id === g.id).length <= capacity(g.id),
        g.name + " มีสมาชิกเกินความจุ",
      );
    for (const enrollmentId of changed) {
      const groupId = next.get(enrollmentId) || null;
      await tx.classPlacement.upsert({
        where: { enrollmentId },
        create: { enrollmentId, groupId },
        update: { groupId, version: { increment: 1 } },
      });
    }
    await bump();
    return {
      count: moves.length,
      message: "ปรับร่าง " + moves.length + " คน ยังไม่เปลี่ยนห้องของสมาชิก",
    };
  }
  assert(
    teams.length > 0 &&
      roster.length > 0 &&
      roster.every(
        (e) =>
          e.placement?.groupId &&
          teams.some((g) => g.id === e.placement?.groupId),
      ),
    "จัดกลุ่มผู้เรียนที่อนุมัติให้ครบก่อนเผยแพร่",
  );
  check(key === "group.publish");
  const old = new Map(
    (
      await tx.publishedGroupMembership.findMany({
        where: { cohortId: cohort },
      })
    ).map((x) => [x.enrollmentId, x.groupId]),
  );
  await tx.publishedGroup.deleteMany({ where: { cohortId: cohort } });
  let count = 0;
  for (const g of teams) {
    const ids = roster
      .filter((m) => m.placement?.groupId === g.id)
      .map((x) => x.id);
    if (!ids.length) continue;
    await tx.publishedGroup.create({
      data: {
        cohortId: cohort,
        groupId: g.id,
        name: g.name,
        enrollmentIds: JSON.stringify(ids),
      },
    });
    for (const id of ids)
      if (old.get(id) !== g.id) {
        await tx.publishedGroupMembership.deleteMany({
          where: { cohortId: cohort, enrollmentId: id },
        });
        await tx.publishedGroupMembership.create({
          data: { cohortId: cohort, enrollmentId: id, groupId: g.id },
        });
        pushNotice(
          f,
          id,
          "group",
          "กลุ่มของคุณ · " + g.name,
          "เปิดดูกิจกรรมและห้องสนทนาของกลุ่มได้แล้ว",
          "",
          g.id,
        );
        count++;
      }
  }
  await tx.cohort.update({
    where: { id: cohort },
    data: { groupsPublished: true, rosterVersion: { increment: 1 } },
  });
  const settings = meta(f);
  f.set("cohort", "main", {
    ...settings,
    features: [...new Set([...settings.features, "groups"])],
  });
  return { count, message: "เผยแพร่กลุ่มแล้ว แจ้งสมาชิกที่เปลี่ยน " + count + " คน" };
}
async function attendance(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { f, tx } = c;
  const id = (await readEvent(c, p.id("event"))).id;
  const m = eventMeta(f, id);
  assert(["published", "done"].includes(m.state), "ยังไม่ได้เผยแพร่กิจกรรม");
  if (key === "attendance.open" || key === "attendance.end") {
    const open = key === "attendance.open";
    fresh(open ? m.checkin !== "open" : m.checkin === "open");
    if (open && m.checkin === "closed") p.text("reason", 400);
    f.set("event", id, {
      ...m,
      checkin: open ? "open" : "closed",
      version: m.version + 1,
    });
    return { id, message: open ? "เปิดรอบเช็กชื่อแล้ว" : "ปิดรอบเช็กชื่อแล้ว" };
  }
  const self = key === "member.checkin";
  const ids = self ? [c.a.id] : p.ids();
  const status = self
    ? "present"
    : p.one("status", ["present", "late", "absent", "excused"]);
  const reason = p.text("reason", 500, true);
  assert(
    m.checkin === "open" || (!self && m.checkin === "closed" && reason),
    "ยังไม่เปิดเช็กชื่อ หรือปิดรอบแล้ว กรุณาระบุเหตุผลเมื่อแก้ข้อมูล",
  );
  for (const enrollmentId of ids) {
    const inv = findInvite(c, id, enrollmentId);
    await getPerson(c, enrollmentId);
    const where = { enrollmentId_sessionId: { enrollmentId, sessionId: id } };
    const prior = await tx.classAttendance.findUnique({ where });
    fresh(!self || !prior, "ลงชื่อแล้ว หากข้อมูลผิดกรุณาแจ้งเจ้าหน้าที่");
    if (prior && prior.status !== status)
      assert(reason, "ระบุเหตุผลการแก้ไขการเข้าเรียน");
    if (prior?.status === status) continue;
    await tx.classAttendance.upsert({
      where,
      create: { enrollmentId, sessionId: id, status },
      update: { status, version: { increment: 1 } },
    });
    f.set("invite", inv.id, {
      ...inv,
      attendance: status,
      checkedAt: now(),
      checkedVia: self
        ? "QR ห้อง"
        : key === "attendance.scan"
          ? "QR ผู้เรียน"
          : "เจ้าหน้าที่",
      version: inv.version + 1,
    });
    if (
      m.checkin === "closed" ||
      (await tx.classMark.findUnique({ where }))?.published
    ) {
      requestReview(
        c,
        "attendance",
        enrollmentId,
        id,
        reason || "แก้การเข้าเรียนหลังให้คะแนน",
        (prior?.status ?? "ไม่มีข้อมูล") + " → " + status,
      );
      f.set("person", enrollmentId, {
        ...extra(f, enrollmentId),
        certified: false,
      });
    }
    addHistory(c, enrollmentId, "attendance", reason || "ลงเวลาเข้าเรียน", {
      event: id,
      status,
    });
    pushNotice(
      f,
      enrollmentId,
      "attendance",
      "อัปเดตการเข้าเรียนแล้ว",
      "ตรวจสอบได้ในประวัติการเข้าเรียน",
      id,
      id,
    );
  }
  return {
    count: ids.length,
    message: "บันทึกการเข้าเรียน " + ids.length + " คนแล้ว",
  };
}
async function surveys(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { tx, f, a } = c;
  const id = (await readEvent(c, p.id("event"))).id;
  const info = f.get<SurveyMeta>("survey", id);
  if (key === "survey.save") {
    const deadline = p.date("deadline", false, true);
    const title = p.text("title", 160),
      question = p.text("question", 1500);
    assert(!info?.visible, "แบบสำรวจเผยแพร่แล้ว");
    const eligibleIds = JSON.stringify(
      f
        .list<Invite>("invite")
        .filter((i) => i.event === id)
        .map((i) => i.person),
    );
    await tx.reflectionRound.upsert({
      where: { sessionId: id },
      create: {
        sessionId: id,
        closesAt: new Date(deadline),
        eligibleIds,
        state: "paused",
      },
      update: {
        closesAt: new Date(deadline),
        eligibleIds,
        state: "paused",
        version: { increment: 1 },
      },
    });
    f.set("survey", id, { title, question, visible: false });
    return { id, message: "เก็บแบบสำรวจเป็นร่างแล้ว" };
  }
  const round = found(
    await tx.reflectionRound.findUnique({ where: { sessionId: id } }),
  );
  const survey = found(info);
  const recipients: string[] = JSON.parse(round.eligibleIds ?? "[]");
  if (key === "survey.state") {
    const state = p.one("status", ["open", "paused", "closed"]);
    if (state === "open") {
      assert(
        meta(f).features.includes("surveys"),
        "กรุณาเปิดเมนูแบบสำรวจของรุ่นนี้ก่อน",
      );
      assert(round.closesAt > new Date(), "เลยกำหนดตอบแบบสำรวจแล้ว");
      assert(recipients.length > 0, "ยังไม่มีผู้รับ กรุณาเผยแพร่กิจกรรมและปรับร่างก่อน");
      if (!survey.visible)
        for (const person of recipients)
          pushNotice(
            f,
            person,
            "survey",
            survey.title,
            survey.question,
            id,
            id,
          );
    }
    await tx.reflectionRound.update({
      where: { sessionId: id },
      data: { state, version: { increment: 1 } },
    });
    f.set("survey", id, { ...survey, visible: true });
    return { id, message: "อัปเดตสถานะแบบสำรวจแล้ว" };
  }
  check(recipients.includes(a.id) && meta(f).features.includes("surveys"));
  fresh(
    survey.visible && round.state === "open" && round.closesAt > new Date(),
    "ปิดรับคำตอบแล้ว",
  );
  const text = p.text("text", 2500),
    callback = p.bool("callback");
  const e = await getPerson(c, a.id);
  const where = {
    enrollmentId_sessionId: { enrollmentId: e.id, sessionId: id },
  };
  fresh(!(await tx.reflectionReply.findUnique({ where })), "ส่งคำตอบแล้ว");
  await tx.reflectionReply.create({
    data: {
      enrollmentId: e.id,
      sessionId: id,
      status: "submitted",
      answers: { text, callback },
    },
  });
  if (callback) {
    const key = uid();
    f.set<Need>("need", key, {
      id: key,
      person: e.id,
      subject: survey.title,
      description: p.text("request", 1000),
      callback: true,
      consent: false,
      source: "survey",
      at: now(),
      owner: e.rmGrantId ?? "",
      status: "pending",
    });
  }
  return { id, message: callback ? "ส่งคำตอบและคำขอให้ทีมติดต่อแล้ว" : "ส่งคำตอบแล้ว" };
}
async function grades(c: Ctx, key: string, p: Input): Promise<CommandResponse> {
  const { tx, f, a } = c;
  const settings = meta(f);
  if (key === "score.policy") {
    f.set("cohort", "main", {
      ...settings,
      threshold: p.num("threshold", 0, 100),
      maxBonus: p.num("maxBonus", 0, 100),
    });
    return { message: "บันทึกเกณฑ์ของรุ่นนี้แล้ว" };
  }
  if (key === "grade.certify") {
    const ids = p.ids();
    for (const id of ids) {
      const member = await getPerson(c, id);
      assert(
        !f
          .list<Review>("review")
          .some((r) => r.person === id && r.state === "pending"),
        "ยังมีรายการทบทวนของ " + member.member.displayName,
      );
      const marks = await tx.classMark.findMany({
        where: { enrollmentId: id, published: true },
      });
      assert(
        marks.length &&
          marks.reduce((sum, x) => sum + x.points, 0) / marks.length >=
            settings.threshold,
        "คะแนนเผยแพร่เฉลี่ยยังไม่ถึงเกณฑ์ของ " + member.member.displayName,
      );
      f.set("person", id, { ...extra(f, id), certified: true });
      pushNotice(f, id, "score", "รับรองผลเรียนแล้ว", "รอทีมหลักสูตรออกใบรับรอง");
    }
    return { count: ids.length, message: "รับรองผล " + ids.length + " คนแล้ว" };
  }
  const event = (await readEvent(c, p.id("event"))).id;
  check(a.role !== "E" || a.task === event);
  const m = eventMeta(f, event);
  assert(
    m.state === "done" || m.state === "published",
    "กรุณาเลือกกิจกรรมที่ประกาศแล้ว",
  );
  if (key === "team.save" || key === "team.release") {
    const rows = p.rows("rows");
    const groups = new Set(
      (await tx.publishedGroup.findMany({ where: { cohortId: c.cohort } })).map(
        (g) => g.groupId,
      ),
    );
    const reason = p.text("reason", 400);
    const saved: Mark[] = [];
    for (const row of rows) {
      const group = row.id("group"),
        id = keyFor(event, group);
      assert(groups.has(group), "กลุ่มไม่ได้อยู่ในรายชื่อที่เผยแพร่");
      const old = f.get<Mark>("groupScore", id);
      const release = key === "team.release";
      if (release) {
        assert(old?.state === "submitted", "ต้องส่งคะแนนกลุ่มให้พิจารณาก่อน");
        check(old.by !== a.id, "ให้ Director อีกคนหรือ Root ตรวจผลที่คุณส่งเอง");
      }
      if (a.role === "E" && old?.state === "submitted") check(old.by === a.id);
      const points = release ? found(old).points : row.num("points", 0, 100);
      const mark: Mark = {
        id,
        event,
        person: "",
        group,
        points,
        bonus: 0,
        reason,
        state: release ? "released" : "submitted",
        by: release ? found(old).by : a.id,
        version: (old?.version ?? 0) + 1,
        published: release ? points : old?.published,
      };
      f.set("groupScore", id, mark);
      saved.push(mark);
    }
    const all = f.list<Mark>("groupScore").filter((s) => s.event === event);
    const values = (live: boolean) =>
      JSON.stringify(
        all
          .filter((s) => !live || s.published !== undefined)
          .map((s) => ({
            groupId: s.group,
            score: live ? s.published : s.points,
          })),
      );
    const release = key === "team.release";
    const data = {
      results: values(false),
      submittedBy: saved[0]!.by,
      reason,
      ...(release
        ? {
            releasedAt: new Date(),
            releasedResults: values(true),
            publishedAt: new Date(),
            approvedBy: a.id,
          }
        : {}),
    };
    await tx.teamResult.upsert({
      where: { sessionId: event },
      create: { sessionId: event, ...data },
      update: { ...data, version: { increment: 1 } },
    });
    if (release)
      for (const person of await tx.publishedGroupMembership.findMany({
        where: {
          cohortId: c.cohort,
          groupId: { in: saved.map((s) => s.group) },
        },
      }))
        pushNotice(
          f,
          person.enrollmentId,
          "score",
          "ประกาศคะแนนกลุ่มแล้ว",
          "เปิดกลุ่มเพื่อดูอันดับล่าสุด",
          event,
          event,
        );
    return {
      id: event,
      count: saved.length,
      message: release ? "ประกาศคะแนนกลุ่มแล้ว" : "ส่งคะแนนกลุ่มให้ตรวจแล้ว",
    };
  }
  check(["score.save", "score.revise", "score.publish"].includes(key));
  const publish = key === "score.publish";
  const rows = p.rows("rows", 1000);
  for (const row of rows) {
    const person = row.id("person"),
      keyId = keyFor(event, person);
    await getPerson(c, person);
    findInvite(c, event, person);
    const where = {
      enrollmentId_sessionId: { enrollmentId: person, sessionId: event },
    };
    const old = await tx.classMark.findUnique({ where });
    const prev = f.get<PersonalMark>("personalScore", keyId);
    if (!publish && old?.published)
      check(key === "score.revise", "ต้องใช้การแก้ไขผลที่ประกาศแล้ว");
    if (publish) {
      fresh(old && !old.published, "กรุณาบันทึกร่างก่อนประกาศ");
      await tx.classMark.update({
        where,
        data: { published: true, version: { increment: 1 } },
      });
      f.set("personalScore", keyId, {
        base: prev?.base ?? old.points,
        bonus: prev?.bonus ?? 0,
        reason: prev?.reason ?? "",
        by: prev?.by ?? a.id,
        published: old.points,
      });
      pushNotice(
        f,
        person,
        "score",
        "ประกาศผลแล้ว",
        "ตรวจผลหรือยื่นทบทวนได้ในประวัติการเรียน",
        event,
        event,
      );
    } else {
      const base = row.num("points", 0, 100),
        bonus = row.num("bonus", 0, settings.maxBonus, 0);
      const reason = row.text(
        "reason",
        500,
        !(bonus || old?.published || prev?.published !== undefined),
      );
      const points = Math.min(100, base + bonus);
      await tx.classMark.upsert({
        where,
        create: { enrollmentId: person, sessionId: event, points },
        update: { points, published: false, version: { increment: 1 } },
      });
      f.set("personalScore", keyId, {
        base,
        bonus,
        reason,
        by: a.id,
        published: old?.published ? old.points : prev?.published,
      });
      if (old?.published)
        f.set("person", person, { ...extra(f, person), certified: false });
    }
  }
  return {
    id: event,
    count: rows.length,
    message:
      (publish ? "ประกาศผลแล้ว " : "เก็บร่างคะแนนแล้ว ") + rows.length + " คน",
  };
}

export async function learning(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, f, tx } = c;
  if (key.startsWith("group.")) return groupWork(c, key, p);
  if (key.startsWith("attendance.") || key === "member.checkin")
    return attendance(c, key, p);
  if (key.startsWith("survey.") || key === "member.survey")
    return surveys(c, key, p);
  if (
    key.startsWith("score.") ||
    key.startsWith("team.") ||
    key === "grade.certify"
  )
    return grades(c, key, p);
  if (key === "member.appeal") {
    const event = p.id("event"),
      kind = p.one("kind", ["appeal", "attendance"]);
    findInvite(c, event, a.id);
    assert(
      !f
        .list<Review>("review")
        .some(
          (r) =>
            r.kind === kind &&
            r.person === a.id &&
            r.event === event &&
            r.state === "pending",
        ),
      "มีเรื่องรอตรวจอยู่แล้ว",
    );
    const text = p.text("text", 700);
    if (kind === "appeal")
      assert(
        meta(f).features.includes("scores") &&
          (f.get<PersonalMark>("personalScore", keyFor(event, a.id))
            ?.published !== undefined ||
            !!(await tx.classMark.findFirst({
              where: { sessionId: event, enrollmentId: a.id, published: true },
            }))),
        "ยังไม่มีผลที่ประกาศ",
      );
    const id = requestReview(c, kind, a.id, event, text);
    if (kind === "appeal")
      await tx.scoreAppeal.create({
        data: {
          id,
          enrollmentId: a.id,
          sessionId: event,
          cohortId: c.cohort,
          reason: text,
        },
      });
    return { id, message: "ส่งเรื่องเข้าคิวทบทวนแล้ว" };
  }
  if (key === "review.decide") {
    const review = found(f.get<Review>("review", p.id()));
    fresh(review.state === "pending");
    check(review.by !== a.id, "ผู้สร้างคำขอตัดสินเรื่องตนเองไม่ได้");
    const decision = p.text("decision", 700),
      state = p.one("status", ["approved", "rejected"]);
    if (review.kind === "appeal")
      await tx.scoreAppeal.update({
        where: { id: review.id },
        data: {
          response: decision,
          state: state === "approved" ? "accepted" : "rejected",
          resolvedAt: new Date(),
          version: { increment: 1 },
        },
      });
    f.set("review", review.id, { ...review, state, decision });
    if (review.person)
      pushNotice(
        f,
        review.person,
        "review",
        "ผลทบทวนคำขอ",
        decision,
        review.event,
        review.id,
      );
    return { id: review.id, message: "ส่งผลพิจารณาให้สมาชิกแล้ว" };
  }
  if (key === "member.profile") {
    const e = await getPerson(c, a.id);
    const data = extra(f, a.id);
    f.set("person", e.id, {
      ...data,
      hours: p.text("hours", 80),
      preferred: p.text("preferred", 70),
      language: p.one("language", ["th", "en", "zh"]),
      activated: true,
      lastSeen: now(),
    });
    return { id: e.id, message: "บันทึกช่องทางติดต่อแล้ว" };
  }
  check(key === "member.post" && meta(f).features.includes("community"));
  const id = uid(),
    audience = p.id("audience");
  check(
    audience === "cohort" ||
      (meta(f).features.includes("groups") &&
        !!(await tx.publishedGroupMembership.findFirst({
          where: { cohortId: c.cohort, groupId: audience, enrollmentId: a.id },
        }))),
  );
  f.set<Post>("post", id, {
    id,
    audience,
    author: a.name,
    at: now(),
    title: p.text("title", 120),
    text: p.text("text", 2000),
    status: "published",
  });
  return { id, message: "เผยแพร่โพสต์แล้ว" };
}
