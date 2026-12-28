/** Only data visible under the current role and cohort. Shared projections never carry a contact id. */
export type NetworkLink = {
  target: string;
  label: string;
  id?: string;
  level?: string;
  source?: string;
  start?: string;
  end?: string;
  detail?: string;
};
export type NetworkEvent = {
  id: string;
  at: string;
  by: string;
  text: string;
  date?: string;
  outcome?: "introduced" | "unreachable" | "declined";
};
export type NetworkAvailability = "ready" | "check" | "closed";
export type NetworkNode = {
  id: string;
  kind:
    | "contact"
    | "member"
    | "shared"
    | "referral"
    | "person"
    | "organization"
    | "route";
  personal?: {
    version: number;
    topic: string;
    place: string;
    lastContact?: string;
    note?: string;
    links: NetworkLink[];
  };
  central?: boolean;
  via?: string;
  former?: boolean;
  channel?: string;
  source?: string;
  need?: string;
  aliases?: string;
  primary?: string;
  backup?: string;
  backupName?: string;
  availability?: NetworkAvailability;
  events?: NetworkEvent[];
  canRequest?: boolean;
  contributed?: boolean;
  owner: string; // Display name of the coordinator
  topic: string;
  place: string;
  version: number;
  name?: string;
  company?: string;
  position?: string;
  note?: string;
  lastContact?: string; // YYYY-MM-DD
  shared?: boolean;
  links?: NetworkLink[];
  deals?: string[]; // IDs from authorized, still active deals
  enrollment?: string; // Root only, current cohort
  profileCohort?: string;
  cohorts?: {
    id: string;
    number: number;
    alumni: boolean;
    topic?: string;
    place?: string;
  }[];
};
export type NetworkRequest = {
  id: string;
  node: string;
  topic: string;
  incoming: boolean;
  other: string;
  message: string;
  at: string;
  status: "pending" | "accepted" | "declined";
  reply?: string;
  repliedAt?: string;
  central?: boolean;
  outcome?: "introduced" | "unreachable" | "declined";
};
export type NetworkData = {
  archived?: { id: string; name: string; company: string; version: number }[];
  gaps?: {
    id: string;
    topic: string;
    place: string;
    count: number;
    at: string;
  }[];
  coordinators?: { id: string; name: string }[];
  nodes: NetworkNode[];
  requests: NetworkRequest[];
};

/** Commands use the current node id and version for edits. */
export type NetworkCentralInput = {
  kind: "person" | "organization" | "member" | "route";
  id?: string;
  version?: number;
  name?: string;
  company?: string;
  position?: string;
  topic?: string;
  place?: string;
  need?: string;
  aliases?: string;
  channel?: string;
  source?: string;
  note?: string;
  lastContact?: string;
  primary?: string;
  backup?: string;
  via?: string;
  availability?: NetworkAvailability;
};
export type NetworkCommands = {
  "network.central": NetworkCentralInput;
  "network.contribute": {
    id: string;
    version: number;
    topic: string;
    place: string;
    channel: string;
    confirm: boolean;
  };
  "network.link": { id: string; version: number; link: NetworkLink };
  "network.gap": { topic: string; place?: string };
  "network.log": { id: string; version: number; text: string; date: string };
  "network.import": { rows: NetworkCentralInput[]; confirm: boolean };
  "network.outcome": {
    id: string;
    outcome: NonNullable<NetworkRequest["outcome"]>;
  };
};
