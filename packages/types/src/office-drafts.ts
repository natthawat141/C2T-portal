import type { Meeting } from "./office.js";

/** An editable proposal for this course. Event details stay in the schedule. */
export type AssistantDraft = Pick<
  Meeting,
  "title" | "type" | "venue" | "starts" | "ends" | "description" | "map"
> & {
  id: string;
  event: string;
  kind: "event" | "attendance";
  revision: number;
  by: string;
  at: string;
  count: number;
};
