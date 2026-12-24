import { officialTopics } from "./rooms.js";
import { staffRequest, waitingChatQuestion } from "./assistant-requests.js";
import type {
  AssistantResult,
  OfficeContext,
  OfficeData,
  PageKey,
} from "@c2t/types/office";
import { reviewConversation } from "./direct.js";
import { check, type Ctx } from "./facts.js";

const catalog = {
  official_topics: "หัวข้อในห้องทางการ",
  crm_summary: "สรุปงานดูแลสมาชิก",
  my_tasks: "งานที่ต้องทำก่อน",
  team_workload: "ภาระงานของทีม",
  open_cases: "เคสบริการที่ยังเปิด",
  next_events: "กิจกรรมถัดไป",
  attendance: "การเข้าเรียนแต่ละครั้ง",
  survey_responses: "ผลตอบแบบสำรวจ",
  chat_waiting: "แชตที่รอทีมตอบ",
  active_deals: "ดีลที่ต้องติดตาม",
  grades: "สรุปผลคะแนน",
  staff: "บัญชีเจ้าหน้าที่",
  chat_summary: "สรุปแชตที่เลือก",
  my_scope: "สิทธิ์ของฉัน",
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
  if (can("report") && ["X", "L", "V", "P", "D"].includes(a.role))
    names.push("survey_responses");
  if (can("chats") && a.actions.includes("chat.send"))
    names.push("chat_waiting");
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
  }
  if (["X", "L"].includes(a.role)) names.push("official_topics");
  if (can("needs")) names.push("crm_summary");
  names.push("my_scope");
  return names.map((name) => ({ name, title: catalog[name] }));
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
// Match the subject before modifiers like today or overdue. A fuzzy match on
// common Thai syllables can silently fetch a completely unrelated dataset.
function match(text: string): Action | undefined {
  if (/ห้องทางการ|หัวข้อแชต|official topics/i.test(text)) return "official_topics";
  if (/CRM|สรุปงานดูแล|สรุปคำขอ/i.test(text)) return "crm_summary";
  if (waitingChatQuestion(text)) return "chat_waiting";
  if (/เคส|คำขอบริการ|รอความช่วยเหลือ|helpdesk|tickets?|\bcases?\b/i.test(text))
    return "open_cases";
  if (/แบบสำรวจ|แบบสอบถาม|ประเมินกิจกรรม|survey|feedback/i.test(text))
    return "survey_responses";
  if (/ดีล|ธุรกิจ|ข้อตกลง|\bbd\b|deals?/i.test(text)) return "active_deals";
  if (/คะแนน|เกรด|ผลการเรียน|grades?|scores?/i.test(text)) return "grades";
  if (
    /เข้าเรียน|มาเรียน|ขาดเรียน|มา.?กี่คน|คนเข้าร่วม|เข้าร่วม.*กี่|เช็?[คก]ชื่อ|attendance/i.test(
      text,
    )
  )
    return "attendance";
  if (
    /กิจกรรม|คาบเรียน|ตาราง|มีเรียน|เรียนที่ไหน|เรียน.*กี่โมง|นัดต่อไป|นัดถัดไป|เรียนครั้ง|events?|schedule/i.test(
      text,
    )
  )
    return "next_events";
  if (
    /ทีม.*(?:งาน|RM|เกินนัด)|(?:งาน|RM|เกินนัด).*ทีม|มอบหมาย|ใครมีงาน|ใครว่าง|team|workload/i.test(
      text,
    )
  )
    return "team_workload";
  if (
    /งานค้าง|งานเปิด|งาน.*(?:ฉัน|ผม|ทำ|ก่อน|เกิน|ค้าง|วันนี้)|ตามใคร|ติดตาม|โทรหาใคร|คิวงาน|เกิน(?:นัด|กำหนด)|overdue|tasks?/i.test(
      text,
    )
  )
    return "my_tasks";
  if (/บัญชี|เจ้าหน้าที่|staff|accounts?/i.test(text)) return "staff";
  if (/ทำอะไรได้|สิทธิ์|หน้าที่|permissions?|access/i.test(text)) return "my_scope";
}
function bangkokDay(iso: string, offset = 0) {
  return new Date(Date.parse(iso) + (offset * 24 + 7) * 3_600_000)
    .toISOString()
    .slice(0, 10);
}
function rate(count: number, base: number) {
  return base ? " (" + ((count * 100) / base).toFixed(1) + "%)" : "";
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
  if (tool === "ask_workspace" && input.question) {
    const request = staffRequest(input.question, d);
    if (request) return request;
  }
  const question = tool === "ask_workspace" ? (input.question ?? "") : "";
  const action = tool === "ask_workspace" ? match(question) : tool;
  const roomAction = action === "chat_summary";
  if (
    !action ||
    !available.some((t) => t.name === action) ||
    (roomAction && tool === "ask_workspace")
  ) {
    return {
      title: "เลือกคำสั่งที่ใช้ได้",
      summary:
        action === "team_workload"
          ? "ไม่มีสิทธิ์ดูยอดรวมของทีม เลือกดูงานที่ได้รับมอบหมายในรุ่นนี้"
          : action
            ? "คุณไม่มีสิทธิ์ดูข้อมูลหัวข้อนี้ในรุ่นที่เลือก"
            : a.actions.includes("plan.save")
              ? "เปิดเมนูสร้างร่างเพื่อค้นหางานตามสิทธิ์ หรือระบุสิ่งที่จะทำ เช่น ร่าง" +
                (a.role === "B"
                  ? "ผลดีล"
                  : a.role === "R"
                    ? "บันทึก CRM"
                    : a.role === "X"
                      ? "หลักสูตร C2T รุ่นที่ " + d.cohort.number
                      : "งานที่ต้องการ")
              : "ลองถามเรื่อง " +
                available
                  .slice(0, 3)
                  .map((t) => t.title)
                  .join(" หรือ "),
      localOnly: !!action,
      items: [],
    };
  }
  const title = catalog[action];
  const summary = (
    text: string,
    items: AssistantResult["items"] = [],
  ): AssistantResult => ({
    title,
    layout:
      action === "attendance" || action === "survey_responses"
        ? "comparison"
        : action === "next_events"
          ? "schedule"
          : [
                "chat_waiting",
                "open_cases",
                "my_tasks",
                "team_workload",
                "active_deals",
              ].includes(action)
            ? "queue"
            : "notes",
    summary: text,
    items:
      action === "attendance" || action === "survey_responses"
        ? items
        : items.slice(0, 6),
  });
  if (action === "official_topics" || action === "crm_summary")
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
  if (action === "official_topics") {
    const labels = await officialTopics(c);
    return {
      ...summary(
        !labels
          ? "Root เปิดสรุปได้หลังแจ้งสมาชิกในรุ่นแล้ว"
          : labels.length
            ? "สรุปจากคำที่สมาชิกอย่างน้อย 3 คนกล่าวถึงในห้องรุ่นและกลุ่มทางการหลังแจ้งสมาชิก โปรดตรวจสอบก่อนใช้"
            : "ยังไม่มีหัวข้อที่สมาชิกอย่างน้อย 3 คนกล่าวถึง",
        (labels ?? []).map((label) => ({ label, detail: "หัวข้อที่พบร่วมกัน" })),
      ),
      localOnly: true,
    };
  }
  if (action === "crm_summary") {
    const waiting = d.needs.filter((n) => n.callback && n.status === "pending");
    const ready = d.needs.filter((n) => n.status === "ready" && n.consent);
    return {
      ...summary(
        "จาก CRM · ขอให้ติดต่อกลับ " +
          waiting.length +
          " เรื่อง · อนุญาตแล้วรอส่ง " +
          ready.length +
          " เรื่อง ตรวจสอบก่อนติดตาม",
        [...waiting, ...ready].map((n) => ({
          label: n.subject,
          detail: n.status === "ready" ? "อนุญาตแล้ว" : "รอติดต่อกลับ",
          view: "needs" as const,
          id: n.id,
        })),
      ),
      localOnly: true,
    };
  }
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
  const lateOnly = /เกินนัด|เกินกำหนด|เลยกำหนด|เลยนัด|overdue/i.test(question);
  const day = /พรุ่งนี้|tomorrow/i.test(question)
    ? 1
    : /วันนี้|today/i.test(question)
      ? 0
      : undefined;
  const when = day === 1 ? "พรุ่งนี้ " : day === 0 ? "วันนี้ " : "";
  const sameDay = (iso: string) =>
    day === undefined || bangkokDay(iso) === bangkokDay(d.now, day);
  switch (action) {
    case "my_tasks":
    case "team_workload": {
      const open = d.tasks
        .filter(
          (t) =>
            !["done", "cancelled"].includes(t.state) &&
            (action === "team_workload" || t.mine) &&
            sameDay(t.due),
        )
        .sort((x, y) => x.due.localeCompare(y.due));
      const overdue = open.filter((t) => t.due < d.now);
      const text =
        when +
        "งานเปิด " +
        open.length +
        " งาน · เกินนัด " +
        overdue.length +
        " งาน";
      const selected = lateOnly ? overdue : open;
      if (action === "team_workload") {
        const totals = new Map<
          string,
          { label: string; count: number; late: number }
        >();
        for (const task of selected) {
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
        selected.map((t) => ({
          label: t.name,
          detail:
            t.subject +
            " · " +
            date(t.due) +
            (t.state === "pending" ? " · รอรับงาน" : ""),
          view: "tasks",
          id: t.id,
        })),
      );
    }
    case "open_cases": {
      const urgent = /เร่งด่วน|ด่วน|urgent/i.test(question);
      const rows = d.cases
        .filter(
          (t) =>
            t.state !== "resolved" &&
            (!urgent || t.priority === "high") &&
            (!lateOnly || (!!t.due && t.due < d.now)) &&
            (day === undefined || (!!t.due && sameDay(t.due))),
        )
        .sort((x, y) => (x.due || "z").localeCompare(y.due || "z"));
      return summary(
        when +
          "เคส" +
          (urgent ? "เร่งด่วน" : "") +
          (lateOnly ? "เกินกำหนด" : "ที่ยังเปิดอยู่") +
          " " +
          rows.length +
          " เคส",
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
        .filter(
          (t) => t.state === "published" && t.ends > d.now && sameDay(t.starts),
        )
        .sort((x, y) => x.starts.localeCompare(y.starts));
      return summary(
        when +
          "กำลังจัดและกำลังจะมาถึง " +
          rows.length +
          " กิจกรรม" +
          (rows.length
            ? " · นัดแรก " + date(rows[0]!.starts) + " น. (เวลาไทย)"
            : ""),
        rows.map((t) => ({
          label: t.title,
          detail: date(t.starts) + " · " + t.venue,
          view: "schedule",
          id: t.id,
        })),
      );
    }
    case "chat_waiting": {
      // Queue metadata only. Opening a transcript remains a separate audited action.
      const threads = (d.chat?.threads ?? [])
        .filter((t) => t.kind === "direct" && t.awaiting)
        .sort((x, y) =>
          (x.waitingSince || "z").localeCompare(y.waitingSince || "z"),
        );
      return summary(
        "รอทีมตอบ " +
          threads.length +
          " ห้อง" +
          (threads.length ? " · เรียงจากรอนานที่สุด" : ""),
        threads.map((t) => ({
          label: t.name,
          detail: [
            t.waitingSince && "รอตั้งแต่ " + date(t.waitingSince),
            t.subtitle,
          ]
            .filter(Boolean)
            .join(" · "),
          view: "chats",
          tab: "waiting",
          id: t.id,
        })),
      );
    }
    case "survey_responses": {
      const lessons = new Map(d.insights?.lessons.map((e) => [e.id, e.title]));
      const rounds = (d.insights?.responses ?? [])
        .filter((p) => lessons.has(p.event))
        .sort((x, y) => y.until.localeCompare(x.until));
      const closed = rounds.filter((p) => p.state === "closed");
      const open = rounds.filter((p) => p.state === "open");
      const closedOnly = /ปิดแล้ว|ปิดรับแล้ว|ที่ปิด|closed/i.test(question);
      const openOnly = /เปิดรับ|ยังเปิด|ที่เปิดอยู่|open/i.test(question);
      const visible =
        closedOnly === openOnly ? rounds : closedOnly ? closed : open;
      const aggregate = (state: string, entries: typeof rounds) => {
        if (!entries.length) return "ยังไม่มีรอบที่" + state;
        const completed = entries.reduce((sum, p) => sum + p.completed, 0);
        const sent = entries.reduce((sum, p) => sum + p.sent, 0);
        return (
          state +
          " " +
          entries.length +
          " รอบ · ตอบ " +
          completed +
          " จาก " +
          sent +
          " สิทธิ์" +
          rate(completed, sent)
        );
      };
      return summary(
        visible === open
          ? aggregate("เปิดรับ", open)
          : aggregate("ปิดแล้ว", closed) +
              (visible === rounds && open.length
                ? " · ยังเปิดรับ " + open.length + " รอบ"
                : ""),
        visible.map((p) => ({
          label: p.title.includes(lessons.get(p.event)!)
            ? p.title
            : p.title + " · " + lessons.get(p.event),
          metric:
            p.sent > 0 ? { value: p.completed, total: p.sent } : undefined,
          detail:
            (p.state === "closed"
              ? "ปิดแล้ว"
              : p.state === "open"
                ? "เปิดรับ"
                : "พักรับ") +
            " · ตอบ " +
            p.completed +
            " จาก " +
            p.sent +
            " สิทธิ์" +
            rate(p.completed, p.sent),
          ...(a.pages.includes("surveys")
            ? { view: "surveys" as const, id: p.id }
            : { view: "report" as const, tab: "surveys" }),
        })),
      );
    }
    case "attendance": {
      const rows = (d.insights?.lessons || [])
        .filter((t) => t.state === "closed")
        .sort((x, y) => y.starts.localeCompare(x.starts));
      const required = rows.filter((t) => t.required);
      const mandatoryOnly = /คาบบังคับ|เฉพาะ.*บังคับ|mandatory|required/i.test(
        question,
      );
      const visible = mandatoryOnly ? required : rows;
      const present = required.reduce((sum, t) => sum + t.present, 0);
      const eligible = required.reduce((sum, t) => sum + t.eligible, 0);
      return summary(
        "ปิดเช็กชื่อและตรวจครบ " +
          visible.length +
          " รอบ" +
          (required.length
            ? " · คาบบังคับมาเรียน " +
              present +
              " จาก " +
              eligible +
              " ครั้ง" +
              rate(present, eligible)
            : ""),
        visible.map((t) => ({
          label: t.title,
          detail:
            "มาจริง " +
            t.present +
            " จาก " +
            t.eligible +
            " คน" +
            rate(t.present, t.eligible) +
            (t.required ? " · บังคับ" : " · สมัครใจ"),
          view: "report",
          metric:
            t.eligible > 0
              ? { value: t.present, total: t.eligible }
              : undefined,
          tab: "events",
          event: a.pages.includes("members") ? t.id : undefined,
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

// Only the aggregate generated for this question may leave the workspace.
// Do not run other tools, log extra reads, or include row details and identifiers.
export function assistantTotals(
  result: AssistantResult,
): Record<string, string> {
  if (
    result.localOnly ||
    result.title === catalog.my_scope ||
    result.title === catalog.chat_summary ||
    !Object.values(catalog).some((t) => t === result.title)
  )
    return {};
  const totals: Record<string, string> = { [result.title]: result.summary };
  if (result.layout === "comparison")
    result.items.slice(0, 24).forEach(({ metric, detail }, index) => {
      // These two tools build detail from fixed status labels and numbers only.
      if (metric) totals["แถวที่ " + (index + 1)] = detail;
    });
  return totals;
}
