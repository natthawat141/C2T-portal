import type {
  Answer,
  Poll,
  Question,
  Invite,
  Need,
  CommandResponse,
} from "@c2t/types/office";
import {
  type Ctx,
  type Facts,
  assert,
  check,
  found,
  fresh,
  meta,
  extra,
  now,
  uid,
  eventMeta,
  pushNotice,
} from "./facts.js";
import { Input } from "./input.js";
import type { Tx } from "../policy.js";

type Response = Answer & { round: string };
type Round = Poll & {
  eligible: string[];
  questions: Question[];
  version: number;
};
const receipt = (round: string, person: string) => round + "." + person;
const activeState = (f: Facts, event: string, state: string, end: string) => {
  if (state === "draft") return state;
  if (
    eventMeta(f, event).state === "cancelled" ||
    Date.parse(end) <= Date.now()
  )
    return "closed";
  return state;
};

export async function readPolls(
  c: Pick<Ctx, "f" | "cohort" | "tx">,
): Promise<Poll[]> {
  const { f, cohort, tx } = c;
  const legacy = await tx.reflectionRound.findMany({
    where: { session: { cohortId: cohort } },
    include: { replies: { where: { status: "submitted" } } },
  });
  const old = legacy.map((r): Poll => {
    const info = f.get<{ title: string; question: string; visible: boolean }>(
      "survey",
      r.sessionId,
    );
    const eligible: string[] = JSON.parse(r.eligibleIds || "[]");
    const recipients = new Set(eligible);
    const deadline = r.closesAt.toISOString();
    const answers = r.replies.flatMap((y) => {
      if (!recipients.has(y.enrollmentId)) return [];
      const a = y.answers as { text?: string; callback?: boolean };
      return [
        {
          person: y.enrollmentId,
          text: a.text || "",
          callback: !!a.callback,
          values: { legacy: [a.text || ""] },
          at: y.updatedAt.toISOString(),
        },
      ];
    });
    return {
      id: r.sessionId,
      event: r.sessionId,
      title: info?.title || "แบบสำรวจ",
      question: info?.question || "",
      deadline,
      status: activeState(
        f,
        r.sessionId,
        info?.visible === false ? "draft" : r.state,
        deadline,
      ),
      recipients: eligible.length,
      completed: answers.length,
      callback: answers.filter((y) => y.callback).length,
      answers,
      eligible,
      credit: 0,
      legacy: true,
      version: r.version,
      questions: [
        {
          id: "legacy",
          type: "text",
          title: info?.question || "ความคิดเห็น",
          required: true,
          options: [],
        },
      ],
    };
  });
  const byRound = new Map<string, Response[]>();
  for (const answer of f.list<Response>("pollAnswer")) {
    const list = byRound.get(answer.round) ?? [];
    list.push(answer);
    byRound.set(answer.round, list);
  }
  const items = f.list<Round>("poll");
  const planned = await audiences(
    tx,
    f,
    items.filter((r) => !r.publishedAt),
  );
  return [
    ...items.map((r) => {
      const answers = (byRound.get(r.id) ?? []).map(
        ({ person, text, at, callback, values }) => ({
          person,
          text,
          at,
          callback,
          values,
        }),
      );
      return {
        ...r,
        plannedCount: planned.get(r.id)?.length,
        status: activeState(f, r.event, r.status, r.deadline),
        answers,
        completed: answers.length,
        callback: answers.filter((x) => x.callback).length,
      };
    }),
    ...old,
  ].sort((a, b) => b.deadline.localeCompare(a.deadline));
}

export function visiblePolls(
  c: Ctx,
  rounds: Poll[],
  allowed: Set<string>,
): Poll[] {
  const { a, f } = c;
  const member = a.role === "M",
    full = ["P", "X"].includes(a.role);
  if (member && !meta(f).features.includes("surveys")) return [];
  if (!["M", "D", "L", "R", "P", "X"].includes(a.role)) return [];
  return rounds.flatMap((r) => {
    const ids = r.eligible || [];
    const scoped = ids.filter((id) => allowed.has(id));
    if (
      !full &&
      (["draft", "scheduled"].includes(r.status) ||
        ((member || a.role === "R") && !scoped.length))
    )
      return [];
    const hide = !!r.confidential,
      submitted =
        member &&
        (hide
          ? !!f.get("completedPoll", receipt(r.id, a.id))
          : r.answers.some((ans) => ans.person === a.id));
    const answers = hide
      ? full && r.status === "closed" && r.completed >= 5
        ? r.answers
        : []
      : r.answers
          .filter((y) => allowed.has(y.person))
          .map((y) =>
            member || full
              ? y
              : { person: y.person, at: y.at, text: "", callback: false },
          );
    if (hide && ["L", "R"].includes(a.role)) return [];
    return [
      {
        ...r,
        eligible: hide ? [] : scoped,
        answers,
        submitted,
        recipients: member ? 1 : a.role === "R" ? scoped.length : r.recipients,
        callback: full ? r.callback : 0,
        completed: member
          ? Number(submitted)
          : a.role === "R"
            ? answers.length
            : r.completed,
        improvement: full ? r.improvement : undefined,
        owner: member ? undefined : r.owner,
        edits: full ? r.edits : undefined,
        plannedCount: full ? r.plannedCount : undefined,
        group: member ? undefined : r.group,
      },
    ];
  });
}

function questions(p: Input) {
  const qs: Question[] = [];
  for (const q of p.rows("questions", 40)) {
    const type = q.one("type", [
      "short",
      "text",
      "single",
      "multiple",
      "rating",
      "date",
      "datetime",
    ]);
    const choices = ["multiple", "single"].includes(type)
      ? q
          .text("choices", 3000)
          .split("\n")
          .map((x) => x.trim())
          .filter(Boolean)
      : [];
    assert(
      !["multiple", "single"].includes(type) ||
        (choices.length >= 2 &&
          choices.length <= 20 &&
          new Set(choices).size === choices.length &&
          choices.every((x) => x.length <= 140)),
      "ต้องมี 2–20 ตัวเลือกที่ไม่ซ้ำกัน ตัวเลือกละไม่เกิน 140 ตัวอักษร",
    );
    const id = q.id(),
      depends = q.id("depends", true);
    assert(
      /^[a-zA-Z0-9-]{1,80}$/.test(id) &&
        !Object.hasOwn(Object.prototype, id) &&
        !qs.some((x) => x.id === id),
      "รหัสคำถามซ้ำหรือใช้ไม่ได้",
    );
    const condition = depends
      ? { id: depends, value: q.text("equals", 140) }
      : undefined;
    if (condition) {
      const parent = qs.find((x) => x.id === condition.id);
      assert(
        parent && parent.options.includes(condition.value),
        "คำถามเงื่อนไขต้องอ้างตัวเลือกในข้อก่อนหน้า",
      );
    }
    const translated = (key: string) => {
      const items = q
        .text(key, 3000, true)
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean);
      assert(
        !items.length ||
          (items.length === choices.length &&
            items.every((t) => t.length <= 140) &&
            new Set(items).size === items.length),
        "กรอกคำแปลตัวเลือกให้ครบตามลำดับ และไม่ซ้ำกัน",
      );
      return items;
    };
    qs.push({
      optionLabels: {
        en: translated("choicesEn"),
        zh: translated("choicesZh"),
      },
      id,
      type,
      title: q.text("title", 500),
      required: q.bool("required"),
      options: choices,
      condition,
      translations: {
        zh: q.text("zh", 500, true),
        en: q.text("en", 500, true),
      },
    });
  }
  return qs;
}
function validateAnswers(r: Round, p: Input) {
  const incoming = new Input(p.raw.values);
  assert(
    Object.keys(incoming.raw).every((key) =>
      r.questions.some((q) => q.id === key),
    ),
    "พบคำตอบนอกแบบสำรวจ",
  );
  const values: Record<string, string[]> = {};
  for (const q of r.questions) {
    if (q.condition && !values[q.condition.id]?.includes(q.condition.value))
      continue;
    const raw = incoming.raw[q.id] ?? [];
    assert(
      Array.isArray(raw) && raw.every((x) => typeof x === "string"),
      "รูปแบบคำตอบไม่ถูกต้อง",
    );
    const v: string[] = raw.map((x) => x.trim()).filter(Boolean);
    assert(
      v.length <= (q.type === "multiple" ? 20 : 1) &&
        v.length === new Set(v).size &&
        (!q.required || v.length),
      "กรุณาตรวจคำตอบ " + q.title,
    );
    assert(
      v.every((x) => x.length <= (q.type === "short" ? 250 : 2500)),
      "คำตอบยาวเกินกำหนด",
    );
    if (q.options.length)
      assert(
        v.every((x) => q.options.includes(x)),
        "ตัวเลือกไม่ตรงกับแบบสำรวจนี้",
      );
    if (q.type === "rating")
      assert(
        v.every((x) => /^[1-5]$/.test(x)),
        "กรุณาให้คะแนน 1–5",
      );
    if (q.type === "datetime")
      assert(
        v.every(
          (x) =>
            /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(x) &&
            Number.isFinite(Date.parse(x + "Z")) &&
            new Date(x + "Z").toISOString().startsWith(x),
        ),
        "ตรวจวันและเวลาอีกครั้ง",
      );
    if (q.type === "date")
      assert(
        v.every(
          (x) =>
            /^\d{4}-\d{2}-\d{2}$/.test(x) &&
            Number.isFinite(Date.parse(x)) &&
            new Date(x).toISOString().startsWith(x),
        ),
        "วันที่ไม่ถูกต้อง",
      );
    values[q.id] = v;
  }
  return values;
}

async function audiences(tx: Tx, f: Facts, rounds: Round[]) {
  const result = new Map<string, string[]>();
  if (!rounds.length) return result;
  const people = await tx.enrollment.findMany({
    where: { cohortId: f.scope, status: "approved" },
    select: { id: true },
  });
  const valid = new Set(people.map((e) => e.id));
  const groups = [
    ...new Set(
      rounds.flatMap((r) =>
        r.audience === "group" && r.group ? [r.group] : [],
      ),
    ),
  ];
  const present = [
    ...new Set(
      rounds.filter((r) => r.audience === "present").map((r) => r.event),
    ),
  ];
  const memberships = groups.length
    ? await tx.publishedGroupMembership.findMany({
        where: { cohortId: f.scope, groupId: { in: groups } },
        select: { groupId: true, enrollmentId: true },
      })
    : [];
  const attendance = present.length
    ? await tx.classAttendance.findMany({
        where: { sessionId: { in: present }, session: { cohortId: f.scope } },
        select: { sessionId: true, enrollmentId: true, status: true },
      })
    : [];
  const checked = new Map(
    attendance.map((a) => [a.sessionId + ":" + a.enrollmentId, a.status]),
  );
  const all = [...valid];
  const byGroup = new Map<string, string[]>();
  const invited = new Map<string, string[]>();
  const attended = new Map<string, string[]>();
  function add(index: Map<string, string[]>, key: string, person: string) {
    const list = index.get(key) ?? [];
    list.push(person);
    index.set(key, list);
  }
  for (const m of memberships)
    if (valid.has(m.enrollmentId)) add(byGroup, m.groupId, m.enrollmentId);
  for (const i of f.list<Invite>("invite")) {
    if (!valid.has(i.person)) continue;
    add(invited, i.event, i.person);
    const status = checked.get(i.event + ":" + i.person) ?? i.attendance;
    if (status === "late" || status === "present")
      add(attended, i.event, i.person);
  }
  for (const round of rounds) {
    if (round.audience === "all") result.set(round.id, all);
    else if (round.audience === "group")
      result.set(round.id, byGroup.get(round.group ?? "") ?? []);
    else {
      const index = round.audience === "present" ? attended : invited;
      result.set(round.id, index.get(round.event) ?? []);
    }
  }
  return result;
}

/** Compare closed-round counts without collecting answer text or estimating
 * the audience of unpublished drafts. */
export function historicalResponses(
  f: Facts,
  sessions: {
    id: string;
    round: {
      eligibleIds: string | null;
      state: string;
      closesAt: Date;
      replies: { enrollmentId: string }[];
    } | null;
  }[],
) {
  let completed = 0,
    sent = 0;
  const responses = new Map<string, number>();
  for (const answer of f.list<Pick<Response, "round">>("pollAnswer"))
    responses.set(answer.round, (responses.get(answer.round) ?? 0) + 1);
  for (const poll of f.list<Round>("poll")) {
    if (
      eventMeta(f, poll.event).state === "cancelled" ||
      activeState(f, poll.event, poll.status, poll.deadline) !== "closed"
    )
      continue;
    sent += poll.recipients;
    completed += responses.get(poll.id) ?? 0;
  }
  for (const { id, round } of sessions) {
    if (
      !round ||
      eventMeta(f, id).state === "cancelled" ||
      f.get<{ visible: boolean }>("survey", id)?.visible === false ||
      activeState(f, id, round.state, round.closesAt.toISOString()) !== "closed"
    )
      continue;
    const ids: string[] = JSON.parse(round.eligibleIds || "[]");
    const eligible = new Set(ids);
    sent += ids.length;
    completed += round.replies.filter((r) =>
      eligible.has(r.enrollmentId),
    ).length;
  }
  return { completed, sent };
}

async function openRound(tx: Tx, f: Facts, r: Round) {
  const e = eventMeta(f, r.event);
  assert(
    meta(f).features.includes("surveys") &&
      ["done", "published"].includes(e.state),
    "ตรวจการเปิดแบบสำรวจและสถานะกิจกรรมก่อนเผยแพร่",
  );
  assert(
    r.audience !== "present" || e.checkin === "closed",
    "ปิดรอบเช็กชื่อก่อนเปิดแบบสำหรับผู้มาจริง",
  );
  assert(
    r.audience !== "group" || meta(f).features.includes("groups"),
    "ยังไม่เปิดกลุ่มของรุ่นนี้",
  );
  assert(Date.parse(r.deadline) > Date.now(), "เลยกำหนดส่งแล้ว");
  const eligible = r.publishedAt
    ? r.eligible
    : found((await audiences(tx, f, [r])).get(r.id));
  assert(eligible.length > 0, "ยังไม่มีผู้รับที่เข้าเกณฑ์");
  if (!r.publishedAt)
    for (const person of eligible)
      pushNotice(
        f,
        person,
        "survey",
        r.title,
        r.purpose || r.question,
        r.event,
        r.id,
      );
  f.set("poll", r.id, {
    ...r,
    eligible,
    recipients: eligible.length,
    publishedAt: r.publishedAt || now(),
    edits: [
      ...(r.edits || []),
      {
        at: now(),
        actor: "",
        change:
          (r.publishedAt ? "รับคำตอบต่อ" : "เปิดรับและตรึงรายชื่อ") +
          " · " +
          eligible.length +
          " คน",
      },
    ],
    status: "open",
    version: r.version + 1,
  });
}
export async function launchPolls(tx: Tx, f: Facts) {
  let edited = false;
  for (const r of f.list<Round>("poll")) {
    if (
      r.status !== "scheduled" ||
      !r.starts ||
      Date.parse(r.starts) > Date.now()
    )
      continue;
    try {
      await openRound(tx, f, r);
    } catch (error) {
      if (!(
        error instanceof Error &&
        "status" in error &&
        error.status === 400
      ))
        throw error;
      f.set("poll", r.id, {
        ...r,
        status: "draft",
        version: r.version + 1,
        issue: error.message,
      });
    }
    edited = true;
  }
  return edited;
}

export async function polls(
  c: Ctx,
  key: string,
  p: Input,
): Promise<CommandResponse> {
  const { tx, f, a, cohort } = c;
  if (key === "poll.save") {
    const existing = p.id("id", true);
    const prev = existing ? found(f.get<Round>("poll", existing)) : undefined;
    fresh(
      !prev ||
        (prev.status === "draft" && prev.version === p.num("revision", 1, 1e9)),
      "แบบเปลี่ยนแล้ว โปรดเปิดร่างล่าสุด",
    );
    const id = existing || uid(),
      event = p.id("event"),
      qs = questions(p);
    found(
      await tx.programmeSession.findFirst({
        where: { id: event, cohortId: cohort },
      }),
    );
    assert(eventMeta(f, event).state !== "cancelled", "กิจกรรมนี้ยกเลิกแล้ว");
    const deadline = p.date("deadline", false, true),
      starts = p.date("starts", true, true);
    assert(!starts || starts < deadline, "ตรวจวันเปิดและปิด");
    const target = p.one("audience", ["all", "present", "group", "invited"]);
    const confidential = p.bool("confidential");
    const item: Round = {
      id,
      event,
      questions: qs,
      question: qs[0]!.title,
      version: (prev?.version || 0) + 1,
      owner: a.grant,
      edits: [
        ...(prev?.edits || []),
        {
          at: now(),
          actor: a.name,
          change:
            (prev ? "ปรับร่าง" : "สร้างร่าง") +
            " · " +
            {
              all: "ทั้งรุ่น",
              invited: "ตามคำเชิญ",
              present: "ผู้มาจริง",
              group: "เฉพาะกลุ่ม",
            }[target] +
            (target === "group" ? " " + p.id("group") : ""),
        },
      ],
      title: p.text("title", 160),
      purpose: p.text("purpose", 500),
      deadline,
      starts,
      confidential,
      audience: target,
      group: target === "group" ? p.id("group") : undefined,
      credit: confidential ? 0 : p.num("credit", 0, 10, 0),
      status: "draft",
      eligible: [],
      recipients: 0,
      completed: 0,
      answers: [],
      callback: 0,
    };
    if (item.group)
      check(
        !!(await tx.publishedGroupMembership.findFirst({
          where: { cohortId: cohort, groupId: item.group },
        })),
      );
    f.set("poll", id, item);
    return { id, message: "บันทึกร่างแล้ว ตรวจผู้รับก่อนเปิดแบบ" };
  }
  const id = p.id();
  const r = f.get<Round>("poll", id);
  if (key === "poll.respond") {
    check(
      a.role === "M" &&
        !!r &&
        r.eligible.includes(a.id) &&
        meta(f).features.includes("surveys"),
    );
    fresh(
      activeState(f, r.event, r.status, r.deadline) === "open",
      "ปิดรับคำตอบแล้ว",
    );
    const k = receipt(id, a.id);
    fresh(!f.get("completedPoll", k), "ส่งคำตอบแล้ว");
    const values = validateAnswers(r, p);
    const callback = p.bool("callback") && !r.confidential;
    const ans: Response = {
      round: id,
      person: r.confidential ? "" : a.id,
      values,
      at: r.confidential ? "" : now(),
      callback,
      text: "",
    };
    f.set("pollAnswer", r.confidential ? uid() : k, ans);
    f.set("completedPoll", k, true);
    if (callback) {
      const person = found(
        await tx.enrollment.findFirst({
          where: { id: a.id, cohortId: cohort, status: "approved" },
        }),
      );
      const need = uid();
      f.set<Need>("need", need, {
        id: need,
        subject: r.title,
        description: p.text("request", 1000),
        memberRequest: p.text("request", 1000),
        round: id,
        person: a.id,
        owner: person.rmGrantId || "",
        at: now(),
        source: "survey",
        callback: true,
        consent: false,
        status: "pending",
      });
    }
    return {
      id,
      message: callback ? "ส่งคำตอบและขอให้ RM ติดต่อแล้ว" : "ส่งคำตอบแล้ว",
    };
  }
  if (key === "poll.remind") {
    const current = found((await readPolls(c)).find((v) => v.id === id));
    assert(
      current.status === "open" &&
        !current.confidential &&
        meta(f).features.includes("surveys"),
      "ไม่สามารถเตือนรอบนี้ได้",
    );
    const people = await tx.enrollment.findMany({
      where: { cohortId: cohort, status: "approved" },
    });
    const sent = new Set(current.answers.map((x) => x.person));
    let count = 0;
    for (const e of people) {
      if (
        sent.has(e.id) ||
        !current.eligible?.includes(e.id) ||
        extra(f, e.id).paused
      )
        continue;
      if (
        f
          .list<{ person: string; ref: string; at: string; type: string }>(
            "notice",
          )
          .some(
            (n) =>
              n.type === "survey-reminder" &&
              n.ref === id &&
              n.person === e.id &&
              new Date(Date.parse(n.at) + 7 * 3600000)
                .toISOString()
                .slice(0, 10) ===
                new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10),
          )
      )
        continue;
      pushNotice(
        f,
        e.id,
        "survey-reminder",
        current.title,
        "ยังมีแบบสำรวจที่รอคำตอบ",
        current.event,
        id,
      );
      count++;
    }
    if (r && count) f.set("poll", id, { ...r, lastReminder: now() });
    return {
      id,
      count,
      message: "ส่งเตือนในแอป " + count + " คน · ข้ามผู้ตอบแล้วและผู้ที่เตือนวันนี้",
    };
  }
  const row = found(r);
  fresh(row.version === p.num("revision", 1, 1e9));
  if (key === "poll.improve") {
    const owner = p.id("owner");
    check(c.staff.some((s) => s.id === owner && s.role === "P"));
    f.set("poll", id, {
      ...row,
      version: row.version + 1,
      improvement: {
        owner,
        by: a.name,
        text: p.text("text", 500),
        due: p.date("due"),
        result: p.text("result", 500, true),
      },
    });
    return { id, message: "บันทึกแผนปรับปรุงจากผลสำรวจแล้ว" };
  }
  check(key === "poll.state");
  const status = p.one("status", [
    "open",
    "scheduled",
    "paused",
    "closed",
    "extend",
    "draft",
  ]);
  if (status === "open") {
    assert(
      !row.starts || Date.parse(row.starts) <= Date.now(),
      "ยังไม่ถึงเวลาเปิด",
    );
    assert(row.status !== "closed", "ขยายเวลารอบที่ปิดก่อนเปิดอีกครั้ง");
    await openRound(tx, f, row);
  } else {
    if (status === "scheduled")
      assert(
        row.status === "draft" &&
          row.starts &&
          Date.parse(row.starts) > Date.now() &&
          meta(f).features.includes("surveys"),
        "กรุณาตรวจเวลาและการเปิดแบบสำรวจ",
      );
    if (status === "draft")
      assert(row.status === "scheduled", "แบบที่เผยแพร่แล้วกลับไปเป็นร่างไม่ได้");
    if (["closed", "paused", "extend"].includes(status))
      assert(row.publishedAt, "ยังไม่ได้เผยแพร่แบบสำรวจ");
    const deadline =
      status === "extend" ? p.date("deadline", false, true) : row.deadline;
    if (status === "extend")
      assert(deadline > row.deadline, "วันปิดใหม่ต้องอยู่หลังวันปิดเดิม");
    f.set("poll", id, {
      ...row,
      edits: [
        ...(row.edits || []),
        {
          at: now(),
          actor: a.name,
          change:
            {
              extend: "เปลี่ยนวันปิดรับ",
              scheduled: "ตั้งเวลาเปิดรับ",
              paused: "พักรับ",
              draft: "ยกเลิกเวลาเปิด",
              closed: "ปิดรับ",
            }[status] + (status === "extend" ? " " + deadline : ""),
        },
      ],
      status: status === "extend" ? "paused" : status,
      deadline,
      version: row.version + 1,
    });
  }
  return { id, message: "เปลี่ยนสถานะแบบสำรวจแล้ว" };
}
