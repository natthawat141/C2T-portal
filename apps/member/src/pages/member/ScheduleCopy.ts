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
  thaiTime: "Thailand time",
  attendanceHelp: "Contact RM about attendance",
  confirmWithRm: "Check with RM",
  teamUnavailable: "Couldn’t load group details.",
  unsaved: "Leave without saving? Your changes will be lost.",
  saveAndReturn: "Save draft & return",
  changed:
    "Your answers have changed elsewhere. Copy your text before reopening this form.",
  closedDraft: "This survey has closed. You can still copy what you wrote.",
  answersTo:
    "Your answers go to the programme team. They will not appear in the feed.",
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
  weeklyPrompt: "What did you learn? How can we help?",
  duration: "2–3 min",
  openForm: "Open form",
  ask: "Ask a question",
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
  thaiTime: "เวลาไทย",
  attendanceHelp: "แจ้งติดขัดกับ RM",
  confirmWithRm: "ตรวจสอบกับ RM",
  teamUnavailable: "โหลดข้อมูลกลุ่มไม่ได้",
  unsaved: "ออกโดยไม่บันทึกหรือไม่ ข้อมูลที่เพิ่งแก้จะหายไป",
  saveAndReturn: "บันทึกร่างแล้วกลับ",
  changed: "มีการส่งคำตอบจากอีกอุปกรณ์แล้ว คัดลอกข้อความก่อนเปิดแบบประเมินใหม่",
  closedDraft: "ปิดรับคำตอบแล้ว คุณยังคัดลอกข้อความที่เขียนไว้ได้",
  answersTo: "ทีมหลักสูตรจะได้รับคำตอบของคุณ ข้อมูลนี้จะไม่แสดงบนฟีด",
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
  weeklyPrompt: "สัปดาห์นี้ได้เรียนรู้อะไร และอยากให้ทีมช่วยเรื่องไหน",
  duration: "2–3 นาที",
  openForm: "เปิดแบบประเมิน",
  ask: "ฝากคำถาม",
  answers: "ดูคำตอบที่ส่งแล้ว",
  allReflections: "แบบประเมินรายสัปดาห์ทั้งหมด",
  fewer: "แสดงน้อยลง",
  moreAppointments: (count, required) =>
    `ดูอีก ${count} นัด` + (required ? ` · ต้องเข้าร่วม ${required} นัด` : ""),
  sent: "ส่งแล้ว",
  draft: "ทำต่อจากร่าง",
};
const zh: typeof en = {
  thaiTime: "泰国时间",
  attendanceHelp: "无法参加？联系客户经理",
  confirmWithRm: "请与客户经理确认",
  teamUnavailable: "暂时无法加载小组信息。",
  unsaved: "确定不保存就离开吗？您所做的更改将丢失。",
  saveAndReturn: "保存草稿并返回",
  changed: "您已在其他设备上提交。请先复制当前内容，再重新打开问卷。",
  closedDraft: "问卷已截止。您仍可复制填写的内容。",
  answersTo: "只有课程团队会收到您的回答，内容不会发布到动态。",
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
  weeklyPrompt: "这周学到了什么？希望我们提供哪些帮助？",
  duration: "2–3 分钟",
  openForm: "打开问卷",
  ask: "提问",
  answers: "查看已提交的回答",
  allReflections: "全部每周反馈",
  fewer: "收起日程",
  moreAppointments: (count, required) =>
    `查看其余 ${count} 项日程` + (required ? ` · ${required} 项必参加` : ""),
  sent: "已提交",
  draft: "继续填写",
};
export const scheduleCopy = { en, th, zh };
