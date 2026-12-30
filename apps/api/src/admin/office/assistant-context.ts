import type { AssistantResult, OfficeData } from "@c2t/types/office";

import { networkQuestion } from "@c2t/types/network-search";
import { chatTerm } from "./assistant-dialogue.js";
import type { Action } from "./assistant-guide.js";
import { networkFollowUp } from "./network-search.js";

export type AgentContext = {
  today: string;
  state: string;
  history: { role: "user" | "assistant"; content: string }[];
};

// Reading a tool in the Workspace does not grant a provider access to it.
// Only these tools may share counts. Newly added tools default to local.
export const providerReads: readonly Action[] = [
  "my_tasks",
  "team_workload",
  "next_events",
  "survey_responses",
  "open_cases",
  "active_deals",
  "attendance",
  "grades",
];

// Check only the current grant's projection. An external model never receives
// these records, even for a Root user. Detect pasted fields and note excerpts
// separately from the allowlist for aggregate tool results.
const normalize = (s: string) =>
  s
    .normalize("NFKC")
    .replace(/\u0e4d\u0e32/g, "ำ")
    .toLowerCase()
    .replace(/\p{Cf}/gu, "")
    .replace(/[๐-๙]/g, (digit) => String(digit.charCodeAt(0) - 0x0e50));
const compact = (s: string) => normalize(s).replace(/[\p{P}\s]/gu, "");

export function privateText(d: OfficeData, text: string) {
  // The standalone UI term contains no message. Mentions with any other
  // text retain the normal private-chat filter, including quoted material.
  const normalized = normalize(text);
  if (networkQuestion(normalized) || networkFollowUp(normalized)) return true;
  if (
    !chatTerm(normalized) &&
    /@|(?:\p{Nd}[\s.()-]*){9,}|(?:api[_ -]?key|password|bearer|token|otp|รหัสผ่าน|เบอร์โทร|เบอร์ติดต่อ|ข้อมูลติดต่อ|ไลน์ไอดี|(?:line|wechat)\s*(?:id|:)|เลขบัตร|เลขบัญชี|บันทึกภายใน|หมายเหตุภายใน|(?:internal|private)\s+notes?|ข้อความส่วนตัว|แช็?[ทต]|\bchat\b|\bdm\b|https?:\/\/|sk-or-)/u.test(
      normalized,
    )
  )
    return true;
  const q = compact(normalized);
  const includes = (s?: string) => {
    if (!s) return false;
    const value = compact(s);
    return value.length >= 3 && q.includes(value);
  };
  // An exact field comparison misses a single sentence copied out of a
  // longer entry. Keep a small index for this question only, never a shared
  // index across accounts, roles or cohorts.
  const size = 16;
  const excerpts = new Set<string>();
  for (let i = 0; i + size <= q.length; i++) excerpts.add(q.slice(i, i + size));
  const note = (s?: string) => {
    if (!s) return false;
    if (s.split(/[\r\n]+/).some(includes)) return true;
    if (!excerpts.size) return false;
    const value = compact(s);
    for (let i = 0; i + size <= value.length; i++)
      if (excerpts.has(value.slice(i, i + size))) return true;
    return false;
  };
  const message = (row: { text: string }) => note(row.text);
  const link = (row: { detail?: string; source?: string }) =>
    note(row.detail) || includes(row.source);
  return (
    Object.values(d.knowledge?.sections ?? {}).some(note) ||
    d.namedReviews?.some((invite) => includes(invite.name)) ||
    d.people.some(
      (p) =>
        [p.name, p.contact, p.student, p.code, p.company].some(includes) ||
        note(p.rmHandoff?.note),
    ) ||
    d.staff.some((s) => includes(s.name) || note(s.shift?.note)) ||
    d.accounts.some((a) => includes(a.name) || includes(a.contact)) ||
    d.meetings.some((m) => includes(m.contact)) ||
    d.invites.some((i) => note(i.note)) ||
    d.history.some(message) ||
    d.tasks.some(
      (t) =>
        includes(t.contact) ||
        note(t.instructions) ||
        t.history.some((h) => note(h.reason)),
    ) ||
    d.cases.some(
      (c) =>
        (c.canOpen && note(c.subject)) ||
        note(c.description) ||
        c.messages.some(message),
    ) ||
    d.needs.some(
      (n) =>
        note(n.description) ||
        note(n.shared) ||
        note(n.subject) ||
        note(n.review?.internalTitle) ||
        n.review?.messages.some((m) => message(m) || note(m.file?.name)),
    ) ||
    d.deals.some(
      (t) =>
        includes(t.name) ||
        includes(t.contact) ||
        note(t.partnerNote) ||
        note(t.description) ||
        note(t.next) ||
        t.history.some(message) ||
        t.receipts?.some((r) => note(r.evidence)) ||
        Object.values(t.brief ?? {}).some(note),
    ) ||
    d.team?.groups?.some((g) => note(g.name)) ||
    d.team?.peers.some((p) => includes(p.name)) ||
    d.team?.messages.some(
      (m) =>
        message(m) ||
        includes(m.senderName) ||
        note(m.file?.name) ||
        note(m.schedule?.detail) ||
        note(m.schedule?.venue) ||
        note(m.schedule?.title),
    ) ||
    d.dealChats?.some(
      (t) =>
        note(t.name) ||
        note(t.subtitle) ||
        t.posts.some((p) => message(p) || note(p.file?.name)),
    ) ||
    d.team?.jobs.some((job) => message(job) || note(job.result)) ||
    d.chat?.threads.some(
      (t) =>
        (t.kind === "direct" && includes(t.name)) ||
        t.posts.some((p) => {
          if (note(p.file?.name)) return true;
          if (p.text.length >= size) return message(p);
          if (t.kind !== "direct") return false;
          // A routine acknowledgement must not disable every later Thai
          // question ending with the same polite particle.
          return (
            !/^(?:ครับ|ค่ะ|โอเค|ขอบคุณ|สวัสดี|ok|thanks)(?:ครับ|ค่ะ)?$/.test(
              compact(p.text),
            ) && message(p)
          );
        }),
    ) ||
    d.network?.nodes.some(
      (n) =>
        [
          n.name,
          n.company,
          n.channel,
          n.via,
          n.need,
          n.source,
          n.topic,
          n.personal?.topic,
        ].some(includes) ||
        n.aliases?.split(/[,;\n]/).some(includes) ||
        note(n.note) ||
        note(n.personal?.note) ||
        n.events?.some(message) ||
        n.links?.some(link) ||
        n.personal?.links.some(link),
    ) ||
    d.network?.requests.some((r) => note(r.message) || note(r.reply)) ||
    !!d.network?.archived?.some((r) => includes(r.name) || includes(r.company))
  );
}

export function canDiscuss(a: AssistantResult) {
  if (a.topic && !providerReads.some((topic) => topic === a.topic))
    return false;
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
