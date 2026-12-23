/** All identifiers in this projection refer to active staff scopes, never members. */
export type TeamPeer = {
  id: string;
  name: string;
  title: string;
  team?: string;
  assignable: boolean;
  sharedCases: string[];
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
  read?: string;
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
  messages: InternalMessage[];
  jobs: BoardJob[];
  unread: number;
  waiting: number;
};
