import type { OfficeAttachment } from "./office.js";

/** All identifiers in this projection refer to active staff scopes, never members. */
export type TeamPeer = {
  id: string;
  name: string;
  title: string;
  avatar?: string;
  team?: string;
  assignable: boolean;
  sharedCases: string[];
};
export type TeamGroup = {
  id: string;
  name: string;
  memberCount: number;
} & ({ kind: "all" } | { kind: "private"; members: string[] });

/** A snapshot at the time of sharing. Editing a draft never rewrites history. */
export type TeamScheduleOccurrence = {
  event: string;
  version: number;
  title: string;
  start: string;
  end: string;
  venue: string;
  detail?: string;
};
export type TeamScheduleDraft = TeamScheduleOccurrence & {
  /** Additional dates in the same series. The first date is the main card. */
  occurrences?: TeamScheduleOccurrence[];
};
type InternalItem = {
  id: string;
  from: string;
  to: string;
  text: string;
  at: string;
  caseId?: string;
};
export type InternalMessage = InternalItem & {
  kind: "message";
  file?: OfficeAttachment;
  stickerId?: string;
  schedule?: TeamScheduleDraft;
  senderName?: string;
  /** DM timestamp or this participant's own read time in a group. */
  read?: string;
  /** Only the group sender receives aggregate receipts. */
  readCount?: number;
  recipientCount?: number;
};
export type BoardJob = InternalItem & {
  kind: "job";
  state: "pending" | "doing" | "done" | "cancelled";
  due?: string;
  accepted?: string;
  closed?: string;
  result?: string;
};
export type TeamData = {
  me: string;
  peers: TeamPeer[];
  groups: TeamGroup[];
  messages: InternalMessage[];
  jobs: BoardJob[];
  unread: number;
  waiting: number;
};
