import type {
  AssistantStep,
  AssistantThread,
  AssistantTurn,
  OfficeContext,
  OfficeData,
} from "@c2t/types/office";
import {
  canPlan,
  draftOptions,
  workForms,
  type WorkKind,
  type WorkPlan,
} from "@c2t/types/office-plans";
import { privateText, type AgentContext } from "./assistant-context.js";
import { modeQuestion } from "./assistant-dialogue.js";
import { toolsFor, type Tool } from "./assistant-guide.js";
import { check, assert, now, uid, type Ctx } from "./facts.js";
import { Input } from "./input.js";
import { workAlerts } from "@c2t/types/office-work";
import { networkResponse } from "./network-search.js";
import { visible as visiblePlan } from "./work-plans.js";

type Entry = Pick<AssistantTurn, "prompt" | "answer"> & {
  trace?: import("./assistant-agent.js").AgentTrace;
  tool?: Tool;
  room?: string;
};
type Row = { seq: number; thread: string; recorded_at: string; entry: string };
type Head = Row & { latest: number; total: number; last_at: string };

// Every query includes the authenticated account, grant, role and cohort.
// The thread id is a locator, never an authorization credential.
async function owns(c: Ctx, thread: string) {
  const { id, grant, role } = c.a;
  const rows = await c.tx.$queryRaw<
    { seq: number }[]
  >`SELECT seq FROM "AssistantTurn"
    WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
    AND role_key=${role} AND thread=${thread} LIMIT 1`;
  check(rows.length > 0);
}

export async function appendTurn(
  c: Ctx,
  existing: string | undefined,
  entry: Entry,
): Promise<AssistantTurn> {
  check(c.a.role !== "M");
  const { id, grant, role } = c.a;
  if (existing) await owns(c, existing);
  const thread = existing || uid(),
    at = now();
  const [row] = await c.tx.$queryRaw<
    { seq: number | bigint }[]
  >`INSERT INTO "AssistantTurn"
    (owner_key,scope_key,grant_key,role_key,thread,recorded_at,entry)
    VALUES(${id},${c.cohort},${grant},${role},${thread},${at},${JSON.stringify(entry)}) RETURNING seq`;
  assert(row, "บันทึกประวัติไม่สำเร็จ");
  return {
    seq: Number(row.seq),
    thread,
    at,
    prompt: entry.prompt,
    answer: entry.answer,
  };
}

// A provider can take several seconds. Resolve record permissions again after
// that wait, in the transaction that persists and releases the response.
export async function checkAssistantTurn(
  before: OfficeContext,
  after: OfficeContext,
  entry: Entry,
  reload: () => Promise<OfficeData>,
) {
  check(
    after.id === before.id &&
      after.grant === before.grant &&
      after.role === before.role &&
      after.cohort === before.cohort &&
      before.pages.every((page) => after.pages.includes(page)) &&
      before.actions.every((action) => after.actions.includes(action)),
  );
  const { model, notice, method } = entry.answer;
  if (entry.room || model || notice || method)
    check(permitted(await reload(), entry));
}

// A paused deal or a closed BD contact can remain in the list with a masked
// name. Do not replay the original name, prompt or notes from an older turn.
function visibleDeal(d: OfficeData, id: string) {
  return d.deals.some(
    (deal) =>
      deal.id === id &&
      !deal.paused &&
      !(d.context.role === "B" && deal.contactAllowed === false),
  );
}

function visibleDraft(d: OfficeData, { kind, values }: WorkPlan) {
  return (
    visiblePlan(d, kind, values) &&
    (!values.deal || visibleDeal(d, String(values.deal)))
  );
}

function visibleProposal(
  d: OfficeData,
  proposal: NonNullable<Entry["answer"]["proposal"]>,
) {
  return (
    draftOptions(d.context, d.cohort.state)[proposal.kind] &&
    (!proposal.event || d.meetings.some((e) => e.id === proposal.event))
  );
}

// A read can happen long after a deal, room or assignment was transferred.
// Hide even the prompt and thread title when their subject is no longer accessible.
function permitted(d: OfficeData, { tool, room, answer, prompt }: Entry) {
  // The grant for this thread can survive losing access to another cohort
  // that contributed to a total in the original reply.
  if (answer.courseIds?.some((id) => !d.courses.some((c) => c.id === id)))
    return false;
  // A retained person id is not sufficient: a handover or role change can
  // remove individual fields. Hide the old prompt and answer together if we
  // can no longer reproduce what was visible at the time.
  if (
    answer.knowledgeRevision !== undefined &&
    (!d.context.pages.includes("knowledge") ||
      answer.knowledgeRevision !== d.knowledge?.revision)
  )
    return false;
  if (answer.workAlerts) {
    const alerts = workAlerts(d);
    if (
      answer.items.some(
        (i) =>
          !alerts.some(
            (a) =>
              a.to.view === i.view &&
              a.to.id === i.id &&
              a.label === i.label &&
              a.detail === i.detail,
          ),
      )
    )
      return false;
  }
  if (answer.topic === "network_lookup") {
    const { line, items } = networkResponse(
      d.network?.nodes ?? [],
      tool === "network_lookup" ? "" : prompt,
      answer.items.flatMap((i) => (i.id ? [i.id] : [])),
    );
    if (
      answer.summary !== line ||
      items.length !== answer.items.length ||
      items.some((item, i) => {
        const previous = answer.items[i];
        return (
          item.id !== previous?.id ||
          item.label !== previous?.label ||
          item.detail !== previous?.detail
        );
      })
    )
      return false;
  }
  if (
    tool &&
    tool !== "ask_workspace" &&
    !toolsFor(d.context).some((t) => t.name === tool)
  )
    return false;
  if (
    room &&
    !d.chat?.threads.some(
      (t) =>
        t.id === room &&
        t.kind === "direct" &&
        (d.context.role === "X" || !t.restricted),
    )
  )
    return false;
  if (
    answer.sources?.some((n) => !toolsFor(d.context).some((t) => t.name === n))
  )
    return false;
  if (
    answer.preparations?.some(({ plan, proposal }) =>
      plan ? !visibleDraft(d, plan) : !visibleProposal(d, proposal),
    )
  )
    return false;
  if (answer.topic && !toolsFor(d.context).some((t) => t.name === answer.topic))
    return false;
  if (answer.plan && !visibleDraft(d, answer.plan)) return false;
  if (answer.proposal && !visibleProposal(d, answer.proposal)) return false;
  return answer.items.every(({ view, id, event }) => {
    if (view && !d.context.pages.includes(view)) return false;
    if (event && !d.meetings.some((x) => x.id === event)) return false;
    if (!id) return true;
    switch (view) {
      case "members":
        return (
          d.context.actions.includes("member.assign") &&
          d.people.some(
            (p) => p.id === id && p.status === "approved" && !p.owner,
          )
        );
      case "network":
        return d.network?.nodes.some((n) => n.id === id) ?? false;
      case "deals":
        return visibleDeal(d, id);
      case "chats":
        return d.chat?.threads.some((x) => x.id === id);
      case "tasks":
        return d.tasks.some((x) => x.id === id);
      case "team":
        return (
          d.team?.jobs.some((job) => job.id === id && job.to === d.team?.me) ??
          false
        );
      case "cases":
        return d.cases.some((x) => x.id === id && x.canOpen);
      case "needs":
        return d.needs.some((x) => x.id === id);
      case "schedule":
        return d.meetings.some((x) => x.id === id);
      case "surveys":
        return d.surveys.some((x) => x.id === id);
      default:
        return false;
    }
  });
}

function describeDraft(v?: Record<string, unknown>, event = false) {
  if (!v) return "";
  const text = (key: string) =>
    typeof v[key] === "string" ? v[key].trim() : "";
  const date = (val: string) => {
    if (!val) return "";
    const date = new Date(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(val) ? val + "+07:00" : val,
    );
    if (Number.isNaN(date.getTime())) return val;
    return date.toLocaleString("th-TH-u-ca-gregory", {
      day: "numeric",
      month: "short",
      year: "numeric",
      timeZone: "Asia/Bangkok",
      ...(event ? { hour: "2-digit", minute: "2-digit" } : {}),
    });
  };
  const name = [
    text("course"),
    text("number") && "รุ่น " + text("number"),
    text("label") !== text("course") && text("label"),
    text("title"),
  ]
    .filter(Boolean)
    .join(" · ");
  const period = [date(text("starts")), date(text("ends"))]
    .filter(Boolean)
    .join(" – ");
  return [
    name,
    [
      period,
      text("venue"),
      text("capacity") && "รับ " + text("capacity") + " คน",
    ]
      .filter(Boolean)
      .join(" · "),
  ]
    .filter(Boolean)
    .join("\n");
}

// Only a plain, model-authored response can become an attributed note.
// Local results, recipient lists and draft forms stay inside the original chat.
function noteSource(a: AssistantTurn["answer"]) {
  return !!(
    a.model &&
    a.conversation &&
    !a.localOnly &&
    !a.items.length &&
    !a.topic &&
    !a.sources?.length &&
    !a.preparations?.length &&
    !a.proposal &&
    !a.plan &&
    a.summary.trim() &&
    a.summary.length <= 2000
  );
}

export async function approvedNetworkNote(
  c: Ctx,
  d: OfficeData,
  action: string,
  p: Input,
) {
  if (!["sourceThread", "sourceTurn", "approveNote"].some((key) => p.has(key)))
    return;
  check(
    action === "network.log" && p.bool("knowledge") && p.bool("approveNote"),
  );
  const { id, grant, role } = c.a;
  const thread = p.id("sourceThread");
  const seq = p.num("sourceTurn", 1, 2147483647);
  const [row] = await c.tx.$queryRaw<Row[]>`SELECT entry FROM "AssistantTurn"
    WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
    AND role_key=${role} AND thread=${thread} AND seq=${seq} LIMIT 1`;
  check(!!row);
  const entry = JSON.parse(row.entry) as Entry;
  check(
    permitted(d, entry) && noteSource(entry.answer) && !!entry.answer.model,
  );
  assert(
    entry.answer.summary.trim() === p.text("text", 2000),
    "ข้อความไม่ตรงกับร่างที่เลือก กรุณาตรวจอีกครั้ง",
  );
  return { source: "assistant" as const, model: entry.answer.model };
}

const unavailable = "ข้อมูลอยู่นอกสิทธิ์ปัจจุบัน";
function snapshot(d: OfficeData, row: Row): AssistantTurn {
  const entry = JSON.parse(row.entry) as Entry;
  const base = {
    thread: row.thread,
    seq: Number(row.seq),
    at: row.recorded_at,
  };
  if (!permitted(d, entry))
    return {
      ...base,
      hidden: true,
      prompt: unavailable,
      answer: {
        title: unavailable,
        summary: "รายการเดิมยังอยู่ในประวัติ",
        items: [],
      },
    };
  const { answer: a, prompt } = entry;
  // Old answers are inert snapshots. Never return a live confirmation, draft
  // id, recipient list for submission, or actionable navigation from storage.
  const detail = describeDraft(a.plan?.values ?? a.proposal, !!a.proposal);
  const descriptions =
    a.preparations?.map(({ plan, proposal }) =>
      plan
        ? [
            describeDraft(plan.values),
            plan.values.questions || plan.values.body,
          ]
            .filter(Boolean)
            .join("\n")
        : [describeDraft(proposal, true), proposal.description]
            .filter(Boolean)
            .join("\n"),
    ) ?? [];
  return {
    ...base,
    prompt,
    answer: {
      title: a.title,
      summary: [a.summary, detail, ...descriptions].filter(Boolean).join("\n"),
      model: a.model,
      ...(noteSource(a) ? { conversation: true } : {}),
      notice: a.notice,
      method: a.method,
      layout: a.layout,
      items: a.items.map(({ label, detail, metric }) => ({
        label,
        detail,
        metric,
      })),
    },
  };
}

// Carry forward only free conversation and content generated in this thread
// by the provider. Old local questions, tool results, record ids and controls
// must never enter the model context, including after a change of permission.
export async function agentContext(
  c: Ctx,
  d: OfficeData,
  thread?: string,
): Promise<AgentContext> {
  const { id, grant, role } = c.a;
  const history: AgentContext["history"] = [];
  if (thread) {
    const rows = await c.tx.$queryRaw<Row[]>`SELECT entry FROM "AssistantTurn"
    WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
    AND role_key=${role} AND thread=${thread}
    ORDER BY seq DESC LIMIT 8`;
    check(rows.length);
    for (const row of rows.reverse()) {
      const entry = JSON.parse(row.entry) as Entry;
      const a = entry.answer;
      if (!permitted(d, entry)) {
        history.length = 0;
        continue;
      }
      if (
        !a.model ||
        a.localOnly ||
        !a.conversation ||
        a.items.length ||
        a.topic ||
        a.sources?.length
      )
        continue;
      const notes = a.preparations?.map(({ plan, proposal }) =>
        plan
          ? {
              type: plan.kind,
              title: plan.values.title,
              questions: plan.values.questions,
              body: plan.values.body,
              purpose: plan.values.purpose,
            }
          : {
              type: proposal.kind,
              title: proposal.title,
              venue: proposal.venue,
              starts: proposal.starts,
              ends: proposal.ends,
              description: proposal.description,
            },
      );
      const content = [a.summary, notes && JSON.stringify(notes)]
        .filter(Boolean)
        .join("\n");
      if (privateText(d, entry.prompt + " " + content)) continue;
      history.push(
        { role: "user", content: entry.prompt.slice(0, 1600) },
        { role: "assistant", content: content.slice(0, 2800) },
      );
    }
  }
  return {
    history,
    today: new Date(Date.parse(d.now) + 7 * 3600000).toISOString().slice(0, 10),
    state: d.cohort.state,
  };
}

export async function conversationHint(c: Ctx, d: OfficeData, thread: string) {
  const { id, grant, role } = c.a;
  const [row] = await c.tx.$queryRaw<Row[]>`SELECT entry FROM "AssistantTurn"
    WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
    AND role_key=${role} AND thread=${thread}
    ORDER BY seq DESC LIMIT 1`;
  if (!row) return;
  const entry = JSON.parse(row.entry) as Entry;
  if (!permitted(d, entry)) return;
  return {
    topic: entry.answer.topic,
    // Older turns predate guidance. Carry only the product topic, never the raw prompt.
    guidance:
      entry.answer.guidance ??
      modeQuestion(entry.prompt) ??
      (entry.answer.topic === "my_scope"
        ? ("capabilities" as const)
        : undefined),
    networkIds:
      entry.answer.topic === "network_lookup"
        ? entry.answer.items.flatMap((i) => (i.id ? [i.id] : []))
        : undefined,
  };
}
export async function assistantHistory(c: Ctx, d: OfficeData, query: Input) {
  const { id, grant, role } = c.a;
  check(role !== "M");
  const before = query.num("before", 1, 2147483647, 2147483647);
  const thread = query.id("thread", true);
  if (thread) {
    await owns(c, thread);
    const rows = await c.tx.$queryRaw<
      Row[]
    >`SELECT seq,thread,recorded_at,entry FROM "AssistantTurn"
      WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
      AND role_key=${role} AND thread=${thread} AND seq<${before}
      ORDER BY seq DESC LIMIT 31`;
    return {
      more: rows.length > 30,
      turns: rows
        .slice(0, 30)
        .reverse()
        .map((r) => snapshot(d, r)),
    };
  }
  const rows = await c.tx.$queryRaw<Head[]>`WITH recent AS (
      SELECT MIN(seq) AS first_seq,MAX(seq) AS latest,COUNT(*) AS total FROM "AssistantTurn"
      WHERE owner_key=${id} AND scope_key=${c.cohort} AND grant_key=${grant}
      AND role_key=${role} GROUP BY thread HAVING MAX(seq)<${before}
      ORDER BY MAX(seq) DESC LIMIT 21
    )
    SELECT a.seq,a.thread,a.recorded_at,a.entry,b.recorded_at AS last_at,r.latest,r.total
    FROM recent r JOIN "AssistantTurn" a ON a.seq=r.first_seq JOIN "AssistantTurn" b ON b.seq=r.latest
    ORDER BY r.latest DESC`;
  const threads: AssistantThread[] = rows.slice(0, 20).map((r) => ({
    thread: r.thread,
    latest: Number(r.latest),
    at: r.last_at,
    count: Number(r.total),
    title: snapshot(d, r).prompt.slice(0, 100),
  }));
  return { more: rows.length > 20, threads };
}

// In-editor text commands never go to a model. Accept only an enumerated
// response, not client-authored assistant output or arbitrary action payloads.
const captions: Record<AssistantStep, string> = {
  help: "แก้ข้อมูลในร่างนี้ได้โดยตรง จากนั้นเลือกตรวจร่างหรือบันทึกร่างไว้ทำต่อ การเผยแพร่ต้องกดยืนยันเอง",
  review: "ตรวจรายละเอียดแล้วกดปุ่มยืนยันเพื่อดำเนินการ",
  edit: "เปิดร่างให้แก้ไขแล้ว",
  revise: "ปรับข้อมูลในร่างแล้ว ตรวจรายละเอียดก่อนยืนยัน",
  chat: "ผู้ช่วยไม่พิมพ์หรือตอบแชตแทนเจ้าหน้าที่",
  wrongCohort: "เลขรุ่นไม่ตรงกับร่างที่เปิดอยู่ กรุณาตรวจรุ่นอีกครั้ง",
  unsaved: "แก้ข้อมูลในแบบร่าง หรือบันทึกร่างก่อนถามเรื่องใหม่",
  proposal: "แก้รายละเอียดในร่าง หรือพิมพ์ “เผยแพร่” เพื่อเตรียมตรวจผู้รับ",
};
export async function assistantFollowUp(c: Ctx, p: Input) {
  const kind = p.id("kind");
  const proposal = kind === "event" || kind === "attendance";
  check(proposal ? draftOptions(c.a)[kind] : canPlan(c.a, kind as WorkKind));
  const step = p.one("step", Object.keys(captions) as AssistantStep[]);
  const title = proposal
    ? kind === "event"
      ? "ร่างกิจกรรม"
      : "ร่างเช็กชื่อ"
    : workForms[kind as WorkKind].title;
  let detail = "";
  if (
    (kind === "course.update" || kind === "course.create") &&
    (step === "review" || step === "revise") &&
    p.has("course")
  ) {
    const fields = new Input(p.raw.course);
    detail = describeDraft(
      Object.fromEntries(
        ["course", "label", "number", "capacity", "starts", "ends"].map(
          (key) => [key, fields.text(key, 400, true)],
        ),
      ),
    );
  }
  return appendTurn(c, p.id("thread", true), {
    prompt: p.text("prompt", 2000),
    answer: {
      title,
      summary: [captions[step], detail].filter(Boolean).join("\n"),
      items: [],
    },
  });
}
