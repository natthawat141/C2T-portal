import { queuePeriod } from "./assistant-period.js";
import type {
  AssistantResult,
  KnowledgeSection,
  OfficeData,
} from "@c2t/types/office";
import {
  chapters,
  chapterKeys,
  courseProgress,
  roleLine,
  rmSupervisorTitle,
} from "@c2t/types/office-knowledge";
import {
  followUpDeals,
  lateBy,
  workAlerts,
  workItems,
} from "@c2t/types/office-work";
import { portalDb } from "../../database/postgres.js";
import type { Screen } from "./assistant-screen.js";

const say = (title: string, summary: string): AssistantResult => ({
  title,
  summary,
  localOnly: true,
  conversation: true,
  items: [],
});
const roleQueries: [RegExp, string][] = [
  [
    /rmmanager|ผู้จัดการrm|หัวหน้าทีมrm|หัวหน้าrm.*(เฉพาะทีม|รายทีม)/,
    rmSupervisorTitle.H,
  ],
  [/rmlead|หัวหน้าrm.*ทั้งรุ่น/, rmSupervisorTitle.L],
  [/หัวหน้าrm/, "หัวหน้า RM"],
  [/root|รูท/, "Root Admin"],
  [/bd|businessdevelopment|ฝ่ายขาย/, "Business Development"],
  [/rm|relationshipmanager|อาร์เอ็ม/, "Relationship Manager"],
  [/ceo|executiveviewer|ผู้บริหาร/, "Executive Viewer"],
  [/programmeadmin|operations|ทีมหลักสูตร/, "Programme Admin"],
  [/director/, "Programme Director"],
  [/servicecenter/, "Service Center"],
  [/techadmin/, "Tech Admin"],
  [/evaluator/, "Evaluator"],
];

function chapterFor(q: string): KnowledgeSection | undefined {
  if (
    /ส่งหลักฐาน|หลักฐาน.*ส่ง|ขั้นตอน(?!ไหน|ใด)|กระบวนการ|ส่งต่อ.*(ยังไง|อย่างไร)|workflow|businessprocess/.test(
      q,
    )
  )
    return "process";
  if (/กฎ(?!หมาย)|กติกา|ข้อบังคับ|นโยบาย|ข้อห้าม|ระเบียบ|policy|rules/.test(q))
    return "rules";
  if (/ทิศทาง|เป้าหมาย|วิสัยทัศน์|แผนของ(ทีม|เรา|c2t)|direction|เป้าของทีม/.test(q))
    return "direction";
  if (
    (/ทำอะไร|มีงานอะไร/.test(q) &&
      roleQueries.some(([pattern]) => pattern.test(q))) ||
    /หน้าที่(?!ของคุณ)|บทบาท|ใครทำอะไร|ฉันเป็นใคร|ฉันทำอะไรได้|รับผิดชอบอะไร|myrole/.test(
      q,
    )
  )
    return "roles";
  if (
    /รู้จักc2t|c2t(คือ|ทำ|เป็น|เริ่ม|ก่อตั้ง|สร้าง|มีที่มา|มีไว้)|ที่มาของc2t|what(?:is|’s|'s)c2t|โครงการนี้คืออะไร|บริษัทเราทำอะไร|แนวทาง(ทีม|กลาง)/.test(
      q,
    )
  )
    return "about";
}

function chapterAnswer(d: OfficeData, section: KnowledgeSection, q: string) {
  const book = d.knowledge;
  if (!book || !d.context.pages.includes("knowledge"))
    return say("แนวทางทีม", "สิทธิ์นี้เปิดแนวทางภายในไม่ได้ครับ");
  const { revision, sections } = book;
  const source = revision
    ? "แนวทางทีม · ฉบับที่ " + revision
    : "ฉบับตัวอย่าง · รอ Root Admin เผยแพร่";
  let content = sections[section];
  if (section === "roles" && !/แต่ละ|ทั้งหมด|มีใครบ้าง|ใครทำอะไร/.test(q)) {
    const requested =
      roleQueries.find(([pattern]) => pattern.test(q))?.[1] ?? d.context.title;
    const line =
      requested === "หัวหน้า RM"
        ? [rmSupervisorTitle.L, rmSupervisorTitle.H]
            .map((name) => roleLine(content, name))
            .filter(Boolean)
            .join("\n") || roleLine(content, requested)
        : roleLine(content, requested);
    content = [
      line || "ยังไม่พบคำอธิบายแยกสำหรับ " + requested + " ในฉบับนี้",
      "สิทธิ์ของคุณ · " + d.context.title + "\n" + d.context.description,
    ].join("\n\n");
  }
  if (section === "process" && /ส่งหลักฐาน|หลักฐาน.*ส่ง/.test(q)) {
    const action = d.context.actions.includes("task.close")
      ? "เปิดงานติดตามที่คุณรับไว้ เลือก บันทึกผลและปิดงาน แล้วระบุสิ่งที่ทำ ผลที่เกิดขึ้น และหลักฐานอ้างอิง (ถ้ามี) เป็นข้อความ รวมไม่เกิน 600 ตัวอักษร กดตรวจรายการก่อนยืนยันปิดงาน ผลลงประวัติงานและ CRM โดยไม่ส่งข้อความถึงสมาชิก หากงานยังไม่จบ ให้บันทึกความคืบหน้าแทน"
      : d.context.pages.includes("tasks")
        ? "เปิดงานติดตามที่ต้องการตรวจ แล้วอ่านผลและแหล่งอ้างอิงในประวัติงาน"
        : "สิทธิ์นี้ไม่เปิดงานติดตามของ RM";
    const related = content.split("\n").find((line) => line.includes("หลักฐาน"));
    content = [action, related].filter(Boolean).join("\n\n");
  }
  const excerpt =
    content.length > 1350
      ? content.slice(0, 1340) + "…\nอ่านต่อในแนวทางทีม"
      : content;
  return {
    ...say(chapters[section], excerpt + "\n\n" + source),
    knowledgeRevision: revision,
    ...(/เปิด|พาไป|ขอลิงก์/.test(q) && {
      conversation: false,
      items: [
        {
          view: "knowledge" as const,
          tab: section,
          label: chapters[section],
          detail: source,
        },
      ],
    }),
  };
}

function scoped(d: OfficeData, answer: AssistantResult): AssistantResult {
  return { ...answer, courseIds: d.courses.map((c) => c.id) };
}

function status(d: OfficeData, number?: number) {
  if (number !== undefined) {
    const row = d.courses.find((c) => c.number === number);
    if (!row || !d.overall)
      return say("รุ่น " + number, "สิทธิ์นี้ไม่แสดงจำนวนสมาชิกของรุ่นที่ถามครับ");
    return {
      courseIds: [row.id],
      ...say(
        "รุ่น " + number + " · " + row.label,
        "สมาชิกที่อนุมัติแล้ว " + row.count.toLocaleString("th-TH") + " คน",
      ),
    };
  }
  const s = courseProgress(d);
  const active = s.active.map((c) => c.number).join(", ");
  return scoped(
    d,
    say(
      s.scope,
      [
        "ในขอบเขตที่คุณดูได้ เปิดแล้ว " +
          (s.active.length + s.finished.length) +
          " รุ่น",
        active ? "กำลังเปิดรุ่น " + active : "ยังไม่มีรุ่นที่กำลังเปิด",
        "จบแล้ว " +
          s.finished.length +
          " รุ่น · เตรียมเปิด " +
          s.planned.length +
          " รุ่น",
        s.membership,
      ].join("\n"),
    ),
  );
}

function overview(d: OfficeData, q: string, screen?: Screen) {
  const items = workItems(d, portalDb());
  const urgent = items.filter((i) => i.priority === 0);
  const filter =
    screen?.view === "work" && /หน้านี้|ตรงนี้|ที่เห็น/.test(q) ? screen.id : undefined;
  const priority = /เร่งด่วน|งานด่วน/.test(q) ? "0" : filter;
  const rows =
    priority && ["0", "1", "2"].includes(priority)
      ? items.filter((i) => String(i.priority) === priority)
      : items;
  const lines = rows
    .slice(0, 4)
    .map(
      (i, n) =>
        n +
        1 +
        ". " +
        i.label +
        " " +
        i.count +
        " " +
        i.unit +
        " · " +
        i.action,
    );
  const { tasks, context } = d;
  const tracked = tasks.filter((t) => t.state !== "cancelled");
  const text = [
    items.length
      ? "หน้า «วันนี้» มี " +
        items.length +
        " กลุ่มงาน · เร่งด่วน " +
        urgent.length +
        " กลุ่ม"
      : "ยังไม่มีคิวค้างในหน้า «วันนี้» ตามสิทธิ์นี้ครับ",
    context.pages.includes("tasks") && tracked.length
      ? "งานติดตามที่ปิดแล้ว " +
        tracked.filter((t) => t.state === "done").length +
        " จาก " +
        tracked.length +
        " งาน (ไม่นับงานยกเลิก)"
      : "",
    context.role === "B" && d.deals.length
      ? "ดีลที่รับผิดชอบ " +
        d.deals.length +
        " ดีล · ปิดสำเร็จ " +
        d.deals.filter((t) => t.stage === "won").length +
        " ดีล"
      : "",
    ...(context.role === "V" && d.overall
      ? [courseProgress(d).membership, "ดูผลการเรียนและธุรกิจรวมได้จากรายงานรุ่น"]
      : []),
    rows.length
      ? "\n" + lines.join("\n")
      : items.length
        ? "ไม่มีรายการในกลุ่มที่ถาม"
        : "",
    rows.length > 4 ? "ดูอีก " + (rows.length - 4) + " กลุ่มได้ที่หน้า วันนี้" : "",
  ].filter(Boolean);
  const reply = say(
    context.title + " · รุ่น " + d.cohort.number,
    text.join("\n"),
  );
  return context.role === "V" && d.overall ? scoped(d, reply) : reply;
}

// Match the intended read before calling a model. Published content is data,
// never a system instruction or an authorization source.
export function officeBriefing(
  d: OfficeData,
  question: string,
  screen?: Screen,
): AssistantResult | undefined {
  const q = question.toLowerCase().replace(/[\s?!？.,ๆ]/g, "");
  const a = d.context;
  const here = screen?.view === "knowledge" && a.pages.includes("knowledge");
  const section = chapterFor(q);
  // An actual record or write request still needs the normal object/permission resolver.
  if (
    !here &&
    !(section === "about" && /สร้างมาเพื่อ|สร้างขึ้น|ทำไม.*สร้าง/.test(q)) &&
    /ดีลนี้(?:อยู่|ไป|ถึง|ขั้น|สถานะ)|(?:ร่าง|(?<!c2t)สร้าง|เตรียม|แก้ไข|บันทึก|อัปเดต|ปิดดีล)(?!.*(?:อย่างไร|ยังไง|ได้ไหม))/.test(
      q,
    ) &&
    !/หลักฐาน|แนวทาง|กฎ|นโยบาย|ขั้นตอนการ/.test(q)
  )
    return;
  if (
    /(สมาชิก|ผู้เรียน|user|ผู้ใช้|นักเรียน).*(กี่คน|กี่ราย|เท่าไหร่|เท่าไร)|(?:เปิด|มี|ถึง|ตอนนี้|กี่).*รุ่น(?:ที่)?(?:เท่าไร|เท่าไหร่|ไหน|อะไร)|เปิด(?:ไป)?(?:แล้ว)?กี่รุ่น|เปิดรุ่น(?:ที่)?เท่าไหร่|รุ่นที่เท่าไหร่|มีกี่รุ่น|สถานะ(?:ของ)?c2t/.test(
      q,
    ) &&
    !/ขาด|เข้าเรียน|ตอบ|จบ|คะแนน|rm|ดูแล|ลงทะเบียนรอ|แบบสำรวจ|ดีล|นัด|ค้าง|เกิน|กิจกรรม/.test(
      q,
    )
  ) {
    if (!a.pages.includes("knowledge") || !d.knowledge)
      return say("สถานะรุ่น", "สิทธิ์นี้ดูข้อมูลรวมของทีมไม่ได้ครับ");
    if (/รออนุมัติ|ยังไม่อนุมัติ|ยังไม่ได้อนุมัติ|ไม่ผ่าน|ปฏิเสธ|ถูกระงับ|สมัครใหม่/.test(q))
      return say(
        "สถานะสมาชิก",
        "ยอดรวมในแนวทางทีมแสดงเฉพาะสมาชิกที่อนุมัติแล้วครับ" +
          (a.pages.includes("members") ? " ดูสถานะแยกได้ที่หน้าสมาชิก" : ""),
      );
    const match = q.match(/รุ่น(?:ที่)?([0-9๐-๙]+)/);
    const number = match?.[1]?.replace(/[๐-๙]/g, (c) =>
      String(c.charCodeAt(0) - 0x0e50),
    );
    return status(
      d,
      number && /สมาชิก|ผู้เรียน|user|ผู้ใช้|นักเรียน/.test(q)
        ? Number(number)
        : undefined,
    );
  }
  if (
    section &&
    !/^(?:ช่วย|ขอ|ลอง)*(?:ร่าง|สร้าง|เตรียม|บันทึก|มอบหมาย|แก้ไข|เพิ่ม|ปิดดีล)/.test(q)
  )
    return chapterAnswer(d, section, q);
  if (!a.pages.includes("work")) return;
  if (
    /(?:ใคร|คนไหน|มีสมาชิก|สมาชิก|กี่คน).*(?:ไม่มี|ยังไม่มี|ไม่ได้รับ|ยังไม่ได้|ขาด|ไม่มีคน)(?:มอบหมาย|กำหนด|มี|รับ)?(?:rm|ผู้ดูแล|คนดูแล)|(?:ยังไม่มี|ไม่มี|ขาด)(?:rm|ผู้ดูแล)/.test(
      q,
    )
  ) {
    if (!a.actions.includes("member.assign") || !a.pages.includes("members"))
      return say("ผู้ดูแลสมาชิก", "สิทธิ์นี้ตรวจรายชื่อที่ยังไม่ได้มอบหมาย RM ไม่ได้ครับ");
    const members = d.people.filter((p) => p.status === "approved" && !p.owner);
    const root = d.cohort.operationsOwner;
    const r = say(
      "ผู้ดูแลสมาชิก · รุ่น " + d.cohort.number,
      members.length
        ? (root ? "Root ยังดูแลอยู่ " : "สมาชิกที่ยังไม่มี RM ") +
            members.length +
            " คน\n" +
            members
              .slice(0, 5)
              .map(
                (p) =>
                  "• " +
                  p.name +
                  (p.rmHandoff && !p.rmHandoff.inactive
                    ? " · รอ " + p.rmHandoff.name + " จัด RM"
                    : ""),
              )
              .join("\n") +
            (members.length > 5 ? "\nดูรายชื่อที่เหลือในหน้าสมาชิก" : "")
        : "สมาชิกที่อนุมัติแล้วมีผู้ดูแลครบครับ",
    );
    r.items = members.slice(0, 5).map((p) => ({
      view: "members",
      id: p.id,
      label: p.name,
      detail:
        p.rmHandoff && !p.rmHandoff.inactive
          ? "รอ " + p.rmHandoff.name + " จัด RM"
          : "ยังไม่มอบหมาย RM",
    }));
    return r;
  }
  if (
    /ใคร(?:เป็นคน)?(?:มอบ|สั่ง|ส่งงาน|จ่ายงาน|ให้งาน)|(?:ใคร|ไหน)มอบหมาย|งาน.*มอบหมาย(?:มา|ให้ฉัน|ให้ผม)|แจ้งเตือน(ของฉัน|ของผม|ใหม่|อะไร|บ้าง)|งานเข้าใหม่/.test(
      q,
    )
  ) {
    const all = workAlerts(d);
    const alerts = /มอบ|สั่ง|ให้งาน|ส่งงาน|จ่ายงาน/.test(q)
      ? all.filter((i) => i.to.view === "tasks" || i.to.view === "team")
      : all;
    const rows = alerts.slice(0, 5);
    const r = say(
      "งานของคุณ · รุ่น " + d.cohort.number,
      alerts.length
        ? "มี " +
            alerts.length +
            " รายการ\n" +
            rows.map((i) => "• " + i.label + " · " + i.detail).join("\n")
        : "ยังไม่มีรายการแจ้งเตือนที่ตรงกับคำถามครับ",
    );
    r.workAlerts = true;
    r.items = rows.map((i) => ({ ...i.to, label: i.label, detail: i.detail }));
    return r;
  }
  if (
    /ดีล.*(?:ค้างนาน|เลยนัด|เกินนัด|เกินกำหนด|ยังไม่ได้นัด|ไม่มีนัด)|(?:เลยนัด|เกินนัด).*ดีล/.test(
      q,
    ) &&
    !/ร่าง|บันทึก|อัปเดต|ปิดดีล/.test(q)
  ) {
    if (
      !a.pages.includes("deals") ||
      !(a.role === "B" || a.actions.includes("deal.transfer"))
    )
      return say("งานติดตามดีล", "สิทธิ์นี้เปิดคิวติดตามของ BD ไม่ได้ครับ");
    const missing = /ยังไม่ได้นัด|ไม่มีนัด/.test(q);
    const { when, matches } = queuePeriod(q, d.now);
    const deals = followUpDeals(d, missing).filter(
      (deal) => missing || matches(deal.due),
    );
    const title = "งานติดตามดีล · รุ่น " + d.cohort.number;
    if (!deals.length)
      return {
        ...say(
          title,
          missing ? "ไม่มีดีลรอนัดครั้งถัดไปครับ" : when + "ไม่มีดีลที่เกินนัดติดตามครับ",
        ),
        topic: "active_deals",
      };
    const items = deals.slice(0, 5).map((t) => ({
      view: "deals" as const,
      id: t.id,
      filter: missing ? "business-missing" : "overdue",
      label: t.topic,
      detail: [
        t.assigned,
        missing ? "ยังไม่ได้นัดครั้งถัดไป" : "เกินนัด " + lateBy(t.due, d.now),
      ]
        .filter(Boolean)
        .join(" · "),
    }));
    const heading = missing ? "ยังไม่ได้นัดติดตาม" : when + "เกินนัดติดตาม";
    return {
      topic: "active_deals",
      ...say(
        title,
        [
          heading +
            " " +
            deals.length +
            " ดีล" +
            (missing ? "" : " · เรียงจากที่เลยนัดนานที่สุด"),
          ...items.map((i) => "• " + i.label + " · " + i.detail),
        ].join("\n"),
      ),
      conversation: false,
      items,
    };
  }
  if (
    /(?:ตอนนี้|ทีมเรา|งานของทีมเรา|ภาพรวม(?:ของ)?โครงการ)(?:เรา|c2t)?(?:ไป)?ถึงไหน|งาน(?:ของ)?(?:เรา|ฉัน|ผม|ทีม|ทั้งหมด|รุ่นนี้)?(?:ตอนนี้)?(?:ไป)?ถึงไหน|งาน(?:ของ)?(?:เรา|ทีม|ฉัน|ผม)?(?:ตอนนี้)?(?:เป็นไง|เป็นอย่างไร|เป็นยังไง|มีอะไรค้าง)|ภาพรวมงาน|ความคืบหน้า(?:ของ)?งาน|ตอนนี้งาน(?:เรา|ทีม)?$|สถานะงาน(?:ตอนนี้|ของเรา|ของทีม|$)|งาน(?:อะไรบ้างที่)?(?:เร่งด่วน|ด่วน)|มีอะไร(?:เร่งด่วน|ค้างบ้าง)|สรุปงาน(?:ตอนนี้|ของเรา|ของทีม|ทั้งหมด)|งานค้าง(?:อะไร|บ้าง|ตอนนี้|$)|how(?:arewe|isit)going|workprogress/.test(
      q,
    ) ||
    (screen?.view === "work" &&
      /สรุปหน้านี้|หน้านี้มีอะไร|สรุปที่เห็น|มีอะไรต้องจัดการ/.test(q))
  ) {
    if (
      !/ร่าง|แก้ไข|บันทึก|มอบหมาย|สร้าง|ยกเลิก|ปิดดีล|งานนี้|ดีล|สมาชิก|เคส|ของคุณ/.test(q)
    )
      return overview(d, q, screen);
  }
  if (here) {
    const id = chapterKeys.find((k) => k === screen.id) ?? "about";
    if (/หน้านี้|หัวข้อนี้|ส่วนนี้|สรุป|อธิบาย/.test(q)) return chapterAnswer(d, id, q);
    // Search only the current document. Don't offer internal text to a provider.
    const found = chapterKeys.find(
      (k) =>
        q.length > 2 &&
        d.knowledge?.sections[k].toLowerCase().replace(/\s/g, "").includes(q),
    );
    if (found) return chapterAnswer(d, found, q);
    return say(
      "แนวทางทีม",
      "ลองถามถึงทิศทาง หน้าที่ กติกา หรือขั้นตอนการทำงานครับ การแก้ไขและเผยแพร่ทำได้โดย Root Admin ที่หน้าแนวทางทีม",
    );
  }
}
