import type { AssistantResult, OfficeData } from "@c2t/types/office";

export type Screen = {
  view: "deals" | "members" | "schedule" | "tasks" | "work" | "knowledge";
  id: string;
};

// A screen is only a hint. Resolve it against the server projection of this
// request, never against client-supplied names, permissions or field values.
export function current(d: OfficeData, screen?: Screen) {
  if (!screen || !d.context.pages.includes(screen.view)) return {};
  const { view, id } = screen;
  return {
    deal: view === "deals" ? d.deals.find((t) => t.id === id) : undefined,
    member: view === "members" ? d.people.find((t) => t.id === id) : undefined,
    event:
      view === "schedule" ? d.meetings.find((t) => t.id === id) : undefined,
    task: view === "tasks" ? d.tasks.find((t) => t.id === id) : undefined,
  };
}
export const here =
  /(?:ดีล|เรื่อง|รายการ|คน|สมาชิก|งาน|กิจกรรม|หน้าจอ|หน้า|อัน|ราย|เคส)นี้|ที่(?:กำลัง)?(?:เปิด|เลือก|ดู)อยู่|บน(?:หน้า)?จอ|ตรงนี้|this deal/i;
const includes = (s: string, value: string) =>
  !!value && s.toLowerCase().includes(value.toLowerCase());
export function selectedDeal(s: string, d: OfficeData, screen?: Screen) {
  const active = current(d, screen).deal;
  const byName = d.deals.filter((r) => includes(s, r.name));
  const byTopic = d.deals.filter((r) => includes(s, r.topic));
  const matches =
    byTopic.length && byName.length
      ? byTopic.filter((r) => byName.includes(r))
      : byTopic.length
        ? byTopic
        : byName;
  if (byTopic.length || byName.length) {
    if (
      matches.length !== 1 ||
      byName.some((t) => t.person !== matches[0]?.person)
    )
      return;
    if (here.test(s) && active && matches[0] !== active) return;
    return matches[0];
  }
  if (
    d.people.some((r) => includes(s, r.name)) ||
    /(?:\bmr\.?|\bmrs\.?|\bms\.?|คุณ|นาย|นาง|ของ)\s*[A-Za-zก-ฮ]/i.test(s)
  )
    return;
  if (/ดีล(?:นี้)?\s+[A-Za-z]+\s+[A-Za-z]+/.test(s)) return;
  if (
    here.test(s) ||
    /^(?:ช่วย|ร่าง|บันทึก|ขอ|เตรียม|อัปเดต|\s)*(?:ปิดดีล|อัปเดตดีล|อัพเดทดีล)(?:แล้ว|สำเร็จ|ไม่สำเร็จ|มูลค่า|$)/.test(
      s.replace(/\s+/g, ""),
    )
  )
    return active;
}
const status: Record<string, string> = {
  new: "ยังไม่ได้ติดต่อ",
  contacted: "ติดต่อแล้ว",
  negotiating: "กำลังเจรจา",
  returned: "รอข้อมูลจาก RM",
  won: "ปิดสำเร็จ",
  lost: "ไม่สำเร็จ",
  withdrawn: "ถอนความยินยอม",
};
export const dealQuestion = (s: string) =>
  /ดีล|deal/i.test(s) &&
  /สถานะอะไร|สถานะไหน|สถานะเป็น|อยู่ขั้น|เป็นไง|เหลือกี่|ถึงไหน|ยังไงบ้าง|เป็นอย่างไร|ปิดหรือยัง|ปิดแล้วหรือยัง|กี่บาท|เท่าไหร่|เท่าไร|เมื่อไหร่|สรุป|ขอดู|ใครดูแล|ของใคร|(?:เปิด|ปิด).*?(?:ไหม|หรือยัง|หรือไม่)|\?$/.test(
    s,
  ) &&
  !/ร่าง|บันทึก|ช่วย(?:เปลี่ยน|แก้|ปิด)/.test(s);

export function dealDetail(
  s: string,
  d: OfficeData,
  screen?: Screen,
): AssistantResult | undefined {
  if (!d.context.pages.includes("deals") || (!dealQuestion(s) && !here.test(s)))
    return;
  const row = selectedDeal(s, d, screen);
  if (!row && !here.test(s) && !/(?:ของ|คุณ|Mr\.)/.test(s)) return;
  if (!row)
    return {
      title: "",
      summary: "ยังระบุดีลไม่ได้ครับ เลือกดีลที่ต้องการหรือระบุชื่อเรื่องอีกครั้ง",
      items: [],
      conversation: true,
      localOnly: true,
    };
  return {
    title: row.topic,
    summary: [
      row.name + " · " + (status[row.stage] ?? row.stage),
      row.assigned && "ผู้รับผิดชอบ " + row.assigned,
      row.value !== undefined &&
        "มูลค่า " + row.value.toLocaleString("th-TH") + " บาท",
      row.next && "บันทึกล่าสุด " + row.next,
      row.due &&
        "นัดติดตาม " +
          new Date(row.due).toLocaleString("th-TH", {
            timeZone: "Asia/Bangkok",
            dateStyle: "medium",
            timeStyle: "short",
          }) +
          " น.",
    ]
      .filter(Boolean)
      .join("\n"),
    items: [{ view: "deals", id: row.id, label: row.topic, detail: row.name }],
    localOnly: true,
    conversation: true,
  };
}

export function businessSummary(
  d: OfficeData,
  question: string,
): AssistantResult | undefined {
  if (
    !/ดีล|รายรับ|รับเงินจริง|ยอดขาย|deal/i.test(question) ||
    !/กี่ดีล|กี่บาท|กี่ราย|เท่าไร|เท่าไหร่|สรุป|ภาพรวม|ยอดรวม|จำนวน|how many/i.test(
      question,
    ) ||
    /รายชื่อ|ชื่อใคร|ใครบ้าง|ดีลไหน|ดีลนี้|ร่าง|บันทึก|แก้ไข|มอบหมาย|แยกตาม|รายบุคคล/.test(
      question,
    ) ||
    /ติดตาม|ยังเปิด|กำลังเจรจา/.test(question) ||
    d.deals.some(
      (t) => includes(question, t.name) || includes(question, t.topic),
    ) ||
    !d.context.pages.includes("report")
  )
    return;
  const business = d.insights?.business;
  const won = business?.find((t) => t.id === "won");
  if (!business || !won) return;
  const money = (key: string) => {
    const m = business.find((t) => t.id === key);
    return m
      ? m.value.toLocaleString("th-TH") +
          " บาท" +
          (m.note ? " (" + m.note + ")" : "")
      : "ยังไม่มีข้อมูลยืนยัน";
  };
  const overdue = business.find((t) => t.id === "overdue")?.value;
  return {
    localOnly: true,
    title: "ผลธุรกิจสะสม · รุ่น " + d.cohort.number,
    summary: [
      "ปิดสำเร็จ " + won.value + " จาก " + won.total + " ดีลที่ทราบผล",
      d.context.role === "L"
        ? "สิทธิ์นี้ไม่แสดงมูลค่าดีล"
        : "มูลค่าดีลที่ปิดสำเร็จ " + money("มูลค่าดีลชนะที่ยืนยัน"),
      d.context.role === "X"
        ? "รายรับจริงของ C2T " + money("รายรับ C2T ที่ยืนยัน")
        : "สิทธิ์นี้ไม่แสดงรายรับจริงของ C2T",
      overdue !== undefined &&
        "เกินนัดติดตาม " +
          overdue +
          " ดีล" +
          (overdue ? " ควรให้ทีม BD ตรวจนัดที่ค้างก่อน" : ""),
    ]
      .filter(Boolean)
      .join("\n"),
    items: [
      {
        view: "report",
        tab: "business",
        label: "รายงานธุรกิจ",
        detail: "ดูยอดสะสมของรุ่น",
      },
    ],
  };
}

export const invitationQuestion = (s: string) =>
  /ตอบรับ|ยังไม่ตอบ(?:คำเชิญ)?|ส่งไม่ถึง|ตกลงมา|rsvp/i.test(s) &&
  !/แบบสำรวจ|แบบสอบถาม|แช[ทต]|ห้องสนทนา|ประกาศ|เตือน|ทวง|ส่งคำเชิญ/.test(s);
export function invitations(
  d: OfficeData,
  rows: OfficeData["meetings"],
  question: string,
  screen?: Screen,
): AssistantResult {
  const named = rows.filter((r) => includes(question, r.title));
  const target = current(d, screen).event;
  const selected = named.length
    ? named
    : target && !/พรุ่งนี้|วันนี้|มะรืน/.test(question)
      ? rows.filter((r) => r.id === target.id)
      : rows;
  const events = selected.map((t) => {
    const people = d.invites.filter((i) => i.event === t.id && !i.shadow);
    const count = (status: string) =>
      people.filter((i) => i.rsvp === status).length;
    const failed = people.filter((i) => i.delivery === "failed").length;
    return {
      t,
      detail: people.length
        ? "ตอบรับ " +
          count("yes") +
          " · ไม่มา " +
          count("no") +
          " · ยังไม่ตอบ " +
          count("pending") +
          " คน" +
          (failed ? "\nส่งไม่ถึง " + failed + " คน (อาจซ้ำกับกลุ่มที่ยังไม่ตอบ)" : "")
        : "ยังไม่มีรายชื่อในสิทธิ์นี้",
    };
  });
  return {
    title: "การตอบรับกิจกรรม",
    topic: "next_events",
    localOnly: true,
    layout: "schedule",
    summary: events.length
      ? "พบ " + events.length + " กิจกรรม เลือกกิจกรรมเพื่อดูรายชื่อที่ยังไม่ตอบครับ"
      : "ไม่พบกิจกรรมที่เปิดรับตามช่วงที่ถามครับ",
    items: events.slice(0, 6).map(({ t, detail }) => ({
      label: t.title,
      detail,
      view: "invitations" as const,
      event: t.id,
      filter: "pending",
    })),
  };
}

// Only consume agenda language. A person, business object or action verb
// left over must still go to the normal request and permission checks.
export function dailyQuestion(input: string) {
  if (input.length > 220) return;
  const s = input
    .toLowerCase()
    .replace(/[\s!?？.,，ๆ’']/g, "")
    .replace(
      /^(?:สวัสดี|หวัดดี|โอเค|ok|เออ|อืม|งั้น|แล้ว|ครับ|ค่ะ|คือ|ถ้า|ช่วย|สรุป|ขอ|บอก|ดู|รบกวน|หน่อย|ตอนนี้|ตอน)+/,
      "",
    );
  if (!/วันนี้|พรุ่งนี้|เช้านี้|today|tomorrow|มีงานอะไร/.test(s)) return;
  const tomorrow = /พรุ่งนี้|tomorrow/.test(s);
  if (tomorrow && /วันนี้|เช้านี้|today/.test(s)) return;
  const rest = s
    .replace(
      /วันนี้|พรุ่งนี้|เช้านี้|หน้าที่|งาน|อะไร|ทำไร|ไหน|ที่|มี|บ้าง|มั่ง|ไหม|มั้ย|หรือเปล่า|รึเปล่า|ให้|ต้อง|ทำ|ของ|ฉัน|ผม|เรา|ควร|ก่อน|อันดับแรก|กัน|หน่อย|ช่วย|ดู|สรุป|ที|ก็|เป็น|อย่างไร|ยังไง|ครับ|ค่ะ|คะ|ล่ะ|ละ|นะ|จ๊ะ|จ้า/g,
      "",
    )
    .replace(/today|tomorrow|whats?|is|on|my|agenda|do|have|to|tasks?|i/g, "");
  if (rest) return;
  return tomorrow ? "พรุ่งนี้" : s.includes("เช้านี้") ? "เช้านี้" : "วันนี้";
}
