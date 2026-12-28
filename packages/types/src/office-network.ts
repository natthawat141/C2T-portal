/** Only data visible under the current role and cohort. Shared projections never carry a contact id. */
export type NetworkLink = { target: string; label: string };
export type NetworkNode = {
  id: string;
  kind: "contact" | "member" | "shared" | "referral";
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
};
export type NetworkData = {
  archived?: { id: string; name: string; company: string; version: number }[];
  nodes: NetworkNode[];
  requests: NetworkRequest[];
};
