import type { ChatData } from "./office-chat.js";
export type * from "./office-chat.js";
import type { TaskRow, Insight, Poll } from "./operations.js";
export type * from "./operations.js";
/** Contract for the C2T workbench. All rows are projected by the server for ONE active grant. */
export type OfficeRole =
  "X" | "P" | "D" | "S" | "L" | "R" | "H" | "C" | "E" | "B" | "V" | "Y" | "M";
import type { TeamData } from "./office-team.js";
import type { AssistantDraft } from "./office-drafts.js";
export type * from "./office-team.js";
export type * from "./office-drafts.js";
import type { NetworkData } from "./office-network.js";
export type * from "./office-network.js";
export type PageKey =
  | "team"
  | "chats"
  | "tasks"
  | "work"
  | "ai"
  | "knowledge"
  | "queue"
  | "members"
  | "cases"
  | "history"
  | "deals"
  | "network"
  | "needs"
  | "schedule"
  | "invitations"
  | "attendance"
  | "groups"
  | "scores"
  | "surveys"
  | "cohorts"
  | "notices"
  | "community"
  | "cards"
  | "alumni"
  | "report"
  | "staff"
  | "permissions"
  | "audit"
  | "reviews"
  | "portal";
export type AccessProfile = {
  id: string;
  role: OfficeRole;
  title: string;
  name: string;
  description: string;
};
export type OfficeContext = AccessProfile & {
  avatar?: string;
  grant: string;
  cohort: string;
  team?: string;
  language?: string;
  task?: string;
  pages: PageKey[];
  actions: string[];
};
export type WorkSession = {
  setupProfile?: boolean;
  review: boolean;
  user: string;
  name: string;
  contexts: OfficeContext[];
};
export type Course = {
  operationsOwner?: string;
  scoreMode?: "during" | "hidden" | "end";
  scoreReleased?: boolean;
  topicSummary?: boolean;
  id: string;
  label: string;
  number: number;
  course: string;
  capacity: number;
  state: "planning" | "open" | "alumni";
  features: string[];
  starts: string;
  ends: string;
  count: number;
  events: number;
  published: boolean;
  version: number;
  threshold: number;
  maxBonus: number;
  coordinator: string;
};
export type DeskScope = Pick<
  Course,
  "id" | "course" | "label" | "number" | "state" | "starts" | "ends"
> & {
  grant: string;
  count?: number;
  capacity?: number;
  events?: number;
};
export type PersonalTask = Pick<
  TaskRow,
  "id" | "name" | "subject" | "due" | "state" | "offeredToMe" | "waitingFor"
>;
export type StaffChoice = {
  validTo?: string;
  validFrom?: string;
  shift?: { from: string; until: string; note: string };
  activeLoad?: number;
  id: string;
  name: string;
  role: OfficeRole;
  account: string;
  team: string;
  language: string;
};
export type Person = {
  enrolledCohorts?: string[];
  id: string;
  memberId: string;
  code: string;
  student: string;
  name: string;
  contact: string;
  company: string;
  language: string;
  hours: string;
  status: "pending" | "approved" | "suspended";
  owner: string;
  assigned: string;
  rmHandoff?: {
    manager: string;
    name: string;
    by: string;
    sender?: string;
    unstaffed?: boolean;
    at: string;
    note: string;
    inactive?: boolean;
  };
  introduction?: { owner: string; by: string; at: string; sentAt?: string };
  group: string;
  liveGroup: string;
  team: string;
  created: string;
  activated: boolean;
  portalInvitation?: {
    status: "none" | "pending" | "expired" | "revoked" | "accepted";
    issuedAt?: string;
    expiresAt?: string;
  };
  reason: string;
  card: string;
  certificate: string;
  certified: boolean;
  paused?: boolean;
  coverage?: string;
  coverageTo?: string;
  preferred?: string;
  interests?: string;
  lastSeen?: string;
  extraTo?: string;
  accessState?: "failed" | "sent" | "help" | "expired" | "new" | "notified";
  accessUntil?: string;
  accessAt?: string;
};
export type AudienceRow = {
  id: string;
  scope: string;
  cohort: number;
  group: string;
  name: string;
  code: string;
  student: string;
  member: string;
  reachable: boolean;
  assigned: boolean;
  ownerName: string;
};
export type PublicationPreview = { rows: AudienceRow[]; fingerprint: string };
export const materialLimit = 8;
export const materialTypes = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  mp4: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
} as const;
export const materialMaxBytes = (mime: string) =>
  (mime.startsWith("video/") ? 50 : 20) * 1024 * 1024;
export const chatAccept = Object.keys(materialTypes)
  .map((ext) => "." + ext)
  .join(",");
export function chatFileType(name: string, size: number) {
  const ext = name.split(".").at(-1)?.toLowerCase() ?? "";
  if (
    !Object.hasOwn(materialTypes, ext) ||
    name.length <= ext.length + 1 ||
    name.length > 150
  )
    return;
  const mime = materialTypes[ext as keyof typeof materialTypes];
  if (size > 0 && size <= materialMaxBytes(mime)) return mime;
}

export type Meeting = {
  materialFiles?: OfficeAttachment[];
  publishedAt?: string;
  series?: string;
  contact?: string;
  material?: string;
  organizer?: string;
  hostGroup?: string;
  changed?: boolean;
  respond?: boolean;
  shared?: boolean;
  mirror?: boolean;
  id: string;
  title: string;
  venue: string;
  map: string;
  description: string;
  starts: string;
  ends: string;
  target: string;
  capacity: number;
  type: string;
  state: "draft" | "published" | "cancelled" | "done";
  checkin: "open" | "closed" | "waiting";
  paperDue?: boolean;
  version: number;
  required: boolean;
  replyBy: string;
  remindAt: string;
  followUpAt?: string;
};
/** Scoped, read-only facts about this invitation. Never includes message contents. */
export type InvitationOutreach = {
  invitedAt?: string;
  scheduled?: string;
  reminder?: { at: string; read: boolean };
  chat?: { at: string; by: string };
  loggedBy?: string;
  canRemind?: boolean;
};
export type Invite = {
  outreach?: InvitationOutreach;
  shadow?: boolean;
  cohortGroup?: string;
  checkedAt?: string;
  checkedVia?: string;
  working?: { by: string; mine: boolean; until: string };
  id: string;
  event: string;
  person: string;
  rsvp: "yes" | "no" | "pending" | "waitlist" | "info";
  status: "due" | "later" | "unscheduled" | "done" | "review" | "hold";
  delivery: "sent" | "failed" | "pending" | "read";
  owner: string;
  assigned: string;
  due: string;
  attempts: number;
  last: string;
  outcome: string;
  updated: string;
  version: number;
  answerAt?: string;
  attendance: string;
  note?: string;
};
export type Team = {
  id: string;
  name: string;
  count: number;
  limit: number;
  published: number;
  score?: number;
};
export type OfficeAttachment = {
  id: string;
  name: string;
  size: number;
  mime: string;
};
export type Timeline = {
  attachment?: OfficeAttachment;
  id: string;
  person: string;
  type: string;
  text: string;
  at: string;
  by: string;
  event?: string;
  next?: string;
  visible?: boolean;
  topic?: string;
  caseId?: string;
  deal?: string;
  dealAssignment?: string;
  dealReply?: "rm" | "supervisor";
  status?: string;
  request?: string;
  owner?: string;
};
export type CaseItem = {
  source?: "chat" | "member" | "staff" | "reflection" | "split";
  clientRequestId?: string;
  emergencyUntil?: string;
  initiator?: string;
  waiting?: "member" | "team" | "staff";
  offered?: string;
  offeredName?: string;
  toMe?: boolean;
  due?: string;
  event?: string;
  answered?: boolean;
  id: string;
  ref: string;
  subject: string;
  person: string;
  personName: string;
  language: string;
  state: string;
  priority: string;
  category: string;
  owner: string;
  ownerName: string;
  at: string;
  updated: string;
  description: string;
  messages: Timeline[];
  canOpen: boolean;
  canTake: boolean;
  canAnswer: boolean;
  parent?: string;
  type: string;
};
/** Internal RM/supervisor discussion. It is never part of a member or BD view. */
export type HandoffReview = {
  internalTitle?: string;
  waitingFor: "manager" | "rm" | "none";
  messages: {
    id: string;
    by: string;
    at: string;
    text: string;
    file?: OfficeAttachment;
    action: "submit" | "ask" | "reply" | "finish";
  }[];
};
export type Need = {
  followUp?: boolean;
  review?: HandoffReview;
  due?: string;
  recipient?: string;
  recipientName?: string;
  via?: "portal" | "call" | "chat";
  recordedBy?: string;
  confirmedAt?: string;
  memberRequest?: string;
  round?: string;
  id: string;
  person: string;
  subject: string;
  description: string;
  callback: boolean;
  consent: boolean;
  at: string;
  source: string;
  owner: string;
  status: string;
  deal?: string;
  shared?: string;
  until?: string;
  consentBy?: string;
};
export type DealBrief = Partial<
  Record<
    | "company"
    | "industry"
    | "location"
    | "opportunity"
    | "budget"
    | "currency"
    | "timeframe"
    | "decisionMaker"
    | "requirement",
    string
  >
>;
export type Deal = {
  canJoinChat?: boolean;
  released?: { at: string; by: string; reason: string };
  awaitingAcceptance?: boolean;
  assignedAt?: string;
  acceptedAt?: string;
  openedAt?: string;
  rmName?: string;
  brief?: DealBrief;
  paused?: boolean;
  id: string;
  person: string;
  name: string;
  contact: string;
  topic: string;
  description: string;
  owner: string;
  assigned: string;
  stage: string;
  next: string;
  due: string;
  updated: string;
  version: number;
  need: string;
  partner?: string;
  partnerUntil?: string;
  partnerNote?: string;
  value?: number;
  income?: number;
  receipts?: { amount: number; evidence: string; at: string; by: string }[];
  loss?: string;
  contactAllowed?: boolean;
  history: Timeline[];
};
export type Notice = {
  id: string;
  person: string;
  event: string;
  title: string;
  body: string;
  status: string;
  at: string;
  ref: string;
  type: string;
  scheduled?: string;
  attempts: number;
  reason?: string;
  /** Explicit request for new responses. Retained even when a later edit replaces this notice. */
  rsvpResetAt?: string;
  /** A replaced reminder may already have reached the portal before it was retired. */
  sentBeforeReplacement?: boolean;
};
export type Survey = Poll;
export type Mark = {
  id: string;
  event: string;
  person: string;
  group: string;
  points: number;
  bonus: number;
  reason: string;
  state: string;
  version: number;
  by: string;
  published?: number;
};
export type Review = {
  id: string;
  event: string;
  person: string;
  kind: string;
  text: string;
  state: string;
  at: string;
  by: string;
  decision?: string;
  details?: string;
  target?: string;
  newValue?: string;
};
export type Post = {
  member?: string;
  id: string;
  title: string;
  text: string;
  at: string;
  author: string;
  audience: string;
  status: string;
  reason?: string;
};
export type Account = {
  scopes?: Array<{
    id: string;
    role: OfficeRole;
    cohort: string;
    team: string;
    language: string;
    from: string;
    until: string;
    reviewer: string;
    task: string;
  }>;
  protected?: boolean;
  id: string;
  name: string;
  contact: string;
  enabled: boolean;
  roles: string[];
};
export type GrantRow = {
  id: string;
  user: string;
  name: string;
  role: OfficeRole;
  team: string;
  language: string;
  task: string;
  until: string;
  reason: string;
  state: string;
  requester: string;
  reviewer: string;
  requesterId?: string;
  reviewerId?: string;
  appliedBy?: string;
  from: string;
  evidence?: string;
};
export type AuditRow = {
  id: string;
  who: string;
  at: string;
  action: string;
  item: string;
  reason: string;
  role: string;
};
export type Metric = {
  category: string;
  label: string;
  value: number;
  total?: number;
  page?: PageKey;
  filter?: string;
  description?: string;
};
export type MeetingRollup = {
  id: string;
  title: string;
  target: string;
  starts: string;
  invited: number;
  responded: number;
  confirmed: number;
  present: number;
  attendedConfirmed: number;
  absent: number;
  missing: number;
  failed: number;
  due: number;
  later: number;
  review: number;
  unassigned: number;
};
export type TeamLoad = {
  id: string;
  name: string;
  assigned: number;
  due: number;
  late: number;
  unreached: number;
  waiting: number;
};
export type * from "./gradebook.js";
export type KnowledgeSection =
  "about" | "direction" | "rules" | "roles" | "process";
/** One reference for internal staff across cohorts. Revision zero is an example. */
export type OfficeKnowledge = {
  revision: number;
  updatedAt?: string;
  updatedBy?: string;
  sections: Record<KnowledgeSection, string>;
};
// Work queue only. Contact details are fetched on demand by the reviewer.
export type NamedReview = {
  id: string;
  version: string;
  name: string;
  verifiedAt: string;
};

export type OfficeData = {
  namedReviews?: NamedReview[];
  knowledge?: OfficeKnowledge;
  network?: NetworkData;
  team?: TeamData;
  assistantDrafts: AssistantDraft[];
  workDrafts: import("./office-plans.js").SavedWork[];
  gradebook?: import("./gradebook.js").Gradebook;
  chat?: ChatData;
  dealChats?: import("./office-chat.js").ChatThread[];
  tasks: TaskRow[];
  insights?: Insight;
  overall?: {
    people: number;
    enrollments: number;
    events: number;
    groups: number;
  };
  eventStats: MeetingRollup[];
  workloads: TeamLoad[];
  context: OfficeContext;
  version: number;
  now: string;
  cohort: Course;
  courses: Course[];
  people: Person[];
  staff: StaffChoice[];
  meetings: Meeting[];
  invites: Invite[];
  teams: Team[];
  history: Timeline[];
  cases: CaseItem[];
  needs: Need[];
  deals: Deal[];
  notices: Notice[];
  surveys: Survey[];
  marks: Mark[];
  reviews: Review[];
  posts: Post[];
  accounts: Account[];
  grants: GrantRow[];
  audit: AuditRow[];
  metrics: Metric[];
  matrix: {
    role: OfficeRole;
    title: string;
    description: string;
    pages: PageKey[];
    actions: string[];
  }[];
  catalogue: {
    key: string;
    title: string;
    roles: string;
    description: string;
  }[];
};
export type ChatReview = {
  posts: {
    id: string;
    at: string;
    name: string;
    staff: boolean;
    system: boolean;
    text: string;
    hasFile: boolean;
  }[];
  before?: number;
  checkedAt: string;
};
export type AssistantTurn = {
  seq: number;
  thread: string;
  at: string;
  prompt: string;
  answer: AssistantResult;
  hidden?: boolean;
};
export type AssistantThread = {
  thread: string;
  latest: number;
  at: string;
  title: string;
  count: number;
};
export type AssistantStep =
  | "help"
  | "review"
  | "edit"
  | "revise"
  | "chat"
  | "wrongCohort"
  | "unsaved"
  | "proposal";
export type AssistantPreparation =
  | { plan: import("./office-plans.js").WorkPlan; proposal?: never }
  | { proposal: NonNullable<AssistantResult["proposal"]>; plan?: never };
export type AssistantResult = {
  courseIds?: string[];
  knowledgeRevision?: number;
  workAlerts?: boolean;
  conversation?: boolean;
  preparations?: AssistantPreparation[];
  sources?: string[];
  clarify?: boolean;
  overdueOnly?: boolean;
  guidance?:
    "capabilities" | "local" | "model" | "chat" | "correction" | "discussion";
  topic?: string;
  counts?: { label: string; value: number; attention?: boolean }[];
  layout?: "comparison" | "schedule" | "queue" | "notes";
  title: string;
  summary: string;
  items: {
    label: string;
    detail: string;
    metric?: { value: number; total: number };
    view?: PageKey;
    event?: string;
    id?: string;
    tab?: string;
    filter?: string;
  }[];
  localOnly?: boolean;
  plan?: import("./office-plans.js").WorkPlan;
  reviewDrafts?: string[];
  proposal?: {
    kind: "event" | "attendance";
    title?: string;
    venue?: string;
    starts?: string;
    ends?: string;
    type?: string;
    description?: string;
    map?: string;
    event?: string;
    id?: string;
  };
  method?: "extractive" | "local-model";
  model?: string;
  notice?: string;
};
export type CommandResponse = {
  assistantTurn?: AssistantTurn;
  skipped?: { id: string; why: string }[];
  assigned?: { id: string; to: string }[];
  id?: string;
  count?: number;
  message: string;
  duplicate?: boolean;
  version?: number;
};

export type AttendancePreview = {
  person: string;
  title: string;
  starts: string;
  venue: string;
  student: string;
  name: string;
  status: string;
  until: string;
};
