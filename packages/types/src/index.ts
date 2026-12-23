import type { Role } from "@c2t/permissions";
export type Language = "th" | "en" | "zh";

export const callbackTopics = [
  "other",
  "speaker",
  "visit",
  "partner",
  "course",
] as const;
export type CallbackTopic = (typeof callbackTopics)[number];
export const callbackLabels: Record<CallbackTopic, Record<Language, string>> = {
  other: {
    th: "ขอให้ RM ติดต่อกลับ",
    en: "Request an RM callback",
    zh: "请客户经理联系我",
  },
  speaker: { th: "ติดต่อวิทยากร", en: "Contact a speaker", zh: "联系讲师" },
  visit: {
    th: "เยี่ยมชมบริษัทเพิ่มเติม",
    en: "Arrange a company visit",
    zh: "安排企业参访",
  },
  partner: {
    th: "แนะนำพันธมิตรทางธุรกิจ",
    en: "Meet a business partner",
    zh: "引荐商业伙伴",
  },
  course: {
    th: "แจ้งปัญหาเกี่ยวกับหลักสูตร",
    en: "Report a programme issue",
    zh: "反馈课程问题",
  },
};

export type SessionImpact = {
  eligible: number;
  confirmed: number;
  attendance: number;
  replies: number;
  marks: number;
  stage: "planned" | "active" | "completed";
  locked: boolean;
};

export type AttendanceState = "present" | "late" | "absent" | "excused";
export type AttendanceRecord = {
  sessionId: string;
  title: string;
  startsAt: string;
  status: AttendanceState | "pending" | "upcoming";
};

export type AccessStatus = "approved" | "pending" | "not_invited" | "suspended";

export type Grant<TDate = string> = {
  id: string;
  role: Role;
  cohortId: string | null;
  team: string | null;
  queue: string | null;
  taskId: string | null;
  startsAt: TDate;
  endsAt: TDate | null;
};
export type Staff<TDate = string> = {
  id: string;
  contact: string;
  grants: Grant<TDate>[];
};
export type Cohort = { id: string; number: number; label: string };

export function careNotice(
  notice: string | null | undefined,
  name: string,
  language: Language,
  fallback: string,
) {
  switch (notice) {
    case "waiting":
      return {
        th: "ทีมงานกำลังจัดผู้ดูแลคนใหม่ให้คุณ",
        en: "Your member care team will arrange a new contact here.",
        zh: "服务团队正在为您安排新的客户经理。",
      }[language];
    case "handover":
      return {
        th: name + " รับช่วงดูแลแชตนี้ชั่วคราว",
        en: name + " is handling this conversation temporarily.",
        zh: name + " 暂时接手此会话。",
      }[language];
    case "assigned":
      return {
        th: name + " เป็นผู้ดูแลของคุณแล้ว",
        en: name + " is now your member care contact.",
        zh: name + " 现在是您的客户经理。",
      }[language];
    default:
      return fallback;
  }
}
export type CareRoom<TDate = string> = {
  id: string;
  name: string;
  studentId: string | null;
  language: string | null;
  primary: string | null;
  owner: string | null;
  expectedOwner: string;
  coverUntil: TDate | null;
  canManage: boolean;
  mine: boolean;
  waiting: boolean;
  followUpDueDates?: TDate[];
  followUps?: Array<{ messageId: string; subject: string; dueAt: TDate }>;
  updatedAt: TDate | null;
  unread?: number;
  preview?: string;
};

export type CarePost<TDate = string> = {
  commitment?: {
    subject: string;
    dueAt: TDate;
    completedAt: TDate | null;
    outcome: string | null;
  };
  id: string;
  author: "member" | "staff" | "system";
  authorName: string;
  text: string;
  createdAt: TDate;
  replyTo?: { authorName: string; text: string };
  notice?: string | null;
  coverUntil?: TDate | null;
  clientMessageId?: string | null;
};
export type CarePage<TDate = string> = {
  items: CarePost<TDate>[];
  nextCursor: string | null;
  firstUnreadId?: string;
};
