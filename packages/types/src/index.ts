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
