import type { Role } from "@c2t/permissions";
export type Language = "th" | "en" | "zh";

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
  updatedAt: TDate | null;
  unread?: number;
  preview?: string;
};

export type CarePost<TDate = string> = {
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
