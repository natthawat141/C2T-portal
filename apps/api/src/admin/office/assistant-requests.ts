import { current, here, type Screen } from "./assistant-screen.js";
import { instruction } from "./assistant-dialogue.js";
import { workRequest } from "./assistant-work.js";
import type { OfficeData, AssistantResult, PageKey } from "@c2t/types/office";

type Proposal = NonNullable<AssistantResult["proposal"]>;
const pad = (n: number) => String(n).padStart(2, "0");
function times(s: string, now: string) {
  const iso = s.match(/\b(\d{4})-(\d\d?)-(\d\d?)\b/);
  const local = s.match(/\b(\d\d?)\/(\d\d?)\/(\d{4})\b/);
  const day = /มะรืน/.test(s)
    ? 2
    : /พรุ่งนี้|tomorrow/i.test(s)
      ? 1
      : /วันนี้|today/i.test(s)
        ? 0
        : undefined;
  let date = "";
  if (iso || local) {
    const year = Number(iso?.[1] ?? local?.[3]);
    date = [
      year > 2400 ? year - 543 : year,
      pad(Number(iso?.[2] ?? local?.[2])),
      pad(Number(iso?.[3] ?? local?.[1])),
    ].join("-");
    if (
      !Number.isFinite(Date.parse(date)) ||
      new Date(date).toISOString().slice(0, 10) !== date
    )
      return {};
  } else if (day !== undefined) {
    date = new Date(Date.parse(now) + (day * 24 + 7) * 3600000)
      .toISOString()
      .slice(0, 10);
  }
  const clock = s.match(
    /\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:น\.?\s*)?(?:-|–|—|ถึง|to)\s*([01]?\d|2[0-3])[:.]([0-5]\d)\b/i,
  );
  if (!clock || !date) return {};
  return {
    starts: date + "T" + pad(+clock[1]!) + ":" + clock[2],
    ends: date + "T" + pad(+clock[3]!) + ":" + clock[4],
  };
}

export function waitingChatQuestion(text: string) {
  return (
    /แช[ทต]|ห้องสนทนา|\bchats?\b/i.test(text) &&
    /(?:รอ(?:ให้)?(?:ทีม|เรา|RM|คน|ฉัน|ผม)?ตอบ|รอการตอบ|ยังไม่ได้ตอบ|ยังไม่ตอบ|ค้าง|awaiting|unanswered)/i.test(
      text,
    ) &&
    !/แทน|ส่งข้อความ|ช่วยตอบ|ตอบให้|reply/i.test(text)
  );
}

// Untrusted text only produces a proposal or an authorized navigation target.
// No tool output is executed. Commands are committed from reviewed forms only.
export function staffRequest(
  text: string,
  d: OfficeData,
  screen?: Screen,
): AssistantResult | undefined {
  const s = text.trim();
  const { pages, actions } = d.context;
  const can = (action: string) => actions.includes(action);
  const result = (
    title: string,
    summary: string,
    items: AssistantResult["items"] = [],
    proposal?: Proposal,
  ): AssistantResult => ({ title, summary, items, proposal, localOnly: true });
  const page = (view: PageKey, label: string) =>
    pages.includes(view)
      ? [{ label, view, detail: "รุ่น " + d.cohort.number }]
      : [];
  const request = instruction(s);
  const attendance = /เช็?[คก]ชื่อ|ลงเวลา|check[ -]?in|attendance/i.test(request);
  const activity =
    /กิจกรรม|ตารางเรียน|งานสัมมนา|คาบเรียน|นัดหมาย|event|workshop/i.test(request);
  const chat =
    /(?:เปิด|สรุป|อ่าน|ส่ง|เขียน|พิมพ์|ตอบ|ดู|ไปหน้า|เข้า|เข้าหน้า|ร่าง)(?:ข้อความ|ห้อง|หน้า|ใน|\s)*(?:แช็?[ทต]|บทสนทนา|chat)|ตอบแทน|ตอบสมาชิก|ส่งข้อความ|ร่าง(?:คำ)?ตอบ|ร่างข้อความ(?:ถึง|ให้|ตอบ)|เขียน(?:ข้อความ|ตอบ)|ช่วยตอบ|พิมพ์?(?:ข้อความ|ตอบ)|คุยกับ|ตอบกลับ|ทัก(?:หา|สมาชิก)|ข้อความถึง|(?:open|read|summari[sz]e|send|write) (?:the )?chat|reply|\bdm\b|send (?:a )?message|line กลุ่ม/i.test(
      request,
    );
  const remove = /ลบ|เอาออก|เอา.*ออก|ยกเลิก|\b(?:delete|remove|cancel)\b/i.test(
    request,
  );
  const publish =
    /เผยแพร่|เปิดรอบ|ประกาศ|เปิดเช็?[คก]ชื่อ|ส่งคำเชิญ|อนุมัติ|publish|approve/i.test(
      request,
    );
  const prepare =
    /สร้าง|เตรียม|ร่าง|เพิ่ม|จัดงาน|จัดกิจกรรม|แก้ไข|แก้ร่าง|เปลี่ยนสถานที่|\b(?:create|draft|edit|schedule|plan)\b/i.test(
      request,
    );
  const matches = (name: string) =>
    !!name.trim() && s.toLowerCase().includes(name.toLowerCase());
  const requested = [...s.matchAll(/(?:รุ่น(?:ที่)?|cohort)\s*(\d+)/gi)];
  const existingConsent =
    /อนุญาต(?:แล้ว)?(?:ทาง|ใน)แช[ตท]/.test(s) &&
    /ส่งต่อ.*BD/i.test(s) &&
    !/เขียน|ร่างข้อความ|พิมพ์?|ตอบ|ส่งข้อความ|ทัก|reply|chat/i.test(s);
  if ((!chat || existingConsent) && !remove) {
    const plan = workRequest(s, d, screen);
    if (plan) return plan;
  }
  if (requested.some((r) => Number(r[1]) !== Number(d.cohort.number)))
    return result("ตรวจสอบรุ่น", "เปลี่ยนไปรุ่นที่ต้องการก่อนทำรายการ");
  if (remove) {
    let items: AssistantResult["items"];
    if (/กลุ่ม|group/i.test(s)) items = page("groups", "เปิดกลุ่มผู้เรียน");
    else if (chat) items = page("chats", "เปิดแชตสมาชิก");
    else if (attendance) items = page("attendance", "เปิดหน้าเช็กชื่อ");
    else if (/สมาชิก|ผู้เรียน|member/i.test(s))
      items = page("members", "เปิดทะเบียนสมาชิก");
    else if (/แบบสำรวจ|แบบสอบถาม|survey/i.test(s))
      items = page("surveys", "เปิดแบบสำรวจ");
    else if (/เคส|case/i.test(s)) items = page("cases", "เปิดเคสบริการ");
    else if (/เจ้าหน้าที่|พนักงาน|staff/i.test(s))
      items = page("staff", "เปิดบัญชีเจ้าหน้าที่");
    else if (activity || d.meetings.some((e) => matches(e.title))) {
      const found = d.meetings.filter((e) => matches(e.title));
      items =
        pages.includes("schedule") && found.length
          ? found.slice(0, 6).map((e) => ({
              label: e.title,
              view: "schedule",
              id: e.id,
              detail: e.venue,
            }))
          : page("schedule", "เปิดตารางกิจกรรม");
    } else
      items = [
        ...page("schedule", "ตารางกิจกรรม"),
        ...page("members", "ทะเบียนสมาชิก"),
        ...page("groups", "กลุ่มผู้เรียน"),
      ];
    return result(
      "AI ลบข้อมูลไม่ได้",
      items.length
        ? "เปิดรายการเพื่อตรวจสอบและดำเนินการเองตามสิทธิ์ บางรายการรองรับเฉพาะการยกเลิก"
        : "ไม่พบหน้าจัดการที่เปิดได้ในสิทธิ์นี้",
      items,
    );
  }
  if (waitingChatQuestion(s)) return;
  if (chat)
    return result(
      "อ่านแชตได้ตามสิทธิ์",
      "เลือกห้องที่ต้องการแล้วกดสรุปแชต ผู้ช่วยไม่ตอบหรือส่งข้อความแทนคุณ",
      page("chats", "เปิดแชตสมาชิก"),
    );
  if (!prepare && !publish) return;
  const draftNamed = d.assistantDrafts.some((draft) => matches(draft.title));
  if (!(attendance || activity || publish || draftNamed || /ร่าง/.test(s)))
    return;
  const kind = attendance ? "attendance" : "event";
  const allowed =
    can("draft.save") && can(attendance ? "attendance.open" : "event.save");
  if (!allowed || d.cohort.state === "alumni")
    return result("ยังเตรียมร่างไม่ได้", "ตรวจสอบสิทธิ์และสถานะของรุ่นที่เลือก");
  const drafts = d.assistantDrafts.filter((dr) => dr.kind === kind);
  const existing = drafts.filter((dr) => matches(dr.title));
  const edit = /แก้|เปลี่ยนสถานที่|edit/i.test(s);
  if ((publish && !/สร้าง|เตรียม|create|prepare/i.test(s)) || edit) {
    const list = existing.length ? existing : drafts;
    const items: AssistantResult["items"] = list.slice(0, 6).map((dr) => ({
      label: dr.title,
      detail: dr.venue,
      view: attendance ? "attendance" : "schedule",
      ...(attendance
        ? { event: dr.event }
        : { id: dr.event, tab: publish ? "publish" : undefined }),
    }));
    if (!publish && existing.length === 1)
      return result("แก้ไขร่าง", "ตรวจข้อมูลก่อนบันทึก", [], {
        kind,
        id: existing[0]!.id,
        ...(!attendance && {
          venue: s
            .match(
              /(?:สถานที่|ห้องจัดงาน)\s*(?:เป็น|ไปที่|to|:)\s*(.+?)(?=\s+(?:เวลา|วันที่|พรุ่งนี้|วันนี้|\d\d?[:.])|$)/i,
            )?.[1]
            ?.trim(),
          ...times(s, d.now),
        }),
      });
    return result(
      publish ? "ต้องให้เจ้าหน้าที่อนุมัติ" : "เลือกร่างที่จะแก้ไข",
      publish
        ? "ยังไม่มีการเปิดรอบหรือเผยแพร่ กรุณาเปิดรายการและตรวจผู้ได้รับผลก่อนยืนยัน"
        : "ระบุชื่อร่างที่ต้องการแก้ หรือเปิดหน้าต้นทาง",
      items.length
        ? items
        : attendance
          ? page("attendance", "เปิดหน้าเช็กชื่อ")
          : page("schedule", "เปิดตารางกิจกรรม"),
    );
  }
  if (!attendance && !activity)
    return result(
      "เลือกงานที่จะร่าง",
      "ระบุประเภทงาน เช่น หลักสูตร กิจกรรม ทะเบียน หรือแบบสำรวจ",
    );
  if (attendance) {
    const events = d.meetings.filter(
      (e) =>
        e.state === "published" &&
        e.checkin === "waiting" &&
        !e.shared &&
        !e.mirror &&
        (matches(e.title) ||
          (here.test(s) && e.id === current(d, screen).event?.id)),
    );
    return result("ร่างรอบเช็กชื่อ", "ตรวจนัดก่อนบันทึก", [], {
      kind,
      event: events.length === 1 ? events[0]!.id : undefined,
      id: existing.length === 1 ? existing[0]!.id : undefined,
    });
  }
  const title =
    s.match(/["“«]([^"”»]+)["”»]/)?.[1] ??
    s.match(
      /(?:กิจกรรม|คาบเรียน|event)\s*(?:ชื่อ\s*)?(.+?)(?=\s+(?:เวลา|วันที่|วันนี้|พรุ่งนี้|มะรืน|ที่|ณ|สถานที่|\d|tomorrow|at\b)|$)/i,
    )?.[1];
  const venue = s.match(
    /(?:\s(?:ที่|ณ|at)\s*|สถานที่\s*)(.+?)(?=\s+(?:เวลา|วันที่|วันนี้|พรุ่งนี้|มะรืน|\d\d?[:.]|https?:)|$)/i,
  )?.[1];
  return result("ร่างกิจกรรม", "ตรวจรายละเอียดก่อนบันทึก", [], {
    kind,
    title: title?.trim(),
    venue: venue?.trim(),
    map: s.match(/https:\/\/\S+/)?.[0],
    type: /คาบเรียน|ห้องเรียน/.test(s)
      ? "class"
      : /network/i.test(s)
        ? "network"
        : "event",
    ...times(s, d.now),
  });
}
