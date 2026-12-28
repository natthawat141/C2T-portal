import type { AssistantResult, OfficeData } from "@c2t/types/office";

import { networkQuestion } from "@c2t/types/network-search";
import { networkFollowUp } from "./network-search.js";

export type AgentContext = {
  today: string;
  state: string;
  history: { role: "user" | "assistant"; content: string }[];
};

// This is a last guard for staff-entered text, never a way to make raw rows
// suitable for a provider. Room messages, member notes and tool rows stay local.
export function privateText(d: OfficeData, text: string) {
  if (networkQuestion(text) || networkFollowUp(text)) return true;
  if (
    /@|(?:\+?\d[ .()-]?){9,}|(?:api[_ -]?key|password|bearer|token|otp|รหัสผ่าน|เบอร์โทร|ไลน์ไอดี|เลขบัตร|เลขบัญชี|บันทึกภายใน|ข้อความส่วนตัว|แช็?[ทต]|\bchat\b|\bdm\b|https?:\/\/|sk-or-)/i.test(
      text,
    )
  )
    return true;
  const q = text.toLowerCase().replace(/\s+/g, "");
  const includes = (s?: string) =>
    !!s && s.length >= 3 && q.includes(s.toLowerCase().replace(/\s+/g, ""));
  return (
    d.people.some(
      (p) =>
        includes(p.name) ||
        includes(p.contact) ||
        includes(p.student) ||
        includes(p.code),
    ) ||
    d.staff.some((s) => includes(s.name)) ||
    d.accounts.some((a) => includes(a.name)) ||
    d.deals.some((t) => includes(t.name) || includes(t.contact)) ||
    d.chat?.threads.some((t) => t.kind === "direct" && includes(t.name)) ||
    d.network?.nodes.some((n) =>
      [
        n.name,
        n.company,
        n.channel,
        n.via,
        n.note,
        n.personal?.note,
        n.need,
        n.aliases,
      ].some(includes),
    )
  );
}

export function canDiscuss(a: AssistantResult) {
  return (
    !a.localOnly ||
    (a.proposal?.kind === "event" && !a.proposal.id) ||
    a.plan?.kind === "poll.save" ||
    a.plan?.kind === "notice.send"
  );
}

export const advice = (question: string) =>
  /(?:ยัง)?ไม่(?:ต้อง|อยาก|ขอ)(?:ทำ|ให้)?(?:ร่าง|สร้าง)|(?:แค่|ขอ)(?:คุย|ปรึกษา)ก่อน|do not (?:draft|create)|don.t (?:draft|create)/i.test(
    question,
  ) ||
  (/ปรึกษา|ช่วยคิด|แนะนำแนวทาง|แผนงาน|วางแผน|ขอไอเดีย|เสนอไอเดีย|ระดมสมอง|ความคิดเห็น|คิดว่า|ควร.{0,60}(ไหม|ไง|ไร|ดี)|ดีไหม|อย่างไรดี|ยังไงดี|กลยุทธ์|brainstorm|advice|strategy|how (?:should|could)/i.test(
    question,
  ) &&
    !/(?:ช่วย|ขอ|ทำ|เตรียม|ลอง|ให้|เลย|เริ่ม|จัด|สร้าง|แล้ว|และ|พร้อม|^|\s)ร่าง(?:กิจกรรม|แบบสำรวจ|แบบสอบถาม|ประกาศ)|สร้าง(?:กิจกรรม|แบบสำรวจ|แบบสอบถาม|ประกาศ)/.test(
      question,
    ));
