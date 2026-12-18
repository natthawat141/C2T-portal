import { apiRequest, type Feedback } from "./portal";
import type { Language, VisibilityOption } from "./types";

export interface MemberEvent {
  category: "programme" | "group" | "networking";
  required: boolean;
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
export type RelationshipAction =
  "request" | "accept" | "decline" | "cancel" | "block" | "unblock";
export type ReportReason = "spam" | "privacy" | "harassment" | "other";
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

export type ProfileAudience = "members_only" | "friends" | "hidden";
export interface EditableProfile {
  cover?: "bridge" | "garden" | "roundtable" | "river";
  coverPosition?: number;
  locationAudience?: ProfileAudience;
  bioAudience?: ProfileAudience;
  career?: import("./types").CareerOption;
  gender?: import("./types").GenderOption;
  genderSelfText?: string;
  industry?: string;
  interestsTopics?: string;
  networkingGoals?: string;
  avatarUrl?: string;
  displayName: string;
  organization: string;
  position: string;
  location: string;
  profileBio: string;
  birthDate: string | null;
  preferredLanguage: Language;
  visibility: VisibilityOption;
}

export interface AccountProfile extends EditableProfile {
  avatarUrl: string;
  registeredName: string;
  cohortLabel: string;
  tierLabel: string;
}

export interface MembershipCard {
  studentId?: string;
  cardNumber: string;
  position: string;
  avatarUrl: string;
  displayName: string;
  cohortLabel: string;
  tierLabel: string;
  membershipNumber: string;
  status: "active" | "revoked" | "not_eligible";
}

export interface AttendanceRecord {
  sessionId: string;
  title: string;
  startsAt: string;
  status: "present" | "absent" | "upcoming";
}

export interface DirectoryMember {
  avatarUrl?: string;
  id: string;
  displayName: string;
  relationship: "none" | "incoming" | "outgoing" | "friends" | "blocked";
  canMessage: boolean;
  position?: string;
  organization?: string;
  cohortLabel?: string;
  memberNumber?: string;
  profileBio?: string;
  location?: string;
  industry?: string;
  career?: string;
  chatThreadId?: string;
}

export interface MemberGroup {
  cohortLabel: string;
  leaderboard: { title: string; score: number }[];
  history: { reason: "attendance" | "opening"; delta: number }[];
  id: string;
  title: string;
  description: string;
  chatThreadId: string;
  members: DirectoryMember[];
}

function get<T>(path: string, signal?: AbortSignal) {
  return apiRequest<T>(`/community${path}`, { signal });
}

function write<T>(path: string, method: "PUT" | "POST", body: unknown) {
  return apiRequest<T>(`/community${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

export const communityApi = {
  createEvent: (
    input: Pick<
      MemberEvent,
      "title" | "venue" | "description" | "startsAt" | "endsAt"
    >,
  ) => write<MemberEvent>("/events", "POST", input),
  getFeedback: (id: string, signal?: AbortSignal) =>
    get<Feedback | null>(`/events/${encodeURIComponent(id)}/feedback`, signal),
  saveFeedback: (id: string, input: Feedback) =>
    write<Feedback>(`/events/${encodeURIComponent(id)}/feedback`, "PUT", input),
  listEvents: (signal?: AbortSignal) => get<MemberEvent[]>("/events", signal),
  getEvent: (id: string, signal?: AbortSignal) =>
    get<MemberEvent>(`/events/${encodeURIComponent(id)}`, signal),
  saveRsvp: (id: string, status: "going" | "not_going") =>
    write<MemberEvent>(`/events/${encodeURIComponent(id)}/rsvp`, "PUT", {
      status,
    }),
  listPosts: (signal?: AbortSignal) => get<FeedPost[]>("/feed", signal),
  publishPost: (text: string, photo?: string, audience: Audience = "club") =>
    write<FeedPost>("/feed", "POST", { text, photo, audience }),
  editPost: (id: string, text: string) =>
    write<FeedPost>(`/feed/${encodeURIComponent(id)}`, "PUT", { text }),
  deletePost: (id: string) =>
    apiRequest<void>(`/community/feed/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getMember: (id: string, signal?: AbortSignal) =>
    get<DirectoryMember & { recent: FeedPost[] }>(
      `/members/${encodeURIComponent(id)}`,
      signal,
    ),
  changeRelationship: (id: string, action: RelationshipAction) =>
    write<void>(`/members/${encodeURIComponent(id)}/relationship`, "PUT", {
      action,
    }),
  report: (kind: "feed" | "members", id: string, reason: ReportReason) =>
    write<{ id: string }>(
      `/${kind}/${encodeURIComponent(id)}/reports`,
      "POST",
      { reason },
    ),
  getPostPhoto: (id: string, signal?: AbortSignal) =>
    get<{ photo: string }>(`/feed/${encodeURIComponent(id)}/photo`, signal),
  setLiked: (id: string, liked: boolean, reaction?: FeedReaction) =>
    write<FeedPost>(`/feed/${encodeURIComponent(id)}/like`, "PUT", {
      liked,
      reaction,
    }),
  postComment: (id: string, text: string) =>
    write<FeedPost>(`/feed/${encodeURIComponent(id)}/comments`, "POST", {
      text,
    }),
  getProfile: (signal?: AbortSignal) => get<AccountProfile>("/profile", signal),
  saveProfile: (profile: EditableProfile) =>
    write<AccountProfile>("/profile", "PUT", profile),
  getCard: (signal?: AbortSignal) =>
    get<MembershipCard>("/membership-card", signal),
  listAttendance: (signal?: AbortSignal) =>
    get<AttendanceRecord[]>("/attendance", signal),
  getGroup: (signal?: AbortSignal) => get<MemberGroup | null>("/group", signal),
  listMembers: (signal?: AbortSignal) =>
    get<DirectoryMember[]>("/members", signal),
};
