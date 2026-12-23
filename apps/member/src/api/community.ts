import type { SocialLink } from "@c2t/types/social-links";
import {
  previewGroup,
  previewSchedule,
  programmePublished,
} from "./memberPreview";
import type {
  Audience,
  FeedReaction,
  FeedPost,
  MemberEvent,
} from "../shared/models";
export type {
  Audience,
  FeedReaction,
  FeedPost,
  FeedComment,
  MemberEvent,
} from "../shared/models";
import {
  sqliteMode,
  apiRequest,
  PortalApiError,
  type Feedback,
} from "./portal";
import type { Language, VisibilityOption } from "./types";

export type RelationshipAction =
  | "request"
  | "accept"
  | "decline"
  | "cancel"
  | "unfriend"
  | "block"
  | "unblock";
export type ReportReason = "spam" | "privacy" | "harassment" | "other";
export type ProfileAudience = "members_only" | "friends" | "hidden";
export interface EditableProfile {
  contactDetails?: import("@c2t/types/contact-details").ContactDetails;
  cover?: "bridge" | "garden" | "roundtable" | "river";
  coverPosition?: number;
  locationAudience?: ProfileAudience;
  bioAudience?: ProfileAudience;
  socialAudience?: ProfileAudience;
  socialLinks?: SocialLink[];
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

export interface StudentCard {
  displayName: string;
  studentId: string;
}

export interface ActiveMembershipCard extends StudentCard {
  cardAudience: "hidden" | "friends";
  cardNumber: string;
  position: string;
  avatarUrl: string;
  cohortLabel: string;
  tierLabel: string;
  membershipNumber: string;
  status: "active";
}

export type MembershipCard =
  ActiveMembershipCard | { status: "revoked" | "not_eligible" };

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

export interface DirectoryMemberProfile extends DirectoryMember {
  cover?: EditableProfile["cover"];
  coverPosition?: number;
  socialLinks?: SocialLink[];
  recent: FeedPost[];
  studentCard?: StudentCard;
}

export interface MemberGroup {
  memberCount?: number;
  cohortLabel: string;
  rankingStatus?: "pending" | "published";
  rankingUpdatedAt?: string;
  leaderboard: { groupId?: string; title: string; score: number }[];
  history: {
    reason: "attendance" | "opening";
    title?: string;
    delta: number;
    occurredAt?: string;
  }[];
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
  listEvents: (signal?: AbortSignal) =>
    sqliteMode
      ? Promise.resolve<MemberEvent[]>([])
      : get<MemberEvent[]>("/events", signal).then(previewSchedule),
  getEvent: (id: string, signal?: AbortSignal) =>
    programmePublished
      ? get<MemberEvent>(`/events/${encodeURIComponent(id)}`, signal)
      : Promise.reject(new PortalApiError(404)),
  saveRsvp: (id: string, status: "going" | "not_going", version?: number) =>
    write<MemberEvent>(`/events/${encodeURIComponent(id)}/rsvp`, "PUT", {
      status,
      version,
    }),
  listPosts: (signal?: AbortSignal) =>
    sqliteMode
      ? Promise.resolve<FeedPost[]>([])
      : get<FeedPost[]>("/feed", signal),
  publishPost: (text: string, photo?: string, audience: Audience = "club") =>
    write<FeedPost>("/feed", "POST", { text, photo, audience }),
  editPost: (id: string, text: string) =>
    write<FeedPost>(`/feed/${encodeURIComponent(id)}`, "PUT", { text }),
  deletePost: (id: string) =>
    apiRequest<void>(`/community/feed/${encodeURIComponent(id)}`, {
      method: "DELETE",
    }),
  getMember: (id: string, signal?: AbortSignal) =>
    get<DirectoryMemberProfile>(`/members/${encodeURIComponent(id)}`, signal),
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
    sqliteMode
      ? Promise.resolve<AttendanceRecord[]>([])
      : get<AttendanceRecord[]>("/attendance", signal).then(previewSchedule),
  getGroup: (signal?: AbortSignal) =>
    sqliteMode
      ? get<MemberGroup | null>("/group", signal)
      : get<MemberGroup | null>("/group", signal).then(previewGroup),
  listMembers: (signal?: AbortSignal) =>
    get<DirectoryMember[]>("/members", signal),
};
