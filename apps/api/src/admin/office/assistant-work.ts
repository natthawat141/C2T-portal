import { instruction } from "./assistant-dialogue.js";
import {
  appointment,
  baht,
  dealStage,
  defaultDealNote,
} from "@c2t/types/office-language";
import {
  current,
  here,
  selectedDeal,
  dealQuestion,
  type Screen,
} from "./assistant-screen.js";
import {
  editableDeal,
  canPlan,
  workForms,
  workKinds,
  type WorkKind,
  type WorkValues,
} from "@c2t/types/office-plans";
import type { AssistantResult, OfficeData } from "@c2t/types/office";

const publishIntent =
  /(?:เผย[แเ]พ(?:ร|่ร)่?|เผยแผร่|เปิดใช้(?:งาน)?|เปิดรุ่น|อนุมัติ|ยืนยัน|ส่งเลย|ประกาศ(?:เลย|ร่าง|คะแนน|กลุ่ม)|publish|approve)/i;
const prepare =
  /(?:สร้าง|เตรียม|ทำ(?:แบบ|ร่าง|กิจกรรม|หลักสูตร|ประกาศ)|ขออนุญาต|ร่าง|เพิ่ม|บันทึก|จด|ตั้งค่า|เปิด|จัด|แก้|เปลี่ยน|อัปเดต|อัพเดท|แจ้ง|ออกบัตร|ออกใบ|มอบหมาย|ส่งต่อ|ส่งให้|แบ่ง|ปิด|เลื่อน|รับงาน|ลงคะแนน|ให้คะแนน|กำหนด|ซ่อน|ทวง|สั่ง|ระงับ|เชิญ|เตือน|พัก|ขอความคืบหน้า|คืนงาน|โอนงาน|รับรอง|กรอก|ลงทะเบียน|create|draft|prepare|update|assign|record)/i;
const course =
  /(?:หลักสูตร|คอร์ส|(?:สร้าง|เพิ่ม|เปิด|ตั้งค่า|แก้ไข|เตรียม|ร่าง)\s*(?:c2t\s*)?รุ่น|course|cohort)/i;
const clean = (s: string) =>
  s
    .replace(
      /(?:ให้ผม|ให้หน่อย|ทีครับ|หน่อย|ด้วยครับ|ครับ|ด้วยค่ะ|ค่ะ|ให้ที|หน่อยนะ|ได้ไหม|ให้ด้วย|ทีนะ)\s*$/i,
      "",
    )
    .trim();
const named = (s: string, rows: { id: string; name: string }[]) => {
  const hits = rows.filter(
    (m) => m.name && s.toLowerCase().includes(m.name.toLowerCase()),
  );
  return hits.length === 1 ? hits[0]!.id : "";
};
function dates(text: string) {
  return Array.from(
    text.matchAll(/\b(\d{4})-(\d\d?)-(\d\d?)\b|\b(\d\d?)\/(\d\d?)\/(\d{4})\b/g),
    (m) => {
      const y = Number(m[1] || m[6]);
      const day = [
        y > 2400 ? y - 543 : y,
        (m[2] || m[5])!.padStart(2, "0"),
        (m[3] || m[4])!.padStart(2, "0"),
      ].join("-");
      return Number.isFinite(Date.parse(day)) &&
        new Date(day).toISOString().startsWith(day)
        ? new Date(day + "T00:00:00+07:00").toISOString()
        : "";
    },
  );
}
const later = (now: string, days: number) =>
  new Date(Date.parse(now) + days * 86400000).toISOString();
function intent(s: string): WorkKind | undefined {
  if (
    /ปิดดีล|ดีลนี้|สถานะดีล/.test(s) &&
    !/รับเงินจริง|รายรับ|ส่งต่อ|ส่งให้|ข้อมูลเพิ่ม.*BD/i.test(s)
  )
    return "deal.work";
  if (
    /(?:แก้ไข|แก้|เปลี่ยน|ปรับ)(?:ข้อมูล|ชื่อ|เบอร์|อีเมล|ทะเบียน)(?:สมาชิก|ผู้เรียน|ของ)/.test(
      s,
    )
  )
    return "member.edit";
  if (/(?:เตือน|ทวง).*?(?:แบบสำรวจ|แบบสอบถาม|คนที่ยังไม่ตอบ)/.test(s))
    return "poll.remind";
  if (/(?:ปิด|พัก|หยุด|เปิด)(?:รับ(?:คำตอบ)?|รอบ)?(?:แบบสำรวจ|แบบสอบถาม)/.test(s))
    return "poll.state";
  if (/ปิดกิจกรรม|จบกิจกรรม|ปิดคาบเรียน/.test(s)) return "event.finish";
  if (/เชิญ.*(?:เพิ่มเติม|เพิ่ม|เข้ากิจกรรม)/.test(s)) return "event.roster";
  if (
    /(?:เปลี่ยน|ปรับ|เลื่อน|แก้ไข)(?:เวลา|วัน|สถานที่|กำหนดการ|กิจกรรม|นัด)/.test(s) &&
    !/ร่าง|ติดตาม|งาน|หลักสูตร/.test(s)
  )
    return "event.change";
  if (/(?:ทวง|ขอ)ความคืบหน้า/.test(s)) return "task.remind";
  if (/โอนงาน/.test(s)) return "task.move";
  if (/คืนงาน/.test(s)) return "task.return";
  if (/เปิดงาน(?:ติดตาม)?(?:ใหม่|อีกครั้ง)/.test(s)) return "task.reopen";
  if (/ระงับบัตร|พักบัตร/.test(s)) return "card.revoke";
  if (/รับรองผล(?:การ)?เรียน/.test(s)) return "grade.certify";
  if (/(?:ให้|บันทึก|ลง|กรอก)คะแนน/.test(s) && !/ตามหลักฐาน|จากหลักฐาน/.test(s))
    return "score.save";
  if (
    /แจ้งเตือน|ประกาศใน|ประกาศถึง|ร่างประกาศ|สร้างประกาศ|ส่งประกาศ|แจ้งสมาชิก|announcement|notice/i.test(
      s,
    )
  )
    return "notice.send";
  if (/แบบสำรวจ|แบบสอบถาม|ประเมินกิจกรรม|survey|poll/i.test(s))
    return "poll.save";
  if (/ขออนุญาต.*(?:BD|ส่งต่อ)|ขอความยินยอม/i.test(s)) return "need.update";
  if (/ส่ง(?:เรื่อง|งาน|ต่อ|ข้อมูล|ดีล).*BD|ส่งให้\s*BD|refer.*BD/i.test(s))
    return "need.refer";
  if (/ตอบ.*BD|ข้อมูลเพิ่ม.*BD/i.test(s)) return "deal.more";
  if (/รายรับ|รับเงิน|เงินเข้า|รับจริง|income/i.test(s)) return "deal.income";
  if (/ดีล|deal/i.test(s)) return "deal.work";
  if (
    /(?:เพิ่ม|สร้าง|เปิด|ร่าง|เตรียม)(?:บัญชี|เจ้าหน้าที่|พนักงาน|ทีมงาน)|(?:เพิ่ม|สร้าง|ร่าง|เตรียม)\s*(?:RM|BD)\b|create staff/i.test(
      s,
    )
  )
    return "staff.create";
  if (/บัตรผู้เรียน|บัตรสมาชิก|ออกบัตร/.test(s)) return "card.issue";
  if (/ใบรับรอง|ประกาศนียบัตร|certificate/i.test(s)) return "certificate.issue";
  if (/บันทึกช่องทาง|บันทึกว่าแจ้ง|แจ้งเข้า\s*Portal/i.test(s)) return "member.access";
  if (/อนุมัติ(?:สมาชิก|ทะเบียน|รายชื่อ|ผู้เรียน)/.test(s)) return "member.review";
  if (
    /(?:ผู้ดูแล|มอบหมาย.*RM|ส่ง(?:ต่อ|ให้).*RM|แบ่ง.*RM|assign.*rm)/i.test(s) &&
    !/งานติดตาม|มอบหมายงาน/.test(s)
  )
    return "member.assign";
  if (/เรื่องขอให้ติดต่อ|ขอให้(?:โทร|ติดต่อ)|คำขอติดต่อ|โทรกลับ|callback/i.test(s))
    return "need.create";
  if (/บันทึก CRM|โน้ต|บันทึก(?:การติดต่อ|สมาชิก|ภายใน)|จดบันทึก|crm note/i.test(s))
    return "member.note";
  if (
    /งานติดตาม|มอบหมายงาน|สั่งงาน|รับงาน|ปิดงาน|ติดตามสมาชิก|เลื่อนนัดติดตาม|ความคืบหน้างาน|follow.?up|task/i.test(
      s,
    )
  )
    return /เลื่อน/.test(s)
      ? "task.defer"
      : /ปิด|เสร็จ/.test(s)
        ? "task.close"
        : /รับงาน/.test(s)
          ? "task.accept"
          : /คืบหน้า/.test(s)
            ? "task.progress"
            : "task.assign";
  if (/เคส|เรื่องบริการ|case/i.test(s)) return "case.create";
  if (/กลุ่ม(?:ผู้เรียน|สมาชิก)?|group/i.test(s))
    return /ประกาศ|เผยแพร่|publish/i.test(s)
      ? "group.publish"
      : /เข้ากลุ่ม|ย้ายกลุ่ม|จัดสมาชิก|จัดคน/.test(s)
        ? "group.place"
        : "group.save";
  if (/(?:เพิ่ม|สร้าง|ร่าง|ลงทะเบียน)(?:รายชื่อ)?(?:สมาชิก|ผู้เรียน)|add member/i.test(s))
    return "member.add";
  if (/ปิด(?:รอบ)?เช็?[กค]ชื่อ/.test(s)) return "attendance.end";
  if (
    /บันทึก(?:การเข้าเรียน|เช็?[กค]ชื่อ)|เช็?[กค]ชื่อ.*(?:มาเรียน|มาสาย|ขาดเรียน)/.test(s)
  )
    return "attendance.mark";
  if (/คะแนน|score/i.test(s)) {
    if (/เปิดคะแนน.*(?:ปลาย|จบ|รวม)/.test(s)) return "score.release";
    if (/ซ่อน|การแสดง|การเห็น|เห็นคะแนน|ครั้งเดียว/.test(s)) return "course.features";
    return /ประกาศ|เผยแพร่|publish/i.test(s) ? "score.publish" : "score.prepare";
  }
  if (course.test(s) && !/กิจกรรม|รอบเช็?[กค]ชื่อ|คาบเรียน|event/i.test(s))
    return "course.update";
  return undefined;
}

const reply = (title: string, summary: string): AssistantResult => ({
  title,
  summary,
  items: [],
  localOnly: true,
});
const noAccess = () =>
  reply("ยังทำรายการนี้ไม่ได้", "บัญชีนี้ไม่มีสิทธิ์ทำงานนี้ในรุ่นที่เลือก กรุณาตรวจบทบาทหรือสถานะรุ่น");
export function workRequest(
  raw: string,
  d: OfficeData,
  screen?: Screen,
): AssistantResult | undefined {
  const s = clean(
    clean(
      raw
        .replace(/[๐-๙]/g, (n) => String(n.charCodeAt(0) - 0x0e50))
        .replace(/รุ่น(?:ที่)?\s*แรก/g, "รุ่นที่ 1")
        .replace(/^(?:ช่วย|ขอ)?\s*ทำ\s*(?:คอร์ส|รุ่น)/, "สร้างรุ่น"),
    ),
  );
  const focus = current(d, screen);
  const cohort = d.cohort;
  const numbers = Array.from(
    s.matchAll(/(?:รุ่น\s*(?:ที่)?|cohort)\s*#?\s*(\d+)/gi),
    (m) => Number(m[1]),
  );
  const requested = numbers[0];
  // Status questions often contain the same verbs as commands, e.g. "ยังเปิดรับ".
  if (
    /^(?:ขอ|ช่วย|อยาก|รบกวน|ลอง|โปรด|\s)*(?:สรุป|ดู(?:ผล|ยอด|จำนวน|รายงาน)|เช็กยอด|วิเคราะห์|รายงาน|เปรียบเทียบ|ใคร|มีใคร|ตอนนี้มี)|(?:ที่ยังเปิด|ที่ปิดแล้ว|ที่ยังไม่|เท่าไหร่|เท่าไร|กี่คน|กี่ครั้ง|กี่งาน|กี่ราย|กี่เรื่อง|ไหนบ้าง|อะไรบ้าง|แล้วหรือยัง|แล้วหรือไม่|ใครบ้าง|how many|how much)/i.test(
      s,
    ) &&
    !/^(?:ช่วย|กรุณา|รบกวน|ขอ|\s)*(?:ร่าง|สร้าง|ทำแบบ|เตรียม|เพิ่ม|create|draft)/i.test(
      s,
    )
  )
    return;
  if (dealQuestion(s) || /(?:กี่ดีล|จำนวนดีล|กี่บาท|ปิดไปกี่|ยังเปิดอยู่ไหม)/.test(s))
    return;
  if (
    /^(?:ช่วย|ขอ|รบกวน|\s)*(?:เปิด(?:หน้า|ดู|รายการ)?|ไป(?:ที่)?หน้า|ดู|หา|ค้นหา)\s*ดีล/.test(
      s,
    ) &&
    !/ร่าง|แก้|บันทึก|เปลี่ยน|ปิดดีล/.test(s)
  )
    return;
  const request = instruction(s);
  const make =
      prepare.test(request) || /ดีลนี้.*(?:สำเร็จ|เจรจา|ชนะ|แพ้)/.test(request),
    publish = publishIntent.test(request);
  const menu = workKinds.find((k) => s === "ร่าง " + workForms[k].title);
  let kind = menu ?? intent(request);
  if (!kind && focus.deal && here.test(s) && /ปิด|เจรจา|มูลค่า|สถานะ/.test(s))
    kind = "deal.work";
  if (!make && !publish && !menu && !/ร่างของฉัน|ดูร่าง/.test(s)) return;
  if (new Set(numbers).size > 1)
    return reply("เลือกรุ่นเดียว", "เตรียมทีละรุ่นเพื่อให้ตรวจรายชื่อและกำหนดการได้ถูกต้อง");
  const drafts = d.workDrafts ?? [];
  const courseKind = kind === "course.update" || kind === "course.create";
  const foreign = requested !== undefined && requested !== cohort.number;
  if (
    foreign &&
    !courseKind &&
    !(
      publish &&
      drafts.some(
        (r) =>
          r.kind === "course.create" && Number(r.values.number) === requested,
      )
    )
  )
    return reply("ตรวจสอบรุ่น", "เปลี่ยนไปรุ่นที่ต้องการก่อนทำรายการ");
  if (courseKind) {
    if (!d.context.pages.includes("cohorts")) return noAccess();
    const other = foreign && d.courses.find((c) => c.number === requested);
    if (other)
      return reply(
        "มีรุ่นนี้อยู่แล้ว",
        "เปลี่ยนไปรุ่น " + requested + " ก่อนแก้ข้อมูล ระบบจะไม่สร้างรุ่นซ้ำ",
      );
    if (
      foreign &&
      !publish &&
      !/สร้าง|เพิ่ม|เปิด|เตรียม|ร่าง|create|new|เปิดใช้/i.test(s)
    )
      return reply("ตรวจสอบรุ่น", "ระบุเลขรุ่นที่จะสร้าง หรือเปลี่ยนไปยังรุ่นที่ต้องการแก้");
    kind =
      foreign ||
      (!requested &&
        (/รุ่นใหม่|รุ่นถัดไป|new cohort/i.test(s) || menu === "course.create"))
        ? "course.create"
        : "course.update";
    if (kind === "course.update" && cohort.state === "alumni")
      return reply("รุ่นนี้จบแล้ว", "ตรวจสถานะที่หน้าหลักสูตร หรือระบุเลขรุ่นใหม่ที่ต้องการสร้าง");
  }
  const review = /ดูร่าง|ร่างของฉัน|ร่างรอตรวจ/.test(s);
  const onlyPublish = publish && !/สร้าง|เพิ่ม|เตรียม|ร่าง|create|draft/i.test(s);
  const matching = drafts
    .filter(
      (r) =>
        !kind ||
        r.kind === kind ||
        (courseKind && r.kind.startsWith("course.")),
    )
    .filter(
      (r) =>
        requested === undefined ||
        Number(r.values.number ?? cohort.number) === requested,
    );
  const namedDrafts = matching.filter((r) =>
    ["course", "label", "title", "subject", "name"].some(
      (k) =>
        typeof r.values[k] === "string" &&
        s.toLowerCase().includes(r.values[k].toLowerCase()),
    ),
  );
  const candidates = namedDrafts.length ? namedDrafts : matching;
  const events = /กิจกรรม|เช็?[กค]ชื่อ|event|attendance/i.test(s);
  if (
    (review || onlyPublish) &&
    !menu &&
    !events &&
    (!kind || candidates.length)
  ) {
    const old =
      kind || foreign
        ? []
        : d.assistantDrafts.filter((x) =>
            d.context.actions.includes(
              x.kind === "event" ? "event.publish" : "draft.approve",
            ),
          );
    const ids = [...candidates, ...old].map((r) => r.id);
    return {
      ...reply(
        ids.length ? "ตรวจร่างก่อนยืนยัน" : "ยังไม่มีร่างที่รอตรวจ",
        ids.length
          ? "ตรวจข้อมูลและกดปุ่มของร่างที่ต้องการ ยังไม่มีการเผยแพร่"
          : "พิมพ์สิ่งที่ต้องการให้ช่วยเตรียมได้เลยครับ",
      ),
      reviewDrafts: ids,
    };
  }
  if (!kind) return;
  if (
    !menu &&
    /^(?:ช่วย|ขอ|กรุณา)?\s*(?:เผยแพร่|เผยแผร่|publish)/i.test(s) &&
    !candidates.length
  )
    return reply(
      "ยังไม่มีร่างที่ตรงกัน",
      "ขอให้ช่วยร่างงานก่อน แล้วพิมพ์ “เผยแพร่” เพื่อตรวจและกดยืนยัน",
    );
  if (!canPlan(d.context, kind)) return noAccess();
  const v: WorkValues = {};
  const number =
    requested ??
    (kind === "course.create"
      ? Math.max(...d.courses.map((c) => c.number), 0) + 1
      : cohort.number);
  const supplied = dates(s);
  const quotes = Array.from(s.matchAll(/["“]([^"”]+)["”]/g), (m) => m[1]!);
  const main =
    quotes[0] ??
    s
      .split(/(?<!\d)[:：]\s*/)
      .at(1)
      ?.trim() ??
    "";
  const people = d.people.filter(
    (m) => m.status === (kind === "member.review" ? "pending" : "approved"),
  );
  const target =
    named(s, people) ||
    (here.test(s) &&
    !people.some((m) => s.includes(m.name)) &&
    !/(?:คุณ|นาย|ของ|Mr\.)\s*[A-Za-zก-ฮ]/i.test(s)
      ? (focus.member?.id ?? "")
      : "");
  const all = /ทั้งรุ่น|ทั้งหมด|ทุกคน/.test(s);
  const selected = all ? people.map((x) => x.id) : target ? [target] : [];
  const who = named(
    s,
    d.staff.filter((x) => x.role === "R"),
  );
  const event = named(
    s,
    d.meetings.map((m) => ({ id: m.id, name: m.title })),
  );
  const selectedEvent =
    event || (here.test(s) ? focus.event?.id : undefined) || "";
  const email = s.match(/[^\s"“”]+@[^\s"“”]+\.[^\s"“”]+/)?.[0] ?? "";
  const remaining = menu
    ? ""
    : clean(
        s
          .replace(email, "")
          .replace(
            /^(?:ช่วย|ขอ|ให้|ทำ|เพิ่ม|สร้าง|เตรียม|ร่าง|เขียน|จัด|จด|บันทึก|ออก|ส่ง|\s)+/,
            "",
          )
          .replace(
            /^(?:แบบสำรวจ|แบบสอบถาม|ประกาศ(?:ใน Portal)?|แจ้งเตือน|กลุ่มผู้เรียน|กลุ่ม|เจ้าหน้าที่|พนักงาน|สมาชิก|ผู้เรียน|บัญชี|งานติดตาม|เรื่องขอให้ติดต่อ|เรื่องบริการ|บันทึก CRM|CRM|โน้ต|กิจกรรม)\s*(?:ชื่อ|เรื่อง|หัวข้อ)?\s*/i,
            "",
          )
          .replace(
            /(?:จำนวน|ทั้งหมด|ทั้งรุ่น|ทุกคน|ภาษาไทย|ภาษาอังกฤษ|ภาษาจีน|กำหนดส่ง|ปิดรับ|ให้สมาชิก|พรุ่งนี้|\d+\s*คน).*$/,
            "",
          ),
      );
  const title = main || remaining;
  const note =
    quotes[1] ??
    s.match(/(?:เนื้อหา|รายละเอียด|ข้อความ|สรุปว่า|ว่า)\s*[:：]?\s*(.+)/)?.[1] ??
    main;
  const due = appointment(s, d.now);
  if (workForms[kind].keys.includes("ids")) v.ids = selected;
  if (workForms[kind].keys.includes("person")) v.person = target;
  if (workForms[kind].keys.includes("event")) v.event = selectedEvent;
  if (workForms[kind].keys.includes("reason")) v.reason = note;
  if (workForms[kind].keys.includes("text")) v.text = note;
  if (workForms[kind].keys.includes("poll"))
    v.poll = named(
      s,
      d.surveys.map((p) => ({ id: p.id, name: p.title })),
    );
  if (workForms[kind].keys.includes("task"))
    v.task =
      named(
        s,
        d.tasks.map((t) => ({ id: t.id, name: t.subject })),
      ) ||
      (here.test(s) ? focus.task?.id : undefined) ||
      "";
  const deal = kind.startsWith("deal.")
    ? selectedDeal(s, d, screen)
    : undefined;
  if (workForms[kind].keys.includes("deal")) {
    if (deal && !editableDeal(deal, kind, d.context))
      return reply(
        "ตรวจดีลอีกครั้ง",
        "ดีลนี้ยังทำรายการที่ขอไม่ได้ ตรวจสถานะและผู้รับผิดชอบก่อนครับ",
      );
    v.deal = deal?.id ?? "";
  }
  if (workForms[kind].keys.includes("need"))
    v.need = named(
      s,
      d.needs.map((t) => ({ id: t.id, name: t.subject })),
    );
  switch (kind) {
    case "course.create":
    case "course.update": {
      const same = kind === "course.update";
      const name = menu
        ? undefined
        : (quotes[0] ??
          s
            .match(
              /(?:หลักสูตร|คอร์ส|course)\s*(?:ชื่อ\s*)?(.+?)(?=\s*(?:รุ่น|เริ่ม|วันที่|รับ\s*\d|จำนวน|ความจุ|สิ้นสุด|พร้อมเผยแพร่|แล้วเผยแพร่|และเผยแพร่|$))/i,
            )?.[1]
            ?.trim());
      const offset = /มะรืน/.test(s)
        ? 2
        : /พรุ่งนี้|tomorrow/i.test(s)
          ? 1
          : /วันนี้|today/i.test(s)
            ? 0
            : undefined;
      const start =
        supplied[0] ??
        (offset !== undefined
          ? later(d.now, offset)
          : same && cohort.starts
            ? cohort.starts
            : later(d.now, 7));
      const end =
        supplied[1] ??
        (same && cohort.ends ? cohort.ends : start ? later(start, 112) : "");
      Object.assign(v, {
        course:
          name && !/^(และ|รุ่น|รุ่นใหม่)$/.test(name)
            ? /^c2t$/i.test(name)
              ? "C2T"
              : name
            : cohort.course || "C2T",
        label:
          s.match(
            /ชื่อรุ่น\s*[:：]?\s*([^,]+?)(?=\s*(?:เริ่ม|วันที่|รับ\s*\d|$))/,
          )?.[1] ??
          (same ? cohort.label : name && !/^c2t$/i.test(name) ? name : "C2T"),
        starts: start,
        ends: end,
        capacity:
          s.match(/(?:รับ|ความจุ|จำนวน)\s*(\d+)/)?.[1] ??
          s.match(/(\d+)\s*คน/)?.[1] ??
          String(cohort.capacity || 100),
      });
      if (!same) v.number = String(number);
      break;
    }
    case "course.features":
      v.scoreMode = /ซ่อน/.test(s)
        ? "hidden"
        : /จบ|ครั้งเดียว/.test(s)
          ? "end"
          : cohort.scoreMode || "during";
      break;
    case "member.add":
    case "staff.create": {
      const person =
        main ||
        remaining
          .replace(/^(?:RM|BD|เจ้าหน้าที่|บัญชี)\s*/i, "")
          .replace(/\+?\d[\d ()-]{7,}.*|บริษัท.*/, "")
          .trim();
      Object.assign(v, {
        name: person,
        contact: email || s.match(/\+?\d[\d ()-]{7,}/)?.[0]?.trim() || "",
      });
      if (kind === "member.add") {
        v.language = /จีน|\bzh\b/i.test(s)
          ? "zh"
          : /อังกฤษ|\ben\b/i.test(s)
            ? "en"
            : "th";
        v.company = s.match(/บริษัท\s*(.+?)(?=ภาษา|$)/)?.[1]?.trim() ?? "";
      } else if (d.context.role === "X")
        v.role = /\bBD\b/i.test(s)
          ? "B"
          : /\bRM\b/i.test(s)
            ? "R"
            : /ผู้บริหาร/.test(s)
              ? "D"
              : "";
      break;
    }
    case "member.edit": {
      const m = people.find((x) => x.id === target);
      if (m)
        Object.assign(v, {
          name:
            s
              .match(
                /(?:เปลี่ยนชื่อ|แก้ชื่อ|ชื่อใหม่)\s*(?:เป็น|คือ|[:：])\s*(.+?)(?=\s+(?:บริษัท|อีเมล|เบอร์)|$)/,
              )?.[1]
              ?.trim() || m.name,
          contact:
            email ||
            s
              .match(
                /(?:โทร|เบอร์)(?:ศัพท์|ใหม่)?\s*(?:เป็น|คือ|[:：])?\s*(\+?\d[\d ()-]{7,})/,
              )?.[1]
              ?.trim() ||
            m.contact,
          company:
            s
              .match(
                /บริษัท\s*(?:เป็น|ใหม่|คือ|[:：])\s*(.+?)(?=\s+(?:อีเมล|เบอร์)|$)/,
              )?.[1]
              ?.trim() || m.company,
          language: m.language,
          hours: m.hours,
        });
      break;
    }
    case "event.change": {
      const e = d.meetings.find((t) => t.id === selectedEvent);
      if (e)
        Object.assign(v, {
          starts: e.starts,
          ends: e.ends,
          venue: main || e.venue,
          capacity: String(e.capacity),
        });
      break;
    }
    case "poll.state":
      v.state = /ปิด/.test(s)
        ? "closed"
        : /พัก|หยุด/.test(s)
          ? "paused"
          : /เปิด/.test(s)
            ? "open"
            : "";
      break;
    case "score.save":
      v.points =
        s.match(/(\d+)\s*คะแนน/)?.[1] ?? s.match(/คะแนน\s*(\d+)/)?.[1] ?? "";
      v.bonus = "0";
      break;
    case "task.move":
      v.owner = who;
      v.due = due ?? "";
      break;
    case "task.reopen":
      v.due = due ?? "";
      break;
    case "member.assign":
      v.owner = who;
      v.reason = note || "มอบหมายผู้ดูแลประจำรุ่น";
      break;
    case "member.access":
      v.via = ["โทรศัพท์", "อีเมล", "แจ้งต่อหน้า"].find((x) => s.includes(x)) || "";
      break;
    case "case.create":
    case "need.create":
      v.subject = title;
      if (kind === "need.create") v.description = note;
      break;
    case "task.assign":
      v.owners = who ? [who] : [];
      v.due = due ?? "";
      v.subject = title
        .replace(/^(?:มอบหมายงานติดตาม|ให้)\s*(?:ให้)?\s*(?:RM\s*)?/i, "")
        .trim();
      break;
    case "task.defer":
      v.due = due ?? "";
      v.waitingFor = "call";
      break;
    case "need.refer":
    case "need.update":
      if (kind === "need.refer") {
        v.via = /โทรศัพท์|ทางโทร|ทางสาย/.test(s)
          ? "call"
          : /ทางแช[ทต]|ในแช[ทต]/.test(s)
            ? "chat"
            : "portal";
        if (v.via === "portal") {
          delete v.text;
          break;
        }
      }
      v.bd = named(
        s,
        d.staff
          .filter((m) => m.role === "B")
          .map((x) => ({ id: x.account, name: x.name })),
      );
      break;
    case "deal.work": {
      const value = baht(s);
      if (value === "")
        return reply(
          "ตรวจมูลค่าดีล",
          "ระบุยอดเดียวเป็นจำนวนเต็มบาท เช่น 1,500,000 บาท หรือ 1.5 ล้านบาท แล้วลองสั่งอีกครั้งครับ",
        );
      v.stage = dealStage(s) ?? "";
      v.value =
        value ??
        (deal?.value !== undefined && v.stage !== "won"
          ? String(deal.value)
          : "");
      if (!["won", "lost"].includes(String(v.stage)))
        v.due = due ?? deal?.due ?? "";
      if (!note && v.stage) v.text = defaultDealNote(String(v.stage));
      break;
    }
    case "deal.income":
      v.income = baht(s) ?? "";
      v.evidence = note;
      break;
    case "poll.save": {
      const topic = title || "ความสนใจหลังเรียน";
      Object.assign(v, {
        title: topic,
        purpose: "นำความเห็นไปปรับกิจกรรมและการดูแลสมาชิก",
        questions:
          quotes.slice(1).join("\n") ||
          "คุณสนใจเรื่องใดเกี่ยวกับ" + topic + " มากที่สุด\nต้องการให้ทีมช่วยต่อยอดด้านใด",
        deadline: later(d.now, 3),
        audience: /เฉพาะผู้มา|ผู้เข้าเรียน/.test(s) ? "present" : "all",
        credit: s.match(/(\d+)\s*คะแนน/)?.[1] || "0",
      });
      break;
    }
    case "notice.send":
      v.title = title;
      v.body = note || remaining;
      if (all) v.ids = people.map((x) => x.id);
      break;
    case "group.save":
      v.name = main || remaining.replace(/(?:กลุ่มละ|\d+).*/, "").trim() || "กลุ่ม";
      v.count = s.match(/(\d+)\s*กลุ่ม/)?.[1] || "1";
      v.limit =
        s.match(/(?:ละ|รับ)\s*(\d+)/)?.[1] ||
        String(Math.ceil(cohort.capacity / Number(v.count)));
      break;
    case "group.place":
      v.group = named(s, d.teams);
      break;
    case "attendance.mark":
      v.status = /มาสาย/.test(s)
        ? "late"
        : /ขาด/.test(s)
          ? "absent"
          : "present";
      break;
  }
  const titleText = workForms[kind].title;
  return { ...reply(titleText, "ตรวจร่างก่อนยืนยัน"), plan: { kind, values: v } };
}
