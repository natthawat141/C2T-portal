import type {
  BoardJob,
  CaseItem,
  CommandResponse,
  InternalMessage,
  OfficeContext,
  TeamData,
  TeamPeer,
} from "@c2t/types/office";
import { policies, rolePolicy } from "./access.js";
import { type Ctx, assert, check, fresh, now, uid } from "./facts.js";
import type { Input } from "./input.js";
import { caseAccess, type CaseMeta } from "./case-access.js";

// All root accounts use the same grant within a cohort. A DM must address
// one account and one role, even for two roots sharing that same grant.
const actorKey = (a: OfficeContext) =>
  a.role === "X" ? a.grant + ":" + a.id : a.grant;

function canAssign(a: OfficeContext, peer: OfficeContext) {
  return (
    a.actions.includes("internal.create") &&
    a.actions.includes("task.assign") &&
    peer.actions.includes("internal.move") &&
    (a.role !== "H" || (a.team === peer.team && ["C", "R"].includes(peer.role)))
  );
}
async function colleagues(c: Ctx) {
  const actors: OfficeContext[] = c.staff.map((s) => ({
    ...rolePolicy(s.role),
    name: c.sys.get<string>("name", s.account) || policies[s.role].title,
    role: s.role,
    id: s.account,
    cohort: c.cohort,
    grant: s.id,
    team: s.team,
    language: s.language,
  }));
  const accounts = await c.tx.administrator.findMany({
    where: { enabled: true },
    select: { id: true },
  });
  for (const { id } of accounts) {
    const trust = c.sys.get<{ role: string; expires?: string }>("trust", id);
    if (
      trust?.role !== "X" ||
      (trust.expires && !(Date.parse(trust.expires) > Date.now()))
    )
      continue;
    actors.push({
      ...rolePolicy("X"),
      id,
      name: c.sys.get<string>("name", id) || policies.X.title,
      role: "X",
      cohort: c.cohort,
      grant: "root:" + c.cohort,
    });
  }
  return actors.filter(
    (b) =>
      b.id !== c.a.id &&
      b.pages.includes("team") &&
      b.actions.includes("internal.send") &&
      !(
        (b.role === "H" || c.a.role === "H") &&
        c.a.team &&
        b.team &&
        c.a.team !== b.team
      ),
  );
}

async function directory(c: Ctx, cases: string[]) {
  check(c.a.pages.includes("team") && c.a.actions.includes("internal.send"));
  const people = await colleagues(c);
  const rows =
    !cases.length || !c.a.pages.includes("cases")
      ? []
      : await c.tx.supportRequest.findMany({
          where: { id: { in: cases }, enrollment: { cohortId: c.cohort } },
          select: {
            id: true,
            ownerGrantId: true,
            language: true,
            enrollment: { select: { team: true, rmGrantId: true, id: true } },
          },
        });
  const peers = new Map<string, TeamPeer>();
  for (const actor of people) {
    const id = actorKey(actor);
    const sharedCases: string[] = [];
    if (actor.pages.includes("cases")) {
      for (const row of rows) {
        const meta = c.f.get<CaseMeta>("case", row.id) ?? {
          type: "general",
          priority: "normal",
          updated: "",
        };
        if (
          [actor, c.a].every(
            (a) => caseAccess(a, meta, row, row.enrollment, c.f).canOpen,
          )
        )
          sharedCases.push(row.id);
      }
    }
    peers.set(id, {
      id,
      name: actor.name,
      title: actor.title,
      team: actor.team,
      assignable: canAssign(c.a, actor),
      sharedCases,
    });
  }
  return peers;
}

function allowed(peers: Map<string, TeamPeer>, other: string, caseId?: string) {
  const recipient = peers.get(other);
  return !!recipient && (!caseId || recipient.sharedCases.includes(caseId));
}
const chronological = (a: { at: string }, b: { at: string }) =>
  a.at.localeCompare(b.at);

export async function projectTeam(
  c: Ctx,
  cases: CaseItem[],
): Promise<TeamData> {
  const peers = await directory(
    c,
    cases.filter((t) => t.canOpen).map((t) => t.id),
  );
  const me = actorKey(c.a);
  await c.f.loadTeam(c.tx, me);
  const visible = (item: InternalMessage | BoardJob) => {
    if (item.from !== me && item.to !== me) return false;
    return allowed(peers, item.from === me ? item.to : item.from, item.caseId);
  };
  const messages = c.f
    .list<InternalMessage>("internalMessage")
    .filter(visible)
    .sort(chronological);
  const jobs = c.f
    .list<BoardJob>("internalJob")
    .filter(visible)
    .sort(chronological);
  return {
    me,
    peers: [...peers.values()].sort((a, b) =>
      a.name.localeCompare(b.name, "th"),
    ),
    messages,
    jobs,
    unread: messages.filter((m) => m.to === me && !m.read).length,
    waiting: jobs.filter((j) => j.to === me && j.state === "pending").length,
  };
}

export async function teamCommand(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  check(c.a.pages.includes("team") && c.a.actions.includes(action));
  const me = actorKey(c.a);
  if (action === "internal.read") {
    const ids = p.ids("ids", false, 100);
    await c.f.loadTeam(c.tx, me, "internalMessage", ids);
    const messages = ids.map((id) =>
      c.f.get<InternalMessage>("internalMessage", id),
    );
    const peers = await directory(c, [
      ...new Set(messages.flatMap((m) => (m?.caseId ? [m.caseId] : []))),
    ]);
    const at = now();
    for (const m of messages) {
      check(m && m.to === me && allowed(peers, m.from, m.caseId));
      if (!m.read) c.f.set("internalMessage", m.id, { ...m, read: at });
    }
    return { message: "" };
  }
  if (action === "internal.move") {
    const id = p.id();
    await c.f.loadTeam(c.tx, me, "internalJob", [id]);
    const job = c.f.get<BoardJob>("internalJob", id);
    check(job && (job.from === me || job.to === me));
    const next = p.one("next", ["doing", "done", "cancelled"]);
    const peers = await directory(c, job.caseId ? [job.caseId] : []);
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
  const peers = await directory(c, caseId ? [caseId] : []);
  check(allowed(peers, to, caseId), "ผู้รับหรือสิทธิ์เข้าถึงเคสเปลี่ยนไป กรุณาตรวจอีกครั้ง");
  const id = uid(),
    at = now();
  if (action === "internal.send") {
    c.f.set<InternalMessage>("internalMessage", id, {
      id,
      at,
      to,
      from: me,
      kind: "message",
      caseId,
      text: p.text("text", 3000, !!caseId),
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
