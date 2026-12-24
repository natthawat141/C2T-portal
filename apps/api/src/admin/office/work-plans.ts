import { z } from "zod";
import {
  canPlan,
  recordedConsent,
  teamTask,
  workForms,
  type SavedWork,
  type WorkKind,
  type WorkValues,
} from "@c2t/types/office-plans";
import type { OfficeData } from "@c2t/types/office";
import {
  assert,
  check,
  found,
  fresh,
  meta,
  now,
  uid,
  type Ctx,
} from "./facts.js";
import { Input } from "./input.js";

const bucket = "privateWork";
type Private = SavedWork & {
  author: string;
  grant: string;
  targetVersion?: number;
};
const valueSchema = z.record(
  z.string(),
  z.union([z.string().max(4000), z.array(z.string().max(150)).max(1000)]),
);
function belongs(c: Ctx, r: Private) {
  return r.author === c.a.id && r.grant === c.a.grant;
}
// A private proposal must disappear with access to any of its subjects.
// No member, recipient or deal details are copied into a shared draft list.
export function visible(d: OfficeData, kind: WorkKind, v: WorkValues) {
  if (!canPlan(d.context, kind)) return false;
  const people = new Set(d.people.map((m) => m.id));
  return (
    (!v.person || people.has(String(v.person))) &&
    (!v.ids || (Array.isArray(v.ids) && v.ids.every((id) => people.has(id)))) &&
    (!v.deal || d.deals.some((x) => x.id === v.deal)) &&
    (!v.task ||
      d.tasks.some(
        (x) => x.id === v.task && (teamTask(kind) || x.mine || x.offeredToMe),
      )) &&
    (!v.poll || d.surveys.some((x) => x.id === v.poll && !x.legacy)) &&
    (!v.need || d.needs.some((x) => x.id === v.need)) &&
    (!v.event || d.meetings.some((x) => x.id === v.event)) &&
    (!v.owner || d.staff.some((x) => x.id === v.owner && x.role === "R")) &&
    (!v.bd || d.staff.some((x) => x.account === v.bd && x.role === "B")) &&
    (!v.group || d.teams.some((x) => x.id === v.group)) &&
    (!v.owners ||
      (Array.isArray(v.owners) &&
        v.owners.every((id) =>
          d.staff.some((x) => x.id === id && ["R", "C"].includes(x.role)),
        )))
  );
}
function targetVersion(d: OfficeData, v: WorkValues) {
  if (v.poll) return d.surveys.find((x) => x.id === v.poll)?.version;
  if (v.deal) return d.deals.find((x) => x.id === v.deal)?.version;
  if (v.task) return d.tasks.find((x) => x.id === v.task)?.version;
  if (v.event) return d.meetings.find((x) => x.id === v.event)?.version;
  return undefined;
}
export function visiblePlans(c: Ctx, d: OfficeData): SavedWork[] {
  if (!d.context.actions.includes("plan.save")) return [];
  return c.f
    .list<Private>(bucket)
    .filter((r) => belongs(c, r) && visible(d, r.kind, r.values))
    .map(({ kind, id, revision, at, values }) => ({
      kind,
      id,
      revision,
      at,
      values,
    }))
    .sort((a, b) => b.at.localeCompare(a.at));
}
export function ownPlan(c: Ctx, p: Input) {
  const row = found(
    c.f.get<Private>(bucket, p.id("draftId")),
    "ไม่มีร่างนี้แล้ว กรุณาเปิดรายการล่าสุด",
  );
  check(belongs(c, row));
  fresh(
    row.revision === p.num("revision", 1, 1e9),
    "มีการแก้ร่างแล้ว โปรดเปิดฉบับล่าสุด",
  );
  return row;
}

export function storePlan(c: Ctx, d: OfficeData, action: string, p: Input) {
  const before = p.has("draftId") ? ownPlan(c, p) : undefined;
  if (action === "plan.discard") {
    assert(before, "เลือกร่างที่จะทิ้ง");
    c.f.remove(bucket, before.id);
    return { id: before.id, message: "ทิ้งร่างส่วนตัวแล้ว" };
  }
  check(action === "plan.save");
  const kind = p.id("kind") as WorkKind;
  check(canPlan(d.context, kind) && (!before || before.kind === kind));
  const parsed = valueSchema.safeParse(p.raw.values);
  assert(
    parsed.success && JSON.stringify(parsed.data).length < 80000,
    "ตรวจข้อมูลในร่างอีกครั้ง",
  );
  const values = parsed.data;
  for (const [k, v] of Object.entries(values)) {
    check(workForms[kind].keys.includes(k));
    assert(
      Array.isArray(v) === ["ids", "owners"].includes(k),
      "ตรวจตัวเลือกในร่าง",
    );
    if (Array.isArray(v))
      assert(new Set(v).size === v.length, "พบรายการซ้ำในร่าง");
  }
  check(visible(d, kind, values));
  const id = before?.id ?? uid();
  c.f.set<Private>(bucket, id, {
    id,
    kind,
    values,
    author: c.a.id,
    grant: c.a.grant,
    at: now(),
    revision: (before?.revision ?? 0) + 1,
    targetVersion: targetVersion(d, values),
  });
  return { id, message: "บันทึกร่างส่วนตัวแล้ว ยังไม่มีผลกับสมาชิก" };
}

// Called only by an authenticated normal action after the operator clicks
// confirm. Text, a model response and MCP requests never reach this path.
export function confirmedInput(
  c: Ctx,
  d: OfficeData,
  action: string,
  p: Input,
) {
  const r = ownPlan(c, p);
  check(p.bool("confirm") && action === r.kind && visible(d, r.kind, r.values));
  const v = r.values;
  fresh(
    targetVersion(d, v) === r.targetVersion,
    "รายการต้นทางเปลี่ยนแล้ว โปรดตรวจและบันทึกร่างอีกครั้ง",
  );
  const data = new Input(v);
  const ids = () => data.ids();
  const input = (body: object) => new Input(body);
  switch (r.kind) {
    case "course.update":
      check(meta(c.f).state !== "alumni", "เปิดรุ่นที่จบแล้วจากหน้าหลักสูตรก่อน");
      return input({ ...v, coordinator: meta(c.f).coordinator, state: "open" });
    case "course.create":
      return input({ ...v, copy: false, open: true });
    case "course.features":
      return input({ ...v, features: meta(c.f).features });
    case "member.add":
      return input({ people: [v] });
    case "member.edit":
      return input({ ...v, id: v.person });
    case "member.review":
      return input({ ids: ids(), status: "approved" });
    case "member.access":
      check(!!process.env.C2T_POSTGRES_URL);
      return input({ ...v, mode: "notified" });
    case "task.assign":
      return input({ ...v, source: "care" });
    case "task.remind":
    case "task.move":
    case "task.reopen":
    case "task.return":
    case "task.accept":
    case "task.close":
    case "task.progress":
    case "task.defer":
      return input({ ...v, id: v.task, revision: r.targetVersion });
    case "case.create":
      return input({ ...v, type: "private" });
    case "need.create":
      return input({ ...v, callback: true });
    case "need.update":
      return input({
        id: v.need,
        owner: v.bd,
        text: v.text,
        status: "consent",
      });
    case "need.refer": {
      const due = v.due ? { due: v.due } : {};
      if (recordedConsent(v)) {
        check(p.bool("confirmPermission"), "เจ้าหน้าที่ต้องยืนยันว่าสมาชิกให้สิทธิ์ก่อนส่งต่อ");
        return input({
          id: v.need,
          via: v.via,
          owner: v.bd,
          text: v.text,
          confirmed: true,
          ...due,
        });
      }
      return input({ id: v.need, ...due });
    }
    case "deal.work":
    case "deal.income":
    case "deal.more":
      return input({ ...v, id: v.deal, version: r.targetVersion });
    case "poll.remind":
      return input({ id: v.poll });
    case "poll.state":
      return input({
        id: v.poll,
        revision: r.targetVersion,
        status: data.one("state", ["open", "paused", "closed"]),
      });
    case "poll.save": {
      const lines = data
        .text("questions", 4000)
        .split(/\r?\n/)
        .map((t) => t.trim())
        .filter(Boolean);
      return input({
        ...v,
        questions: lines.map((title, i) => ({
          id: "q" + (i + 1),
          title,
          type: "text",
          required: i === 0,
        })),
      });
    }
    case "group.place":
      return input({
        moves: ids().map((person) => ({ person, group: data.id("group") })),
      });
    case "score.save":
      return input({
        event: v.event,
        rows: [
          {
            person: v.person,
            points: v.points,
            bonus: v.bonus || "0",
            reason: v.reason,
            assessor: v.assessor,
          },
        ],
      });
    case "score.prepare":
    case "score.publish":
      return input({
        event: v.event,
        rows: ids().map((person) => ({ person })),
      });
    case "staff.create":
      return input({
        contact: v.contact,
        name: v.name,
        ...(v.role ? { role: v.role } : {}),
      });
    case "event.change": {
      const e = found(d.meetings.find((x) => x.id === v.event));
      check(!e.shared && !e.mirror);
      return input({
        ...v,
        map: e.map,
        replyBy: e.replyBy,
        remindAt: e.remindAt,
      });
    }
    case "event.roster":
    case "event.finish":
    case "grade.certify":
    case "card.revoke":
    case "card.issue":
    case "certificate.issue":
    case "member.assign":
    case "member.note":
    case "notice.send":
    case "group.save":
    case "group.publish":
    case "attendance.mark":
    case "attendance.end":
    case "score.release":
      return data;
  }
}
export function consume(c: Ctx, p: Input) {
  c.f.remove(bucket, p.id("draftId"));
}
