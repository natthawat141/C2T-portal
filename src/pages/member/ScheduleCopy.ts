import type { Language } from "@/api/types";
import { memberLocale } from "@/i18n/member";

export function formatProgrammeDate(
  value: string,
  language: Language,
  options: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    ...options,
  }).format(new Date(value));
}

const en = {
  thisWeek: "This week",
  nextWeek: "Next week",
  later: "Later",
  invitations: "Invitations",
  summary: "Classes, required activities and events you’ve accepted.",
  upcomingEmpty: "No upcoming appointments.",
  active: "In progress",
  required: "Required · Confirm attendance",
  resources: "Course resources",
  before: "Ask a question before class",
  after: "Rate a class or event",
  weeklyPrompt: "What did you learn? How can we help?",
  duration: "2–3 min",
  openForm: "Open form",
  ask: "Ask a question",
  rate: "Give feedback",
  answers: "View submitted answers",
  allReflections: "All weekly reflections",
  fewer: "Show fewer appointments",
  moreAppointments: (count: number, required: number) =>
    `Show ${count} more appointments` +
    (required ? ` · ${required} required` : ""),
  sent: "Submitted",
  draft: "Continue draft",
};
const th: typeof en = {
  thisWeek: "สัปดาห์นี้",
  nextWeek: "สัปดาห์หน้า",
  later: "ถัดไป",
  invitations: "คำเชิญ",
  summary: "คาบเรียน กิจกรรมที่ต้องเข้าร่วม และนัดที่ตอบรับแล้ว",
  upcomingEmpty: "ยังไม่มีนัดหมายที่กำลังจะมาถึง",
  active: "กำลังจัดอยู่",
  required: "ต้องเข้าร่วม · รอยืนยัน",
  resources: "ข้อมูลการเรียน",
  before: "ฝากคำถามก่อนเรียน",
  after: "ให้คะแนนคาบเรียนหรือกิจกรรม",
  weeklyPrompt: "สัปดาห์นี้ได้เรียนรู้อะไร และอยากให้ทีมช่วยเรื่องไหน",
  duration: "2–3 นาที",
  openForm: "เปิดแบบประเมิน",
  ask: "ฝากคำถาม",
  rate: "ให้คะแนน",
  answers: "ดูคำตอบที่ส่งแล้ว",
  allReflections: "แบบประเมินรายสัปดาห์ทั้งหมด",
  fewer: "แสดงน้อยลง",
  moreAppointments: (count, required) =>
    `ดูอีก ${count} นัด` + (required ? ` · ต้องเข้าร่วม ${required} นัด` : ""),
  sent: "ส่งแล้ว",
  draft: "ทำต่อจากร่าง",
};
const zh: typeof en = {
  thisWeek: "本周",
  nextWeek: "下周",
  later: "稍后",
  invitations: "活动邀请",
  summary: "课程、必须参加的活动和已确认的安排。",
  upcomingEmpty: "暂无即将到来的日程。",
  active: "进行中",
  required: "必须参加 · 待确认",
  resources: "学习资源",
  before: "课前提问",
  after: "为课程或活动评分",
  weeklyPrompt: "这周学到了什么？希望我们提供哪些帮助？",
  duration: "2–3 分钟",
  openForm: "打开问卷",
  ask: "提问",
  rate: "评分",
  answers: "查看已提交的回答",
  allReflections: "全部每周反馈",
  fewer: "收起日程",
  moreAppointments: (count, required) =>
    `查看其余 ${count} 项日程` + (required ? ` · ${required} 项必参加` : ""),
  sent: "已提交",
  draft: "继续填写",
};
export const scheduleCopy = { en, th, zh };
