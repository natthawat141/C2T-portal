import { setServiceHours } from "./service-times.js";
import type {
  FollowUp,
  OfficeData,
  StaffChoice,
  Invite,
  Need,
  Survey,
  CommandResponse,
  TaskRow,
} from "@c2t/types/office";
import {
  type Ctx,
  type Facts,
  uid,
  now,
  found,
  assert,
  check,
  fresh,
  extra,
  keyFor,
  eventMeta,
  addHistory,
} from "./facts.js";
import type { Input } from "./input.js";
import { readPolls } from "./polls.js";

type MemberRef = {
  id: string;
  status: string;
  team: string;
  rmGrantId: string | null;
  member: { displayName: string; contact: string | null };
};
export const finished = (job: FollowUp) =>
  ["done", "cancelled"].includes(job.state);
const managers = ["X", "L", "H"];
function allowed(c: Ctx, m: MemberRef) {
  return (
    managers.includes(c.a.role) && (c.a.role !== "H" || m.team === c.a.team)
  );
}
function willing(f: Facts, staff: StaffChoice, until: string) {
  const duty = f.get<StaffChoice["shift"]>("shift", staff.id);
  return (
    (!staff.validTo || staff.validTo >= until) &&
    (!duty || (duty.from <= now() && duty.until >= until))
  );
}
function loadByOwner(f: Facts) {
  const scores = new Map<string, number>();
  for (const t of f.list<FollowUp>("follow"))
    if (!finished(t)) {
      const grant = t.offered || t.owner;
      scores.set(grant, (scores.get(grant) || 0) + 1);
    }
  for (const i of f.list<Invite>("invite"))
    if (
      !i.shadow &&
      i.rsvp === "pending" &&
      i.status !== "hold" &&
      eventMeta(f, i.event).state === "published"
    )
      scores.set(i.owner, (scores.get(i.owner) || 0) + 1);
  return scores;
}
function samePurpose(
  t: FollowUp,
  source: FollowUp["source"],
  ref: string,
  subject: string,
) {
  const study = (x: string) => ["attendance", "missed"].includes(x);
  return (
    t.ref === ref &&
    (t.source === source || (study(t.source) && study(source))) &&
    (source !== "care" || t.subject === subject)
  );
}
function eligible(role: StaffChoice, m: MemberRef, f: Facts) {
  return (
    role.team === m.team &&
    ["R", "C"].includes(role.role) &&
    (!role.language || role.language === (extra(f, m.id).language || "zh"))
  );
}

export function taskViews(
  c: Ctx,
  members: Map<string, MemberRef>,
  d: OfficeData,
) {
  if (!c.a.pages.includes("tasks")) return;
  const scores = loadByOwner(c.f);
  d.staff = d.staff.map((s) => ({
    ...s,
    activeLoad: scores.get(s.id) || 0,
    shift: c.f.get<StaffChoice["shift"]>("shift", s.id),
  }));
  d.tasks = visibleTasks(c, members);
}
export function visibleTasks(c: Ctx, members: Map<string, MemberRef>) {
  const rows: TaskRow[] = [];
  for (const job of c.f.list<FollowUp>("follow")) {
    const m = members.get(job.person);
    if (!m) continue;
    const manager = allowed(c, m);
    const owner = c.staff.find((s) => s.id === job.owner);
    const mine = !!owner && owner.id === c.a.grant && eligible(owner, m, c.f);
    const next = c.staff.find((x) => x.id === job.offered);
    const offeredToMe =
      !!next && next.id === c.a.grant && eligible(next, m, c.f);
    if (!manager && !mine && !offeredToMe) continue;
    const person = extra(c.f, m.id);
    const canContact =
      m.status === "approved" &&
      !person.paused &&
      !finished(job) &&
      mine &&
      job.state !== "returned";
    rows.push({
      ...job,
      offeredToMe,
      offeredName: next?.name,
      // The current owner can keep recording progress during a handover.
      // An invitee only gets the offer itself until they accept it.
      history: offeredToMe
        ? job.history.filter((h) => h.action.startsWith("ขอโอนให้ ")).slice(-1)
        : job.history,
      name: m.member.displayName,
      language: person.language || "zh",
      hours: person.hours || "",
      assignee: owner?.name || "",
      mine,
      canContact,
      contact:
        canContact && job.state !== "pending" ? m.member.contact || "" : "",
    });
  }
  return rows.sort(
    (u, v) =>
      Number(finished(u)) - Number(finished(v)) || u.due.localeCompare(v.due),
  );
}

function revised(
  f: Facts,
  job: FollowUp,
  by: string,
  action: string,
  reason: string,
  fields: Partial<FollowUp>,
) {
  const at = fields.ended ?? now();
  const next = { ...job, ...fields, updated: at, version: job.version + 1 };
  next.history = [
    ...job.history,
    { at, by, owner: next.owner, action, reason },
  ];
  return f.set("follow", job.id, next);
}
export function releaseFollowUps(f: Facts, grant: string) {
  for (const t of f.list<FollowUp>("follow")) {
    if (finished(t)) continue;
    if (t.owner === grant)
      revised(f, t, "ระบบ", "คืนหัวหน้า", "สิทธิ์ผู้รับผิดชอบสิ้นสุด", {
        owner: t.offered || "",
        state: t.offered ? "pending" : "returned",
        due: t.offeredDue || t.due,
        offered: undefined,
        offeredDue: undefined,
      });
    else if (t.offered === grant)
      revised(f, t, "ระบบ", "ยกเลิกคำขอโอน", "สิทธิ์ผู้รับช่วงสิ้นสุด", {
        offered: undefined,
        offeredDue: undefined,
      });
  }
}
export function stopFollowUps(
  f: Facts,
  person: string,
  why: string,
  match: (job: FollowUp) => boolean = () => true,
) {
  for (const t of f.list<FollowUp>("follow")) {
    if (t.person === person && !finished(t) && match(t))
      revised(f, t, "ระบบ", "ยุติการติดตาม", why, {
        state: "cancelled",
        ended: now(),
        offered: undefined,
        offeredDue: undefined,
      });
  }
}

async function requiresCall(
  c: Ctx,
  event: string,
  id: string,
  source: "attendance" | "missed",
) {
  const invite = c.f.get<Invite>("invite", keyFor(event, id));
  const meeting = eventMeta(c.f, event);
  if (
    !invite ||
    meeting.checkin !== "closed" ||
    meeting.paperDue ||
    meeting.state === "cancelled" ||
    (source === "missed" && invite.rsvp !== "yes")
  )
    return false;
  const mark = await c.tx.classAttendance.findUnique({
    where: { enrollmentId_sessionId: { enrollmentId: id, sessionId: event } },
  });
  return (mark?.status || invite.attendance) === "absent";
}
async function assign(c: Ctx, p: Input): Promise<CommandResponse> {
  const source = p.one("source", [
    "attendance",
    "missed",
    "survey",
    "callback",
    "care",
  ]);
  const ids = p.ids();
  const ref = p.id("ref", true);
  const due = p.date("due", false, true);
  const reason = p.text("reason", 500);
  const subject = p.text("subject", 180);
  const picks = p.ids("owners", true, 40).map((id) =>
    found(
      c.staff.find((s) => s.id === id),
      "สิทธิ์ผู้รับงานเปลี่ยนแล้ว",
    ),
  );
  check(
    picks.every(
      (t) =>
        ["C", "R"].includes(t.role) &&
        (c.a.role !== "H" || t.team === c.a.team),
    ),
  );
  const people = await c.tx.enrollment.findMany({
    where: { id: { in: ids }, cohortId: c.cohort },
    include: { member: true },
  });
  check(people.length === ids.length && people.every((m) => allowed(c, m)));
  const pool = c.f.list<FollowUp>("follow");
  const scores = loadByOwner(c.f);
  let poll: Survey | undefined;
  if (source === "survey") {
    check(["X", "L"].includes(c.a.role));
    poll = found((await readPolls(c)).find((r) => r.id === ref));
    check(
      !poll.confidential &&
        poll.status === "open" &&
        Date.parse(poll.deadline) > Date.now(),
    );
  }
  const need =
    source === "callback" ? found(c.f.get<Need>("need", ref)) : undefined;
  if (need) check(["L", "X"].includes(c.a.role) && need.callback);
  const event =
    source === "attendance" || source === "missed" ? ref : poll?.event || "";
  if (source === "care") assert(!ref, "งานทั่วไปต้องไม่ผูกกับรายการอื่น");
  let count = 0;
  const skipped: { id: string; why: string }[] = [];
  const assigned: { id: string; to: string }[] = [];
  for (const id of ids) {
    const m = found(people.find((x) => x.id === id));
    const skip = (why: string) => skipped.push({ id, why });
    if (m.status !== "approved" || extra(c.f, id).paused) {
      skip("พักการติดต่อหรือทะเบียนไม่พร้อม");
      continue;
    }
    if (
      pool.some(
        (j) =>
          j.person === id &&
          samePurpose(j, source, ref, subject) &&
          (source === "care"
            ? j.subject === subject && !finished(j)
            : j.state !== "cancelled"),
      )
    ) {
      skip("มีงานนี้แล้ว");
      continue;
    }
    if (
      poll &&
      (!poll.eligible?.includes(id) ||
        poll.answers.some((a) => a.person === id))
    ) {
      skip("ตอบแล้วหรือไม่มีสิทธิ์ในรอบ");
      continue;
    }
    if (need && (need.person !== id || need.status !== "pending")) {
      skip("คำขอนี้อยู่ระหว่างดูแลหรือสิ้นสุดแล้ว");
      continue;
    }
    if (source === "attendance" || source === "missed") {
      if (!(await requiresCall(c, event, id, source))) {
        skip("สถานะเข้าเรียนเปลี่ยนแล้ว");
        continue;
      }
    }
    const candidates = (
      picks.length ? picks : c.staff.filter((s) => s.id === m.rmGrantId)
    ).filter((s) => eligible(s, m, c.f) && willing(c.f, s, due));
    const target = candidates.sort(
      (a, b) =>
        (scores.get(a.id) || 0) - (scores.get(b.id) || 0) ||
        Number(b.id === m.rmGrantId) - Number(a.id === m.rmGrantId),
    )[0];
    if (!target) {
      skip("ไม่มีผู้รับที่ตรงทีม ภาษา และช่วงรับงาน");
      continue;
    }
    const at = now(),
      task = uid();
    const job: FollowUp = {
      id: task,
      person: id,
      team: m.team,
      event,
      source,
      ref,
      owner: target.id,
      subject,
      instructions: reason,
      due,
      firstDue: due,
      created: at,
      updated: at,
      version: 1,
      state: "pending",
      history: [
        { at, action: "มอบหมาย", owner: target.id, reason, by: c.a.name },
      ],
    };
    c.f.set("follow", task, job);
    scores.set(target.id, (scores.get(target.id) || 0) + 1);
    assigned.push({ id, to: target.name });
    count++;
  }
  return {
    count,
    assigned,
    skipped,
    message:
      "มอบหมาย " +
      count +
      " งาน" +
      (skipped.length ? " · ข้าม " + skipped.length + " รายการ" : ""),
  };
}

export async function reconcileRequests(c: Pick<Ctx, "f" | "tx" | "cohort">) {
  const pending = c.f
    .list<FollowUp>("follow")
    .filter(
      (t) => !finished(t) && (t.source === "callback" || t.source === "survey"),
    );
  if (!pending.length) return false;
  const polls = pending.some((t) => t.source === "survey")
    ? await readPolls(c)
    : [];
  let changed = false;
  for (const job of pending) {
    if (job.source === "callback") {
      const need = c.f.get<Need>("need", job.ref);
      if (
        need?.person === job.person &&
        need.callback &&
        need.status === "pending"
      )
        continue;
      const reached =
        need?.person === job.person &&
        ["contacted", "consent", "ready", "referred"].includes(need.status);
      revised(
        c.f,
        job,
        "ระบบ",
        reached ? "ลงผลติดต่อ" : "ยุติการติดตาม",
        reached ? "ทีมลงผลในคำขอแล้ว" : "คำขอสิ้นสุดหรือถูกถอนแล้ว",
        {
          state: reached ? "done" : "cancelled",
          ended: now(),
          offered: undefined,
          offeredDue: undefined,
        },
      );
    } else {
      const poll = polls.find((p) => p.id === job.ref);
      const awaitingReply =
        poll &&
        !poll.confidential &&
        poll.eligible?.includes(job.person) &&
        !poll.answers.some((a) => a.person === job.person);
      if (awaitingReply && poll.status === "open") continue;
      // The projection and the later scheduler/command must agree on the
      // time a deadline elapsed. Other cancellations happen at processing time.
      const timedOut =
        awaitingReply &&
        poll.status === "closed" &&
        Date.parse(poll.deadline) <= Date.now() &&
        eventMeta(c.f, poll.event).state !== "cancelled" &&
        (poll.legacy || c.f.get<Survey>("poll", poll.id)?.status === "open");
      revised(
        c.f,
        job,
        "ระบบ",
        "ยุติการติดตาม",
        "รอบสำรวจพักรับ ปิดแล้ว หรือไม่ต้องตามคำตอบแล้ว",
        {
          state: "cancelled",
          ended: timedOut ? poll.deadline : now(),
          offered: undefined,
          offeredDue: undefined,
        },
      );
    }
    changed = true;
  }
  return changed;
}
export async function followUps(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  if (action === "task.hours") return setServiceHours(c, p);
  if (action === "task.roster") {
    check(managers.includes(c.a.role));
    const g = found(
      c.staff.find((s) => s.id === p.id("id") && ["C", "R"].includes(s.role)),
    );
    check(c.a.role !== "H" || c.a.team === g.team);
    const note = p.text("reason", 300);
    if (p.bool("reset")) c.f.remove("shift", g.id);
    else {
      const from = p.date("from"),
        until = p.date("until", false, true);
      assert(
        from < until && (!g.validTo || until <= g.validTo),
        "ตรวจช่วงเวลารับงานกับวันสิ้นสุดสิทธิ์",
      );
      c.f.set("shift", g.id, { note, from, until });
    }
    return { id: g.id, message: "ปรับช่วงรับงานแล้ว" };
  }
  if (action === "task.assign") return assign(c, p);
  const job = found(c.f.get<FollowUp>("follow", p.id()));
  const m = found(
    await c.tx.enrollment.findFirst({
      where: { id: job.person, cohortId: c.cohort },
      include: { member: true },
    }),
  );
  const myGrant = c.staff.find((s) => s.id === c.a.grant);
  const lead = allowed(c, m),
    mine = !!myGrant && job.owner === myGrant.id && eligible(myGrant, m, c.f);
  const offered =
    !!myGrant && job.offered === myGrant.id && eligible(myGrant, m, c.f);
  check(lead || mine || offered);
  fresh(job.version === p.num("revision", 1, 1e9));
  const reason = p.text("reason", 600, action === "task.accept");
  const update = (label: string, fields: Partial<FollowUp>) => {
    revised(
      c.f,
      job,
      c.a.name,
      label,
      reason,
      fields.state && ["done", "cancelled", "returned"].includes(fields.state)
        ? { ...fields, offered: undefined, offeredDue: undefined }
        : fields,
    );
    return { id: job.id, message: label + "แล้ว" };
  };
  if (action === "task.reopen") {
    check(lead);
    fresh(finished(job) && m.status === "approved" && !extra(c.f, m.id).paused);
    if (job.source === "attendance" || job.source === "missed") {
      fresh(
        await requiresCall(c, job.ref, m.id, job.source),
        "สถานะการเข้าเรียนไม่ต้องติดตามแล้ว",
      );
    }
    if (job.source === "survey") {
      check(["X", "L"].includes(c.a.role));
      const poll = (await readPolls(c)).find((r) => r.id === job.ref);
      fresh(
        !!poll &&
          !poll.confidential &&
          poll.status === "open" &&
          Date.parse(poll.deadline) > Date.now() &&
          !!poll.eligible?.includes(m.id) &&
          !poll.answers.some((a) => a.person === m.id),
        "รอบตอบแบบสำรวจสิ้นสุดหรือสมาชิกตอบแล้ว",
      );
    }
    if (job.source === "callback") {
      check(["X", "L"].includes(c.a.role));
      const need = c.f.get<Need>("need", job.ref);
      fresh(
        !!need &&
          need.person === m.id &&
          !!need.callback &&
          need.status === "pending",
        "คำขอนี้อยู่ระหว่างดูแลหรือสิ้นสุดแล้ว",
      );
    }
    fresh(
      !c.f
        .list<FollowUp>("follow")
        .some(
          (t) =>
            !finished(t) &&
            samePurpose(t, job.source, job.ref, job.subject) &&
            t.person === job.person &&
            (job.source !== "care" || t.subject === job.subject),
        ),
    );
    return update("เปิดงานอีกครั้ง", {
      state: "returned",
      owner: "",
      accepted: undefined,
      ended: undefined,
      due: p.date("due", false, true),
    });
  }
  fresh(!finished(job), "งานนี้ปิดแล้ว");
  if (action === "task.remind") {
    check(lead);
    fresh(
      !!job.owner &&
        job.state !== "returned" &&
        c.staff.some((s) => s.id === job.owner && eligible(s, m, c.f)),
      "งานนี้ต้องจัดผู้รับผิดชอบก่อน",
    );
    fresh(
      job.history.at(-1)?.action !== "ขอความคืบหน้า",
      "ส่งคำขอไปแล้ว รอผู้รับงานอัปเดต",
    );
    return update("ขอความคืบหน้า", {});
  }
  if (action === "task.cancel") {
    check(lead);
    return update("ยกเลิกงาน", { state: "cancelled", ended: now() });
  }
  if (action === "task.move") {
    check(lead);
    const owner = found(c.staff.find((s) => s.id === p.id("owner")));
    check(eligible(owner, m, c.f));
    assert(
      owner.id !== job.owner &&
        m.status === "approved" &&
        !extra(c.f, m.id).paused,
      "โปรดตรวจผู้รับและสถานะสมาชิก",
    );
    const due = p.date("due", false, true);
    assert(willing(c.f, owner, due), "ผู้รับอยู่นอกช่วงรับงานหรือสิทธิ์หมดก่อนครบกำหนด");
    fresh(!job.offered, "มีผู้รอรับช่วงแล้ว");
    if (job.owner && job.accepted)
      return update("ขอโอนให้ " + owner.name, {
        offered: owner.id,
        offeredDue: due,
      });
    return update("โอนงาน", {
      state: "pending",
      owner: owner.id,
      team: m.team,
      accepted: undefined,
      due,
      offered: undefined,
      offeredDue: undefined,
    });
  }
  if (offered && action === "task.return")
    return update("ปฏิเสธการรับช่วง", {
      offered: undefined,
      offeredDue: undefined,
    });
  if (mine && action === "task.return")
    return update("คืนหัวหน้า", { state: "returned", owner: "" });
  fresh(
    m.status === "approved" && !extra(c.f, m.id).paused,
    "หยุดการติดตามสำหรับสมาชิกคนนี้แล้ว",
  );
  if (offered && action === "task.accept") {
    fresh(willing(c.f, myGrant, job.offeredDue || job.due));
    return update("รับช่วงงาน", {
      state: "active",
      accepted: now(),
      owner: myGrant.id,
      due: job.offeredDue || job.due,
      offered: undefined,
      offeredDue: undefined,
    });
  }
  check(mine);
  if (action === "task.accept") {
    fresh(job.state === "pending");
    return update("รับงาน", { state: "active", accepted: now() });
  }
  fresh(["active", "waiting"].includes(job.state), "กรุณารับงานก่อน");
  if (action === "task.progress") return update("บันทึกความคืบหน้า", {});
  const defer = action === "task.defer";
  check(defer || action === "task.close");
  const next = defer ? p.date("due", false, true) : "";
  addHistory(c, m.id, "call", job.subject + " · " + reason, {
    event: job.event,
    next,
    owner: c.a.grant,
  });
  return update(
    defer ? "บันทึกนัดติดตาม" : "ปิดงาน",
    defer
      ? {
          state: "waiting",
          waitingFor: p.has("waitingFor")
            ? p.one("waitingFor", ["member", "team", "call"])
            : "call",
          due: next,
        }
      : { state: "done", ended: now() },
  );
}

export function rehome(f: Facts, id: string, team: string) {
  for (const job of f.list<FollowUp>("follow"))
    if (!finished(job) && job.person === id)
      revised(f, job, "ระบบ", "คืนหัวหน้า", "เปลี่ยนทีมดูแล", {
        team,
        owner: "",
        state: "returned",
        offered: undefined,
        offeredDue: undefined,
      });
}
