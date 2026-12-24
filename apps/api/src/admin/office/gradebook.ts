import { isDeepStrictEqual } from "node:util";
import type {
  GradingRule,
  LessonRule,
  Gradebook,
  TeamBoard,
  LeagueEntry,
  Transcript,
  LessonGrade,
  Decision,
  Evidence,
  Invite,
  Poll,
  Review,
  CommandResponse,
} from "@c2t/types/office";
import {
  type Ctx,
  type Facts,
  assert,
  check,
  fresh,
  found,
  now,
  meta,
  eventMeta,
  extra,
  keyFor,
  pushNotice,
} from "./facts.js";
import type { Input } from "./input.js";
import { readPolls } from "./polls.js";
import type { PersonalMark } from "./snapshot.js";

const attendance = (status: string) =>
  status === "present" || status === "late";
const round = (n: number) => Math.round(n * 100) / 100;
type Decisions = {
  proposal?: Decision;
  release?: Decision;
  history: Decision[];
};
type Lesson = {
  id: string;
  title: string;
  starts: string;
  closed: boolean;
  policy: LessonRule;
  participants: Invite[];
  polls: Poll[];
};
const policyOf = (f: Facts): GradingRule =>
  f.get<GradingRule>("rule", "current") ?? {
    version: 0,
    at: "",
    by: "",
    reason: "เกณฑ์ทดลอง",
    threshold: meta(f).threshold,
    minPresence: 60,
    late: 70,
    maxBonus: meta(f).maxBonus,
    perSession: 1,
    leave: "exclude",
    attendanceWeight: 50,
    hostWeight: 20,
    visitorWeight: 30,
    hostGoal: 2,
    visitorGoal: 50,
  };
const same = (a: unknown, b: unknown) =>
  isDeepStrictEqual(
    JSON.parse(JSON.stringify(a)),
    JSON.parse(JSON.stringify(b)),
  );
const rowsEqual = (
  f: Facts,
  a: TeamBoard,
  b: LeagueEntry[],
  policy: GradingRule,
) =>
  (a.attendanceRevision || 0) ===
    (f.get<number>("league", "attendanceRevision") || 0) &&
  a.rule.version === policy.version &&
  same(a.rows, b);
function calcGroups(
  groups: { groupId: string; name: string }[],
  sessions: Lesson[],
  rule: GradingRule,
) {
  const rows: LeagueEntry[] = groups.map(({ groupId: group, name }) => {
    let attended = 0,
      places = 0,
      hosts = 0,
      guests = 0;
    const events: LeagueEntry["events"] = [];
    for (const session of sessions) {
      if (!session.closed) continue;
      if (session.policy.weight)
        for (const i of session.participants) {
          if (
            i.cohortGroup !== group ||
            !i.attendance ||
            (i.attendance === "excused" && rule.leave === "exclude")
          )
            continue;
          places++;
          if (attendance(i.attendance)) attended++;
        }
      const share =
        session.policy.hosts.find((x) => x.group === group)?.share || 0;
      if (!share) continue;
      const visitors = new Set(
        session.participants
          .filter(
            (x) =>
              attendance(x.attendance) &&
              x.cohortGroup &&
              !session.policy.hosts.some((h) => h.group === x.cohortGroup),
          )
          .map((x) => x.person),
      ).size;
      events.push({ event: session.id, title: session.title, share, visitors });
      hosts += share / 100;
      guests += (share * visitors) / 100;
    }
    const attendancePoints = places
      ? round((rule.attendanceWeight * attended) / places)
      : 0;
    const hostPoints = round(
      rule.hostWeight * Math.min(1, hosts / rule.hostGoal),
    );
    const guestPoints = round(
      rule.visitorWeight * Math.min(1, guests / rule.visitorGoal),
    );
    return {
      group,
      name,
      events,
      attended,
      places,
      hosts: round(hosts),
      guests: round(guests),
      attendancePoints,
      hostPoints,
      guestPoints,
      points:
        places || events.length
          ? Math.min(100, round(attendancePoints + hostPoints + guestPoints))
          : undefined,
    };
  });
  rows.sort(
    (a, b) =>
      (b.points ?? -1) - (a.points ?? -1) || a.name.localeCompare(b.name),
  );
  rows.forEach((r, i) => {
    if (r.points !== undefined)
      r.rank =
        i > 0 && r.points === rows[i - 1]?.points ? rows[i - 1]!.rank : i + 1;
  });
  return rows;
}
function suggestion(inv: Invite, session: Lesson, rule: GradingRule): Evidence {
  const credited = session.polls
    .filter(
      (s) =>
        s.credit &&
        !s.confidential &&
        s.answers.some((ans) => ans.person === inv.person),
    )
    .map((s) => ({ round: s.id, title: s.title, value: s.credit! }))
    .sort((a, b) => a.round.localeCompare(b.round));
  const extra = Math.min(
    rule.perSession,
    credited.reduce((n, r) => n + r.value, 0),
  );
  return {
    event: session.id,
    weight: session.policy.weight,
    status: inv.attendance,
    checked: inv.checkedAt || "",
    recommended:
      inv.attendance === "present"
        ? 100
        : inv.attendance === "late"
          ? rule.late
          : 0,
    credited,
    extra,
    version: rule.version,
  };
}
export async function gradebook(c: Ctx, polls?: Poll[]): Promise<Gradebook> {
  const { tx, f, cohort, a } = c;
  const member = a.role === "M";
  check(["M", "D", "X", "P"].includes(a.role));
  const policy = policyOf(f);
  const rounds = polls ?? (await readPolls(c));
  const schedule = await tx.programmeSession.findMany({
    where: { cohortId: cohort },
    orderBy: [{ startsAt: "asc" }, { id: "asc" }],
  });
  const ids = schedule.map((e) => e.id);
  const attend = await tx.classAttendance.findMany({
    where: { sessionId: { in: ids } },
  });
  const signed = new Map(
    attend.map((i) => [keyFor(i.sessionId, i.enrollmentId), i.status]),
  );
  const marks = await tx.classMark.findMany({
    where: {
      sessionId: { in: ids },
      ...(member ? { enrollmentId: a.id } : {}),
    },
  });
  const entries = new Map(
    marks.map((x) => [keyFor(x.sessionId, x.enrollmentId), x]),
  );
  const people = await tx.enrollment.findMany({
    where: {
      cohortId: cohort,
      status: "approved",
      ...(member ? { id: a.id } : {}),
    },
    select: { id: true },
  });
  const invitations = f.list<Invite>("invite");
  const sessions: Lesson[] = schedule.flatMap((e) => {
    const m = eventMeta(f, e.id);
    if (!["published", "done"].includes(m.state)) return [];
    const settings = f.get<LessonRule>("lessonRule", e.id) ?? {
      event: e.id,
      weight: m.required ? 1 : 0,
      hosts: m.hostGroup ? [{ group: m.hostGroup, share: 100 }] : [],
    };
    const participants = invitations
      .filter((i) => i.event === e.id && !i.shadow)
      .map((i) => ({ ...i, attendance: signed.get(i.id) ?? i.attendance }));
    return [
      {
        id: e.id,
        title: e.title,
        starts: e.startsAt.toISOString(),
        closed: m.checkin === "closed" && !f.get("paper", e.id),
        policy: settings,
        participants,
        polls: rounds.filter(
          (s) =>
            s.event === e.id &&
            s.publishedAt &&
            s.status !== "draft" &&
            s.status !== "scheduled",
        ),
      },
    ];
  });
  const pending = f.list<Review>("review").filter((r) => r.state === "pending");
  const transcripts = people.map(({ id: person }): Transcript => {
    const lessons: LessonGrade[] = [];
    const problems = new Set<string>();
    let earned = 0,
      full = 0,
      survey = 0,
      conduct = 0,
      attended = 0,
      counted = 0;
    for (const lesson of sessions) {
      const inv = lesson.participants.find((i) => i.person === person);
      if (!inv) continue;
      const key = keyFor(lesson.id, person);
      const saved = entries.get(key);
      const custom = f.get<PersonalMark>("personalScore", key);
      const legacy = (base: number): Decision => ({
        base,
        conduct: 0,
        at: "",
        by: "",
        reason: "ผลเดิมที่บันทึกไว้",
      });
      const original = saved
        ? {
            ...legacy(custom?.base ?? saved.points),
            conduct: custom?.bonus || 0,
            reason: custom?.reason || "ผลเดิมที่บันทึกไว้",
            by: custom?.by || "",
          }
        : undefined;
      const decisions = f.get<Decisions>("decision", key);
      const proposal =
        decisions?.proposal ??
        (!decisions && saved && !saved.published ? original : undefined);
      const release =
        decisions?.release ??
        (saved?.published
          ? original
          : custom?.published !== undefined
            ? legacy(custom.published)
            : undefined);
      const excluded =
        inv.attendance === "excused" && policy.leave === "exclude";
      const evidence =
        lesson.closed && inv.attendance && !excluded
          ? suggestion(inv, lesson, policy)
          : undefined;
      let issue = "";
      if (!lesson.closed) issue = "รอปิดเช็กชื่อ";
      else if (!inv.attendance) issue = "ยังไม่บันทึกการเข้าเรียน";
      else if (excluded) issue = "ลา · ไม่นับ";
      else if (
        pending.some((r) => r.person === person && r.event === lesson.id)
      )
        issue = "รอทบทวน";
      else if (
        proposal &&
        (!proposal.evidence || !same(evidence, proposal.evidence))
      )
        issue = "ตรวจร่างใหม่";
      else if (release && !release.evidence && !proposal && policy.version > 0)
        issue = "ตรวจคะแนนเดิม";
      else if (
        release?.evidence &&
        !proposal &&
        !same(evidence, release.evidence)
      )
        issue = "หลักฐานเปลี่ยน";
      else if (
        lesson.polls.some(
          (s) =>
            s.credit &&
            !s.confidential &&
            s.status !== "closed" &&
            s.eligible?.includes(person),
        )
      )
        issue = "รอปิดแบบสำรวจ";
      const required = !!lesson.policy.weight;
      if (required && !excluded) {
        if (issue || !release || proposal)
          problems.add(issue || (proposal ? "รอประกาศผล" : "ผลยังไม่ครบ"));
        if (lesson.closed && inv.attendance) {
          counted++;
          if (attendance(inv.attendance)) attended++;
        }
        if (release) {
          const weight = release.evidence?.weight ?? lesson.policy.weight;
          earned += release.base * weight;
          full += weight;
          survey += release.evidence?.extra ?? 0;
          conduct += release.conduct;
        }
      }
      if (member && !release) continue;
      const safe =
        release && member
          ? {
              ...release,
              by: "",
              reason: "",
              assessor: undefined,
              releasedBy: undefined,
            }
          : release;
      lessons.push(
        member
          ? { event: lesson.id, release: safe }
          : {
              event: lesson.id,
              issue,
              evidence,
              proposal,
              release,
              history: decisions?.history || [],
            },
      );
    }
    const base = full ? round(earned / full) : undefined;
    const bonus = Math.min(policy.maxBonus, survey + conduct);
    const total =
      base === undefined ? undefined : Math.min(100, round(base + bonus));
    if (pending.some((r) => r.person === person)) problems.add("มีเรื่องรอพิจารณา");
    if (!counted || !full) problems.add("ยังไม่มีคาบที่นับผล");
    if (counted && attended * 100 < policy.minPresence * counted)
      problems.add("เข้าเรียนไม่ถึงเกณฑ์");
    if (total !== undefined && total < policy.threshold)
      problems.add("คะแนนยังไม่ถึงเกณฑ์");
    return {
      person,
      lessons,
      base,
      survey,
      conduct,
      bonus,
      total,
      attended,
      sessions: counted,
      hold: [...problems],
      certified:
        !!extra(f, person).certified &&
        !problems.size &&
        (f.get<{ rule: number }>("certified", person)?.rule ?? 0) ===
          policy.version,
    };
  });
  const board = f.get<TeamBoard>("league", "released");
  if (member) {
    const showGroup =
      meta(f).features.includes("groups") &&
      !!(await tx.publishedGroupMembership.findFirst({
        where: { cohortId: cohort, enrollmentId: a.id },
      }));
    return {
      policy: { ...policy, by: "", reason: "" },
      programme: [],
      policies: [],
      transcripts,
      board:
        showGroup && board
          ? {
              ...board,
              by: "",
              approvedBy: "",
              rule: { ...board.rule, by: "", reason: "" },
              reason: "",
            }
          : undefined,
    };
  }
  const groups = await tx.publishedGroup.findMany({
    where: { cohortId: cohort },
    select: { name: true, groupId: true },
  });
  const preview = calcGroups(groups, sessions, policy);
  const proposed = f.get<TeamBoard>("league", "proposed");
  return {
    policy,
    policies: f
      .list<GradingRule>("ruleHistory")
      .sort((a, b) => b.version - a.version),
    programme: sessions.map((e) => e.policy),
    transcripts,
    preview,
    proposed,
    board,
    stale: proposed && !rowsEqual(f, proposed, preview, policy),
    boardChanged: board && !rowsEqual(f, board, preview, policy),
  };
}

function setPolicy(c: Ctx, p: Input) {
  const { f, a } = c;
  const old = policyOf(f);
  const rule: GradingRule = {
    version: old.version + 1,
    at: now(),
    by: a.id,
    reason: p.text("reason", 500),
    threshold: p.num("threshold", 0, 100),
    minPresence: p.num("minPresence", 0, 100),
    late: p.num("late", 0, 100),
    maxBonus: p.num("maxBonus", 0, 100),
    perSession: p.num("perSession", 0, 10),
    leave: p.one("leave", ["exclude", "count"]),
    attendanceWeight: p.num("attendanceWeight", 0, 100),
    hostWeight: p.num("hostWeight", 0, 100),
    visitorWeight: p.num("visitorWeight", 0, 100),
    hostGoal: p.num("hostGoal", 1, 1000),
    visitorGoal: p.num("visitorGoal", 1, 100000),
  };
  assert(
    rule.attendanceWeight + rule.hostWeight + rule.visitorWeight === 100,
    "น้ำหนักคะแนนทีมต้องรวมเป็น 100",
  );
  assert(
    rule.perSession <= rule.maxBonus,
    "คะแนนแบบสำรวจต่อคาบต้องไม่เกินเพดานของรุ่น",
  );
  f.set("rule", "current", rule);
  f.set("ruleHistory", String(rule.version), rule);
  f.set("cohort", "main", {
    ...meta(f),
    threshold: rule.threshold,
    maxBonus: rule.maxBonus,
  });
  return { message: "บันทึกเกณฑ์รุ่นที่ " + rule.version + " แล้ว ตรวจผลก่อนประกาศใหม่" };
}
export async function applyGrades(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { a, f, tx, cohort } = c;
  check(
    ["D", "X"].includes(a.role) || (a.role === "P" && key === "score.save"),
  );
  if (key === "score.policy") return setPolicy(c, p);
  const sheet = await gradebook(c);
  if (key === "score.lesson") {
    const event = p.id("event");
    found(sheet.programme.find((r) => r.event === event));
    const hosts =
      Array.isArray(p.raw.hosts) && p.raw.hosts.length === 0
        ? []
        : p.rows("hosts", 50).map((row) => ({
            group: row.id("group"),
            share: row.num("share", 1, 100),
          }));
    assert(
      hosts.every((h) => sheet.preview?.some((g) => g.group === h.group)),
      "เลือกกลุ่มที่เผยแพร่ในรุ่นนี้",
    );
    assert(
      !hosts.length ||
        (hosts.reduce((n, h) => n + h.share, 0) === 100 &&
          new Set(hosts.map((t) => t.group)).size === hosts.length),
      "สัดส่วนเจ้าภาพต้องรวมกัน 100% และไม่ซ้ำกลุ่ม",
    );
    const rule: LessonRule = {
      event,
      weight: p.num("weight", 0, 100),
      hosts,
      at: now(),
      by: a.id,
      reason: p.text("reason", 500),
    };
    f.set("lessonRule", event, rule);
    f.set("lessonHistory", event + "." + f.version, rule);
    const m = eventMeta(f, event);
    f.set("event", event, {
      ...m,
      hostGroup: hosts[0]?.group,
      required: rule.weight > 0,
      version: m.version + 1,
    });
    return { id: event, message: "ปรับน้ำหนักและเจ้าภาพแล้ว ตรวจผลที่เปลี่ยนก่อนประกาศ" };
  }
  if (["grade.certify", "team.propose", "team.confirm"].includes(key))
    assert(!f.list("paper").length, "ตรวจยอดทะเบียนสำรองให้ครบก่อนรับรองผล");
  if (key === "team.propose" || key === "team.confirm") {
    const reason = p.text("reason", 500);
    check(meta(f).features.includes("groups"), "ยังไม่เปิดกลุ่มผู้เรียน");
    const rows = found(sheet.preview);
    assert(
      rows.some((g) => g.points !== undefined),
      "ยังไม่มีข้อมูลกลุ่มที่ปิดรอบแล้ว",
    );
    if (key === "team.propose") {
      const board: TeamBoard = {
        attendanceRevision: f.get<number>("league", "attendanceRevision") || 0,
        rows,
        at: now(),
        by: a.id,
        rule: sheet.policy,
        reason,
      };
      f.set("league", "proposed", board);
      return { message: "ส่งให้ผู้มีสิทธิ์อีกคนตรวจอันดับแล้ว" };
    }
    const saved = found(sheet.proposed);
    check(saved.by !== a.id, "ผู้ส่งและผู้ประกาศต้องเป็นคนละคน");
    fresh(!sheet.stale, "ข้อมูลการเข้าเรียนหรือเกณฑ์เปลี่ยน กรุณาส่งตรวจใหม่");
    const board = {
      ...saved,
      released: now(),
      approvedBy: a.id,
      reason: saved.reason + " · " + reason,
    };
    f.set("league", "released", board);
    f.set("leagueHistory", String(f.version), board);
    f.remove("league", "proposed");
    for (const g of await tx.publishedGroupMembership.findMany({
      where: { cohortId: cohort },
    })) {
      pushNotice(
        f,
        g.enrollmentId,
        "score",
        "ประกาศอันดับกลุ่ม",
        "ดูรายละเอียดคะแนนกลุ่มจากหน้าเรียน",
      );
    }
    return { message: "ประกาศอันดับกลุ่มแล้ว" };
  }
  if (key === "grade.certify") {
    const ids = p.ids();
    for (const id of ids) {
      const transcript = found(sheet.transcripts.find((r) => r.person === id));
      assert(
        !transcript.hold.length,
        "ยังรับรองไม่ได้ · " + transcript.hold.join(" · "),
      );
      assert(!transcript.certified, "มีผู้ที่รับรองแล้ว กรุณาตรวจรายชื่อ");
      f.set("person", id, { ...extra(f, id), certified: true });
      f.set("certified", id, {
        at: now(),
        by: a.id,
        rule: sheet.policy.version,
        total: transcript.total,
      });
      pushNotice(f, id, "score", "รับรองผลเรียนแล้ว", "รอทีมหลักสูตรออกใบรับรอง");
    }
    return { count: ids.length, message: "รับรองผลแล้ว " + ids.length + " คน" };
  }
  check(
    ["score.save", "score.revise", "score.prepare", "score.publish"].includes(
      key,
    ),
  );
  const event = p.id("event");
  const lesson = found(sheet.programme.find((r) => r.event === event));
  assert(lesson.weight > 0, "คาบนี้ไม่นับคะแนน เลือกน้ำหนักก่อนให้คะแนน");
  assert(eventMeta(f, event).checkin === "closed", "ปิดรอบเช็กชื่อก่อนให้คะแนน");
  assert(!f.get("paper", event), "ตรวจยอดทะเบียนสำรองก่อนให้คะแนน");
  const publish = key === "score.publish",
    prepare = key === "score.prepare";
  const rows = p.rows("rows", 1000);
  assert(
    new Set(rows.map((r) => r.id("person"))).size === rows.length,
    "พบรายชื่อซ้ำ",
  );
  let count = 0;
  for (const input of rows) {
    const person = input.id("person");
    const record = found(
      sheet.transcripts
        .find((t) => t.person === person)
        ?.lessons.find((x) => x.event === event),
    );
    const k = keyFor(event, person);
    const evidence = record.evidence;
    if (
      prepare &&
      (!evidence ||
        (record.proposal && !record.issue) ||
        (record.release && !record.issue) ||
        record.issue === "รอทบทวน" ||
        record.issue === "รอปิดแบบสำรวจ")
    )
      continue;
    assert(evidence, record.issue || "ยังไม่มีหลักฐานการเช็กชื่อ");
    if (publish) assert(!record.issue, "กรุณาตรวจผลก่อนประกาศ · " + record.issue);
    const where = {
      enrollmentId_sessionId: { enrollmentId: person, sessionId: event },
    };
    const history = record.history ?? [];
    const old = record.release;
    if (publish) {
      const proposal = record.proposal;
      fresh(
        proposal && same(proposal.evidence, evidence),
        "หลักฐานเปลี่ยนแล้ว เตรียมร่างใหม่",
      );
      const release = { ...proposal, releasedAt: now(), releasedBy: a.id };
      const points = Math.min(
        100,
        proposal.base + proposal.conduct + evidence.extra,
      );
      await tx.classMark.update({
        where,
        data: { points, published: true, version: { increment: 1 } },
      });
      f.set<Decisions>("decision", k, {
        release,
        history: [...history, release],
      });
      f.set<PersonalMark>("personalScore", k, {
        base: proposal.base,
        bonus: proposal.conduct,
        by: proposal.by,
        reason: proposal.reason,
        published: points,
      });
      pushNotice(
        f,
        person,
        "score",
        old ? "แก้ไขผลการเรียนแล้ว" : "ประกาศผลแล้ว",
        "ดูหลักฐานและยื่นทบทวนในประวัติการเรียน",
        event,
        event,
      );
    } else {
      if (!prepare && old) check(key === "score.revise", "ใช้การแก้ผลที่ประกาศแล้ว");
      const base = prepare ? evidence.recommended : input.num("points", 0, 100);
      const conduct = prepare
        ? Math.min(
            sheet.policy.maxBonus,
            record.proposal?.conduct ?? old?.conduct ?? 0,
          )
        : input.num("bonus", 0, sheet.policy.maxBonus, 0);
      const reason = prepare
        ? p.text("reason", 500, !(old || conduct)) || "ตามหลักฐานการเข้าร่วม"
        : input.text(
            "reason",
            500,
            !(old || conduct || base !== evidence.recommended),
          );
      const assessor = input.text("assessor", 120, true);
      if (a.role === "P") assert(assessor, "ระบุผู้บริหารที่ให้คะแนน");
      const proposal: Decision = {
        assessor: assessor || a.name,
        evidence,
        base,
        conduct,
        at: now(),
        by: a.id,
        reason,
      };
      const points = Math.min(100, base + conduct + evidence.extra);
      const original = await tx.classMark.findUnique({ where });
      await tx.classMark.upsert({
        where,
        create: { sessionId: event, enrollmentId: person, points },
        update: { points, published: false, version: { increment: 1 } },
      });
      if (!history.length && old) history.push(old);
      f.set<Decisions>("decision", k, { proposal, release: old, history });
      const prior = f.get<PersonalMark>("personalScore", k);
      f.set<PersonalMark>("personalScore", k, {
        base,
        bonus: conduct,
        by: a.id,
        reason,
        published: original?.published ? original.points : prior?.published,
      });
      if (old)
        f.set("person", person, { ...extra(f, person), certified: false });
    }
    count++;
  }
  assert(count, "ไม่มีรายการพร้อมเตรียมร่าง กรุณาตรวจหลักฐานและสถานะรอบ");
  return {
    id: event,
    count,
    message:
      (publish ? "ประกาศผลแล้ว " : "บันทึกร่างจากหลักฐาน ") +
      count +
      " คน" +
      (count < rows.length ? " · ข้าม " + (rows.length - count) + " คน" : ""),
  };
}
