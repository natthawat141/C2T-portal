import { bangkokDay, queuePeriod } from "./assistant-period.js";
import { activeDeal, assignedBoardJobs } from "@c2t/types/office-work";
import { officeBriefing } from "./assistant-briefing.js";
import { advice, providerReads } from "./assistant-context.js";
import { workForms } from "@c2t/types/office-plans";
import { networkResponse, networkFollowUp } from "./network-search.js";
import { networkQuestion } from "@c2t/types/network-search";
import {
  businessSummary,
  dailyQuestion,
  dealDetail,
  selectedDeal,
  here,
  invitations,
  invitationQuestion,
  type Screen,
} from "./assistant-screen.js";
import { officialTopics } from "./rooms.js";
import { staffRequest, waitingChatQuestion } from "./assistant-requests.js";
import type { AssistantResult, OfficeData } from "@c2t/types/office";
import { reviewConversation } from "./direct.js";
import { check, type Ctx } from "./facts.js";

import {
  catalog,
  toolsFor,
  capabilities,
  asksForGuide,
  followable,
  type Action,
  type Tool,
} from "./assistant-guide.js";
export { toolsFor, type Tool } from "./assistant-guide.js";
const date = (s: string) =>
  new Date(s).toLocaleString("th-TH", {
    timeZone: "Asia/Bangkok",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
const compact = (s: string) => s.replace(/\s+/gu, " ").trim().slice(0, 220);
// Board assignments are private to the participants. Only the recipient's
// open deadlines belong in a personal briefing, which stays local.
function boardDeadlines(
  d: OfficeData,
  period: string,
  earlier = false,
): AssistantResult | undefined {
  if (!d.team || !d.context.pages.includes("team")) return;
  const { when, matches } = queuePeriod(period, d.now, earlier);
  const jobs = assignedBoardJobs(d)
    .filter((job) => job.due && matches(job.due))
    .sort((a, b) => Date.parse(a.due!) - Date.parse(b.due!));
  if (!jobs.length) return;
  return {
    title: "งานที่ทีมมอบให้",
    summary: when + "งานที่ทีมมอบให้ " + jobs.length + " งาน",
    localOnly: true,
    items: jobs.slice(0, 3).map((job) => ({
      label: compact(job.text),
      detail: "กำหนดส่ง " + date(job.due!) + " น.",
      view: "team",
      tab: "board",
      filter: "mine",
      id: job.id,
    })),
  };
}

// Match the subject before modifiers like today or overdue. A fuzzy match on
// common Thai syllables can silently fetch a completely unrelated dataset.
function match(text: string): Action | undefined {
  if (/ห้องทางการ|หัวข้อแชต|official topics/i.test(text)) return "official_topics";
  if (invitationQuestion(text)) return "next_events";
  if (/CRM|สรุปงานดูแล|สรุปคำขอ/i.test(text)) return "crm_summary";
  if (waitingChatQuestion(text)) return "chat_waiting";
  if (/เคส|คำขอบริการ|รอความช่วยเหลือ|helpdesk|tickets?|\bcases?\b/i.test(text))
    return "open_cases";
  if (/แบบสำรวจ|แบบสอบถาม|ประเมินกิจกรรม|survey|feedback/i.test(text))
    return "survey_responses";
  if (networkQuestion(text) || networkFollowUp(text)) return "network_lookup";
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
    /ภาระงาน|ทีม.*(?:งาน|RM|เกินนัด)|(?:งาน|RM|เกินนัด).*ทีม|มอบหมาย|ใครมีงาน|ใครว่าง|team|workload/i.test(
      text,
    )
  )
    return "team_workload";
  if (
    /งานค้าง|งานเปิด|งาน.*(?:ฉัน|ผม|ทำ|ก่อน|เกิน|ค้าง|วันนี้)|ตามใคร|ติดตาม|โทรหาใคร|ทำอะไรก่อน|เริ่มงานไหน|อะไรที่ต้องทำ|คิวงาน|เกิน(?:นัด|กำหนด)|overdue|tasks?/i.test(
      text,
    )
  )
    return "my_tasks";
  if (/บัญชี|เจ้าหน้าที่|staff|accounts?/i.test(text)) return "staff";
  if (/ทำอะไรได้|สิทธิ์|หน้าที่|permissions?|access/i.test(text)) return "my_scope";
}
function rate(count: number, base: number) {
  return base ? " (" + ((count * 100) / base).toFixed(1) + "%)" : "";
}

// The UI displays at most six queue rows. Keep the full count on this
// server-side object only so the provider never has to parse display text.
const resultSize = new WeakMap<AssistantResult, number>();

export async function assist(
  c: Ctx,
  d: OfficeData,
  tool: Tool,
  input: {
    question?: string;
    beforeToday?: boolean;
    screen?: Screen;
    room?: string;
    previous?: Pick<AssistantResult, "topic" | "suggestDraft"> & {
      networkIds?: string[];
    };
  },
): Promise<AssistantResult> {
  const a = c.a;
  const available = toolsFor(a);
  check(available.length);
  const question = input.question ?? "";
  if (
    tool === "ask_workspace" &&
    /^(?:สวัสดี|หวัดดี|ดีครับ|ดีค่ะ|สมัสดี|hello|hi|你好)(?:ครับ|ค่า|ค่ะ|คับ|นะ|จ้า|คะ|ผม|แชต|ai|[!?.，。\s])*$/i.test(
      question,
    )
  )
    return {
      title: "",
      summary: "สวัสดีครับ วันนี้อยากให้ผมช่วยคิดหรือเตรียมงานเรื่องไหนครับ",
      items: [],
      conversation: true,
    };
  if (
    tool === "ask_workspace" &&
    /^(?:โอเค|ขอบคุณ(?:มาก)?|เยี่ยม|ได้เลย|ขอบใจ|รับทราบ|thanks?|ok)(?:นะ|ครับ|ค่ะ|มาก|จ้า|[.!?\s])*$/i.test(
      question,
    )
  )
    return {
      title: "",
      summary: "ยินดีครับ",
      items: [],
      conversation: true,
      localOnly: true,
    };
  const period = tool === "ask_workspace" && dailyQuestion(question);
  if (period && !(input.previous?.topic && followable(question))) {
    const scope = (
      ["my_tasks", "open_cases", "active_deals", "next_events"] as const
    ).filter(
      (name) =>
        available.some((t) => t.name === name) &&
        (name !== "active_deals" || a.role === "B"),
    );
    // A request for personal priorities should not mix in the service or
    // programme queues. Keep the ordered task links for this drill-down.
    if (
      scope.includes("my_tasks") &&
      /งาน.*(?:ทำก่อน|ทำเป็นอันดับแรก|ไหนก่อน)/.test(question.replace(/\s/g, ""))
    )
      return {
        ...(await assist(c, d, "my_tasks", { question: period })),
        localOnly: true,
      };
    const results: AssistantResult[] = [];
    const carried: AssistantResult[] = [];
    for (const name of scope) {
      const due = await assist(c, d, name, { question: period });
      if (due.items.length) results.push(due);
      const queue =
        name === "my_tasks"
          ? d.tasks
          : name === "active_deals"
            ? d.deals
            : name === "open_cases"
              ? d.cases
              : [];
      if (
        period === "วันนี้" &&
        queue.some((t) => t.due && bangkokDay(t.due) < bangkokDay(d.now))
      ) {
        const earlier = await assist(c, d, name, {
          question: period,
          beforeToday: true,
        });
        if (earlier.items.length) carried.push(earlier);
      }
    }
    const board = boardDeadlines(d, period);
    if (board) results.push(board);
    if (period === "วันนี้") {
      const previousJobs = boardDeadlines(d, period, true);
      if (previousJobs) carried.push(previousJobs);
    }
    const lines = (r: AssistantResult) =>
      [
        r.summary,
        ...r.items.slice(0, 3).map((i) => "• " + i.label + " · " + i.detail),
      ].join("\n");
    return {
      title: "ภาพรวม" + period,
      sources: scope,
      summary:
        !scope.length && !results.length && !carried.length
          ? "สิทธิ์นี้ยังไม่มีตารางหรืองานส่วนตัวให้ตรวจครับ"
          : [
              ...(results.length
                ? results.map(lines)
                : [period + "ยังไม่มีรายการถึงกำหนดในงานที่คุณดูได้ครับ"]),
              ...carried.map(lines),
            ].join("\n\n"),
      items: [...results, ...carried].flatMap((r) => r.items.slice(0, 3)),
      conversation: true,
      localOnly: true,
    };
  }
  if (tool === "ask_workspace") {
    const briefing = officeBriefing(d, question, input.screen);
    if (briefing) return briefing;
  }
  const previous = followable(question) ? input.previous : undefined;
  if (
    tool === "my_scope" ||
    (tool === "ask_workspace" &&
      asksForGuide(question) &&
      !/รุ่น\s*(?:ที่)?\s*\d|ลบ|ทัก|ส่งข้อความ|ตอบแช|เขียนแช|พิมพ์แช/i.test(question))
  )
    return capabilities(d);
  if (
    tool === "ask_workspace" &&
    !networkQuestion(question) &&
    !networkFollowUp(question) &&
    advice(question) &&
    !/แช็?[ทต]|ตอบแทน|ส่งข้อความ|CRM|สรุปห้อง|chat|reply|ลบ|เผยแพร่|อนุมัติ|รุ่น\s*(?:ที่)?\s*\d+/i.test(
      question,
    )
  ) {
    return {
      title: "ปรึกษาแผนงาน",
      summary:
        "การปรึกษาแผนต้องใช้โมเดลผ่าน OpenRouter ตอนนี้ยังค้นข้อมูลงานและเตรียมร่างจากข้อมูลที่ระบุได้ครับ",
      conversation: true,
      items: [],
    };
  }
  if (question && tool === "ask_workspace") {
    const suggested = previous?.suggestDraft;
    if (
      suggested &&
      /ทำเลย|เริ่มเลย|ทำให้หน่อย|ร่างเลย|จัดให้หน่อย/.test(question) &&
      capabilities(d).suggestDraft === suggested
    ) {
      return staffRequest("ร่าง " + workForms[suggested].title, d)!;
    }
    const request = staffRequest(question, d, input.screen);
    if (request) return request;
    if (
      /^(?:ช่วย|ขอ|รบกวน|\s)*(?:เปิดหน้า|เปิดดู|ไปหน้า|เปิด)\s*ดีล/.test(question) &&
      available.some((t) => t.name === "active_deals")
    ) {
      const deal = selectedDeal(question, d, input.screen);
      if (
        deal ||
        /^(?:ช่วย|ขอ|รบกวน|\s)*(?:เปิดหน้า|เปิดดู|ไปหน้า|เปิด)\s*ดีล(?:ธุรกิจ|ทั้งหมด|ให้หน่อย|หน่อย|ที|ครับ|ค่ะ|\s)*$/.test(
          question,
        )
      )
        return {
          localOnly: true,
          title: "",
          summary: "เลือกเปิดรายการได้เลยครับ",
          items: [
            {
              view: "deals",
              id: deal?.id,
              label: deal?.topic ?? "ดีลธุรกิจ",
              detail: deal?.name ?? "รายการที่คุณมีสิทธิ์ดู",
            },
          ],
        };
      return {
        localOnly: true,
        title: "",
        summary: "ยังระบุดีลเดียวไม่ได้ครับ ลองบอกชื่อดีลหรือชื่อสมาชิกอีกครั้ง",
        items: [],
        conversation: true,
      };
    }
    const business = businessSummary(d, question);
    if (business) return business;
    if (
      available.some((t) => t.name === "active_deals") &&
      (/ดีล|deal/i.test(question) ||
        (here.test(question) && input.screen?.view === "deals"))
    ) {
      const detail = dealDetail(question, d, input.screen);
      if (detail) return detail;
    }
  }
  const last = previous?.topic;
  const repeat =
    last &&
    ((["my_tasks", "team_workload", "open_cases", "active_deals"].includes(
      last,
    ) &&
      /วันนี้|พรุ่งนี้|เกิน|เลยนัด|เลยกำหนด|today|tomorrow|overdue/i.test(question)) ||
      (last === "next_events" && /วันนี้|พรุ่งนี้|today|tomorrow/i.test(question)) ||
      (last === "attendance" && /บังคับ/.test(question)) ||
      (last === "survey_responses" && /รอบที่ปิดแล้ว/.test(question)) ||
      ([
        "my_tasks",
        "team_workload",
        "attendance",
        "active_deals",
        "survey_responses",
        "next_events",
        "open_cases",
      ].includes(last) &&
        /ทั้งหมด|อีกครั้ง/.test(question)));
  const direct =
    tool === "ask_workspace"
      ? repeat
        ? (last as Action)
        : match(question)
      : tool;
  // Allow a plain name, company alias or service when it matches visible
  // facts. A different workspace intent always takes precedence.
  const lookup =
    !direct && question.trim().length >= 3 && d.network
      ? networkResponse(d.network.nodes, question)
      : undefined;
  const action =
    direct ?? (lookup?.items.length ? "network_lookup" : undefined);
  const roomAction = action === "chat_summary";
  if (
    !action ||
    !available.some((t) => t.name === action) ||
    (roomAction && tool === "ask_workspace")
  ) {
    return {
      title: action ? "สิทธิ์ในรุ่นนี้" : "ขอรายละเอียดอีกนิดครับ",
      clarify: !action,
      summary:
        action === "team_workload"
          ? "ไม่มีสิทธิ์ดูยอดรวมของทีม เลือกดูงานที่ได้รับมอบหมายในรุ่นนี้"
          : action
            ? "คุณไม่มีสิทธิ์ดูข้อมูลหัวข้อนี้ในรุ่นที่เลือก"
            : "อยากให้ผมช่วยดูเรื่องไหนของรุ่น " + d.cohort.number + " ครับ",
      localOnly: !!action,
      items: [],
    };
  }
  const lateOnly = /เกินนัด|เกินกำหนด|เลยกำหนด|เลยนัด|overdue/i.test(question);
  const title = catalog[action];
  const summary = (
    text: string,
    items: AssistantResult["items"] = [],
    counts?: AssistantResult["counts"],
  ): AssistantResult => {
    const result: AssistantResult = {
      title,
      topic: action,
      ...(counts && lateOnly && { overdueOnly: true }),
      counts,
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
    };
    if (providerReads.includes(action))
      resultSize.set(
        result,
        action === "grades" ? d.marks.length : items.length,
      );
    return result;
  };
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

  const { when, matches, dated } = queuePeriod(
    question,
    d.now,
    input.beforeToday,
  );
  const now = Date.parse(d.now);
  const overdueAt = (due: string | undefined) => !!due && Date.parse(due) < now;
  const byDue = (x: { due?: string }, y: { due?: string }) =>
    (x.due ? Date.parse(x.due) : Number.MAX_SAFE_INTEGER) -
    (y.due ? Date.parse(y.due) : Number.MAX_SAFE_INTEGER);
  switch (action) {
    case "network_lookup": {
      const { line, items } =
        lookup ??
        networkResponse(d.network?.nodes ?? [], question, previous?.networkIds);
      return { ...summary(line, items), localOnly: true };
    }
    case "my_tasks":
    case "team_workload": {
      const open = d.tasks
        .filter(
          (t) =>
            !["done", "cancelled"].includes(t.state) &&
            (action === "team_workload" || t.mine) &&
            matches(t.due),
        )
        .sort(byDue);
      const overdue = open.filter((t) => overdueAt(t.due));
      const text =
        when +
        "งานเปิด " +
        open.length +
        " งาน · เกินนัด " +
        overdue.length +
        " งาน";
      const counts = [
        { label: when + "งานเปิด", value: open.length },
        {
          label: "เกินนัด",
          value: overdue.length,
          attention: overdue.length > 0,
        },
      ];
      const selected = lateOnly ? overdue : open;
      if (action === "team_workload") {
        if (overdue.length)
          return summary(
            text,
            selected.map((t) => ({
              label: (t.assignee || "รอมอบหมาย") + " · " + t.subject,
              detail:
                t.name +
                " · " +
                date(t.due) +
                (overdueAt(t.due) ? " · เกินนัด" : ""),
              view: "tasks",
              id: t.id,
            })),
            counts,
          );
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
          if (overdueAt(task.due)) row.late++;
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
          counts,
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
        counts,
      );
    }
    case "open_cases": {
      const urgent = /เร่งด่วน|ด่วน|urgent/i.test(question);
      const rows = d.cases
        .filter(
          (t) =>
            t.state !== "resolved" &&
            (!urgent || t.priority === "high") &&
            (!lateOnly || overdueAt(t.due)) &&
            matches(t.due),
        )
        .sort(byDue);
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
          id: t.canOpen ? t.id : undefined,
        })),
      );
    }
    case "next_events": {
      const rows = d.meetings
        .filter(
          (t) =>
            t.state === "published" &&
            Date.parse(t.ends) > now &&
            matches(t.starts),
        )
        .sort((x, y) => Date.parse(x.starts) - Date.parse(y.starts));
      if (
        invitationQuestion(question) &&
        d.context.pages.includes("invitations")
      )
        return invitations(d, rows, question, input.screen);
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
      const rows = d.deals
        .filter(
          (t) =>
            activeDeal(t) && (!lateOnly || overdueAt(t.due)) && matches(t.due),
        )
        .sort(byDue);
      return summary(
        when +
          "มี " +
          rows.length +
          (lateOnly
            ? " ดีลที่เกินนัดติดตาม"
            : !dated
              ? " ดีลที่ยังเปิดอยู่"
              : " ดีลที่ถึงกำหนดติดตาม"),
        rows.map((t) => ({
          label: t.topic,
          detail: [t.name, t.next || "รอระบุขั้นตอนต่อไป", t.due && date(t.due)]
            .filter(Boolean)
            .join(" · "),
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
      return capabilities(d);
  }
}

// Rebuild from numbers and fixed labels, never from summary, item detail,
// user-entered titles, record ids or tool output text.
export function assistantTotals(
  result: AssistantResult,
): Record<string, string> {
  const topic = providerReads.find((key) => key === result.topic);
  const size = resultSize.get(result);
  if (!topic || result.localOnly || size === undefined) return {};
  const title = catalog[topic];
  if (topic === "my_tasks" || topic === "team_workload") {
    const [open, late] = result.counts ?? [];
    if (
      !open ||
      !late ||
      !Number.isSafeInteger(open.value) ||
      !Number.isSafeInteger(late.value)
    )
      return {};
    return { [title]: `งานเปิด ${open.value} งาน · เกินนัด ${late.value} งาน` };
  }
  const totals: Record<string, string> = { [title]: size + " รายการ" };
  if (topic === "attendance" || topic === "survey_responses")
    result.items.slice(0, 24).forEach(({ metric }, index) => {
      if (
        metric &&
        Number.isSafeInteger(metric.value) &&
        Number.isSafeInteger(metric.total)
      )
        totals["แถวที่ " + (index + 1)] = `${metric.value} จาก ${metric.total}`;
    });
  return totals;
}
