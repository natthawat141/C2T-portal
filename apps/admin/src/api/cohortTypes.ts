import type { SessionImpact } from "@c2t/types";
import type { Role } from "@c2t/permissions";
import type { AccessStatus, Cohort } from "@c2t/types";

export type Deal = {
  brief?: import("@c2t/types/office").DealBrief;
  paused?: boolean;
  id: string;
  topic: string;
  displayName: string;
  contact: string;
  version: number;
  stage: "new" | "contacted" | "negotiating" | "won" | "lost";
  canEdit: boolean;
  canTransfer: boolean;
  nextStep: string | null;
  nextAt: string | null;
  updatedAt: string;
  createdAt: string;
  owner: string | null;
  mine: boolean;
  history: {
    action: string;
    occurredAt: string;
    who?: string;
    previousOwner?: string;
    owner?: string;
    stage?: string;
    previousStage?: string;
    outcome?: string | null;
    nextStep?: string | null;
    nextAt?: string | null;
  }[];
};

type CallOutcome = "confirmed" | "unavailable" | "retry";
type Target = { enrollmentId: string; sessionId: string; version: number };
export type Mark = Target & { points: number; published: boolean };
export type Call = Target & { outcome: CallOutcome; nextAt: string | null };
type OperationData = {
  calls: Call[];
  callHistory?: {
    id: string;
    enrollmentId: string;
    session: string;
    at: string;
    outcome: CallOutcome;
  }[];
  openAppeals: number;
  pendingTeamScores: string[];
  scoringRosters: {
    sessionId: string;
    enrollmentIds: string[];
    legacy: boolean;
  }[];
  marks: Mark[];
  deals: Deal[];
  dealOwners: { id: string; contact: string }[];
};

export type Person = {
  id: string;
  name: string;
  contact?: string;
  canContact: boolean;
  team?: string;
  rmGrantId?: string | null;
  openCases?: number;
  studentId: string | null;
  status: Exclude<AccessStatus, "not_invited">;
};
export type Meeting = {
  impact?: SessionImpact;
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  publishedAt: string | null;
};
type Ticket = {
  resolvedAt?: string | null;
  answer?: string;
  messages?: { id: string; author: string; text: string; createdAt: string }[];
  id: string;
  name?: string;
  subject?: string;
  description?: string;
  category: string;
  language: string;
  createdAt: string;
  canAssign: boolean;
  canTake: boolean;
  expectedOwner?: string;
  reference: string;
  status: "received" | "in_progress" | "resolved";
};
export type Detail = Cohort &
  OperationData & {
    referrals: {
      nextAt: string | null;
      id: string;
      enrollmentId: string;
      stage: string;
      owner: string | null;
    }[];
    members: Person[];
    sessions: Meeting[];
    requests: Ticket[];
    resolvedCount: number;
    history: { id: string; action: string; occurredAt: string }[];
    roles: Role[];
    rmOptions: {
      id: string;
      team: string;
      administrator: { contact: string };
    }[];
    summary?: { learners: number; classes: number; open: number };
    reviews: {
      id: string;
      kind: "suspend" | "restore" | "unpublish";
      entityId: string;
      reason: string;
      state: string;
      canReview: boolean;
      canApply: boolean;
    }[];
  };
