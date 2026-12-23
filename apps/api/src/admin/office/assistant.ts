import type {
  AssistantResult,
  OfficeContext,
  OfficeData,
  PageKey,
} from "@c2t/types/office";
import { reviewConversation } from "./direct.js";
import { check, type Ctx } from "./facts.js";

const catalog = {
  my_tasks: [
    "งานที่ต้องทำก่อน",
    "งานค้าง ติดตาม ใครเกินนัด งานของฉัน โทรหาใคร วันนี้ คิวงาน overdue tasks",
  ],
  team_workload: [
    "ภาระงานของทีม",
    "งานทีม ใครมีงานเยอะ ใครว่าง งานของ RM ทั้งทีม มอบหมาย team workload",
  ],
  open_cases: [
    "เคสบริการที่ยังเปิด",
    "เคสค้าง ใครรอความช่วยเหลือ helpdesk tickets cases",
  ],
  next_events: [
    "กิจกรรมถัดไป",
    "ตารางเรียน นัดต่อไป เรียนที่ไหน เมื่อไร กี่โมง events schedule",
  ],
  attendance: ["การเข้าเรียนแต่ละครั้ง", "มาเรียน กี่คน เข้าร่วม ขาดเรียน attendance"],
  active_deals: ["ดีลที่ต้องติดตาม", "ธุรกิจ ข้อตกลง ส่งต่อ BD deals"],
  grades: ["สรุปผลคะแนน", "เกรด คะแนน ผลการเรียน grades scores"],
  staff: ["บัญชีเจ้าหน้าที่", "เจ้าหน้าที่ ระบบ บัญชีผู้ใช้ staff accounts"],
  chat_summary: ["สรุปแชตที่เลือก", "สรุปแชต คุยเรื่องอะไร conversation summary"],
  reply_draft: ["ร่างคำตอบให้สมาชิก", "ช่วยตอบแชต เขียนข้อความ draft reply"],
  my_scope: ["สิทธิ์ของฉัน", "ทำอะไรได้บ้าง หน้าที่ สิทธิ์ permissions access"],
} as const;
export type Action = keyof typeof catalog;
export type Tool = "ask_workspace" | Action;
export function toolsFor(a: OfficeContext) {
  const can = (page: PageKey) => a.pages.includes(page);
  const names: Action[] = [];
  if (a.role === "M") return [];
  if (can("tasks")) {
    names.push("my_tasks");
    if (["X", "L", "H"].includes(a.role)) names.push("team_workload");
  }
  if (can("cases")) names.push("open_cases");
  if (can("schedule")) names.push("next_events");
  if (can("report") && ["X", "H", "L", "V", "P", "D"].includes(a.role))
    names.push("attendance");
  if (can("deals") && ["X", "B", "Y"].includes(a.role))
    names.push("active_deals");
  if (can("scores")) names.push("grades");
  if (can("staff")) names.push("staff");
  if (
    can("chats") &&
    ((a.role === "X" && a.actions.includes("chat.inspect")) ||
      (a.role === "R" && a.actions.includes("chat.read")))
  ) {
    names.push("chat_summary");
    if (a.role === "R" && a.actions.includes("chat.send"))
      names.push("reply_draft");
  }
  names.push("my_scope");
  return names.map((name) => ({ name, title: catalog[name][0] }));
}
const date = (s: string) =>
  new Date(s).toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const compact = (s: string) => s.replace(/\s+/gu, " ").trim().slice(0, 220);
// Nearest prompt by character n-grams works with unsegmented Thai. It never
// selects an inspection tool from free text. Chat inspection needs a direct action.
function match(question: string) {
  function features(text: string) {
    const s = text.toLowerCase().replace(/\s/g, "");
    const all = new Set<string>();
    for (let i = 0; i < s.length - 1; i++)
      for (const n of [2, 3, 4])
        if (i + n <= s.length) all.add(s.slice(i, i + n));
    return all;
  }
  const input = features(question);
  const best = (Object.keys(catalog) as Action[])
    .map((name) => {
      const grams = features(catalog[name].join(" "));
      let score = 0;
      for (const g of input) if (grams.has(g)) score += g.length - 1;
      return { name, score };
    })
    .sort((a, b) => b.score - a.score)[0];
  return best && best.score >= 3 ? best.name : undefined;
}

export async function assist(
  c: Ctx,
  d: OfficeData,
  tool: Tool,
  input: { question?: string; room?: string },
): Promise<AssistantResult> {
  const a = c.a;
  const available = toolsFor(a);
  check(available.length);
  const action = tool === "ask_workspace" ? match(input.question || "") : tool;
  const roomAction = action === "chat_summary" || action === "reply_draft";
  if (
    !action ||
    !available.some((t) => t.name === action) ||
    (roomAction && tool === "ask_workspace")
  ) {
    return {
      title: "เลือกคำสั่งที่ใช้ได้",
      summary: roomAction
        ? "เปิดแชตสมาชิกแล้วเลือกคำสั่งในห้องที่ต้องการโดยตรง"
        : "ลองถามตามหัวข้อด้านบน ผู้ช่วยเข้าถึงได้เฉพาะงานที่คุณมีสิทธิ์ในรุ่นนี้",
      items: [],
    };
  }
  const title = catalog[action][0];
  const summary = (
    text: string,
    items: AssistantResult["items"] = [],
  ): AssistantResult => ({ title, summary: text, items: items.slice(0, 6) });
  if (roomAction) {
    const t = d.chat?.threads.find(
      (r) => r.id === input.room && r.kind === "direct",
    );
    check(t?.person && (a.role === "X" || !t.restricted));
    const posts =
      a.role === "X"
        ? (
            await reviewConversation(
              c,
              t.person,
              undefined,
              "assistant.inspect",
            )
          ).posts
        : t.posts;
    const recent = posts.filter((m) => !m.system && m.text.trim()).slice(-12);
    if (!recent.length) return summary("ยังไม่มีข้อความให้สรุปในห้องนี้");
    const last = recent.at(-1)!;
    const member = recent.filter((m) => !m.staff).at(-1);
    const staff = recent.filter((m) => m.staff).at(-1);
    const replies = recent.slice(staff ? recent.indexOf(staff) + 1 : 0);
    const selection =
      staff && replies.length
        ? [staff, ...replies.slice(-5)]
        : recent.slice(-6);
    const topics = [
      [/สถานที่|แผนที่|เดินทาง|ที่ไหน|地址|地图|location|venue/i, "สถานที่และการเดินทาง"],
      [/คะแนน|เช็กชื่อ|เช็คชื่อ|成绩|attendance|score/i, "การเข้าเรียนและคะแนน"],
      [/นัด|เวลา|กี่โมง|กำหนดการ|เมื่อไหร่|时间|几点|schedule|time/i, "กำหนดการ"],
      [/โทรกลับ|回电|call back/i, "ขอให้โทรกลับ"],
    ] as const;
    const subjects = topics
      .filter(([pattern]) => replies.some((m) => pattern.test(m.text)))
      .map(([, label]) => label);
    const result = summary(
      t.name +
        " · " +
        (t.awaiting
          ? "รอทีมตอบ"
          : last.staff
            ? "ทีมตอบล่าสุดแล้ว"
            : "สมาชิกส่งข้อความล่าสุด") +
        (subjects.length
          ? "\nเรื่องที่สมาชิกถามล่าสุด · " + subjects.join(" และ ")
          : ""),
      selection.map((m) => ({
        label: m.name + " · " + date(m.at),
        detail: compact(m.text),
      })),
    );
    result.method = "extractive";
    if (action === "reply_draft" && member && !t.readOnly && !last.staff) {
      result.basedOn = posts.at(-1)?.id;
      const topic =
        subjects.filter((s) => s !== "ขอให้โทรกลับ").join("และ") || "ที่แจ้งมา";
      result.draft = /[一-鿿]/u.test(member.text)
        ? "您好，感谢您的消息。请稍候，我会先为您核实相关信息。"
        : /[a-z]{3}/i.test(member.text) && !/[ก-๙]/.test(member.text)
          ? "Thank you for your message. Let me check the details for you."
          : "ขอบคุณที่แจ้งนะคะ ขอเวลาตรวจสอบเรื่อง" + topic + " ให้ก่อนนะคะ";
    } else if (action === "reply_draft")
      result.summary += "\nไม่มีคำถามใหม่ให้ร่างคำตอบ";
    return result;
  }
  await c.tx.staffAction.create({
    data: {
      administratorId: a.id,
      cohortId: c.cohort,
      grantId: a.grant,
      action: "assistant." + action,
      entityId: c.cohort,
      permission: a.role,
      reason: title,
    },
  });
  switch (action) {
    case "my_tasks":
    case "team_workload": {
      const open = d.tasks
        .filter(
          (t) =>
            !["done", "cancelled"].includes(t.state) &&
            (action === "team_workload" || t.mine),
        )
        .sort((x, y) => x.due.localeCompare(y.due));
      const overdue = open.filter((t) => t.due < d.now);
      const text =
        "งานเปิด " + open.length + " งาน · เกินนัด " + overdue.length + " งาน";
      if (action === "team_workload") {
        const totals = new Map<
          string,
          { label: string; count: number; late: number }
        >();
        for (const task of open) {
          const key = task.owner || "unassigned";
          const row = totals.get(key) ?? {
            label: task.assignee || "รอมอบหมาย",
            count: 0,
            late: 0,
          };
          row.count++;
          if (task.due < d.now) row.late++;
          totals.set(key, row);
        }
        return summary(
          text,
          [...totals.values()]
            .sort((u, v) => v.late - u.late || v.count - u.count)
            .map((r) => ({
              label: r.label,
              detail: r.count + " งาน · เกินนัด " + r.late + " งาน",
              view: "tasks",
            })),
        );
      }
      return summary(
        text,
        open.map((t) => ({
          label: t.name,
          detail: t.subject + " · " + date(t.due),
          view: "tasks",
          id: t.id,
        })),
      );
    }
    case "open_cases": {
      const rows = d.cases
        .filter((t) => t.state !== "resolved")
        .sort((x, y) => (x.due || "z").localeCompare(y.due || "z"));
      return summary(
        "ยังเปิดอยู่ " + rows.length + " เคส",
        rows.map((t) => ({
          label: t.ref + " · " + t.subject,
          detail:
            (t.ownerName || "ยังไม่มีเจ้าของ") + (t.due ? " · " + date(t.due) : ""),
          view: "cases",
          id: t.id,
        })),
      );
    }
    case "next_events": {
      const rows = d.meetings
        .filter((t) => t.state === "published" && t.ends > d.now)
        .sort((x, y) => x.starts.localeCompare(y.starts));
      return summary(
        "กำลังจัดและกำลังจะมาถึง " + rows.length + " กิจกรรม",
        rows.map((t) => ({
          label: t.title,
          detail: date(t.starts) + " · " + t.venue,
          view: "schedule",
          id: t.id,
        })),
      );
    }
    case "attendance": {
      const rows = (d.insights?.lessons || [])
        .filter((t) => t.state === "closed")
        .sort((x, y) => y.starts.localeCompare(x.starts));
      return summary(
        "ปิดเช็กชื่อแล้ว " + rows.length + " รอบ",
        rows.map((t) => ({
          label: t.title,
          detail: "มาจริง " + t.present + " จาก " + t.eligible + " คน",
          view: "report",
        })),
      );
    }
    case "active_deals": {
      const rows = d.deals.filter(
        (t) => !["won", "lost", "withdrawn", "closed"].includes(t.stage),
      );
      return summary(
        "มี " + rows.length + " ดีลที่ยังเปิดอยู่",
        rows.map((t) => ({
          label: t.topic,
          detail: t.next || "รอระบุขั้นตอนต่อไป",
          view: "deals",
          id: t.id,
        })),
      );
    }
    case "grades":
      return summary("เห็นคะแนนรายบุคคล " + d.marks.length + " รายการ", [
        {
          label: "เปิดหน้าคะแนน",
          detail: "ตรวจตามกิจกรรมที่ได้รับสิทธิ์",
          view: "scores",
        },
      ]);
    case "staff":
      return summary("เห็นบัญชีเจ้าหน้าที่ " + d.accounts.length + " บัญชี", [
        { label: "ดูบัญชีเจ้าหน้าที่", detail: "ตรวจสอบสิทธิ์และสถานะ", view: "staff" },
      ]);
    case "my_scope":
      return summary(a.title + " · " + a.description);
  }
}

// Only aggregate counts leave the workspace. Exclude names, task subjects, chats,
// CRM notes, room IDs and navigation targets, even for a root admin.
export async function assistantTotals(c: Ctx, d: OfficeData) {
  const totals: Record<string, string> = {};
  for (const { name } of toolsFor(c.a)) {
    switch (name) {
      case "my_tasks":
      case "team_workload":
      case "open_cases":
      case "next_events":
      case "attendance":
      case "active_deals":
      case "grades":
      case "staff": {
        const row = await assist(c, d, name, {});
        totals[row.title] =
          name === "attendance"
            ? [row.summary, ...row.items.map((i) => i.detail)].join(" · ")
            : row.summary;
      }
    }
  }
  return totals;
}
