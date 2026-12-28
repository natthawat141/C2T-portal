// Member-facing records. Keep HTTP, session storage and environment flags in the app.
export interface ProgrammeDocument {
  href?: string;
  id: string;
  title: string;
  description: string;
  fileName: string;
  mimeType: string;
  publishedAt: string;
  sessionId?: string;
}

export interface ProgrammeSession {
  points?: number;
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  speaker?: string;
  documentIds: string[];
  questionSubmitted?: boolean;
  feedbackSubmitted?: boolean;
  reflectionClosesAt?: string;
  reflectionStatus?: "pending" | "draft" | "submitted";
}

export interface MemberEvent {
  invitation?: {
    version: number;
    state: "response" | "info" | "waitlist" | "closed";
    closesAt: string | null;
    checkin: boolean;
    survey: boolean;
    map: string;
    documents?: ProgrammeDocument[];
  };
  category: "programme" | "group" | "networking";
  required: boolean;
  feedbackSubmitted?: boolean;
  points?: number;
  agenda?: string[];
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  coverStyle?: "city" | "river";
  rsvp: "going" | "not_going" | null;
}

export type FeedReaction = "like" | "love" | "applause";

export type Audience = "club" | "friends";
export interface FeedComment {
  authorId?: string;
  mine: boolean;
  avatarUrl?: string;
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface FeedPost {
  officeGroup?: string;
  authorId?: string;
  cohortLabel?: string;
  audience: Audience;
  editedAt?: string;
  mine: boolean;
  avatarUrl?: string;
  hasPhoto: boolean;
  reaction?: FeedReaction;
  reactionCounts: Record<FeedReaction, number>;
  id: string;
  author: string;
  text: string;
  createdAt: string;
  likeCount: number;
  liked: boolean;
  comments: FeedComment[];
}

export interface ChatThread {
  id: string;
  title: string;
  description: string;
  kind: "concierge" | "cohort" | "subgroup" | "direct" | "announcement";
  pinned: boolean;
  readOnly: boolean;
  unread: number;
  muted: boolean;
  /** False for an invitation or an RM thread with a category-level preference. */
  canMute?: boolean;
  firstUnreadId?: string;
  lastMessage?: {
    id?: string;
    text: string;
    createdAt: string;
    notice?: string | null;
    senderName?: string;
  };
  participant?: ChatMember;
  /** Private direct-chat alias for this viewer. The original title stays intact. */
  nickname?: string;
  /** Present only in user-created groups. Includes this member. */
  participants?: ChatMember[];
}

export interface ChatMember {
  id: string;
  displayName: string;
  avatarUrl?: string;
}
