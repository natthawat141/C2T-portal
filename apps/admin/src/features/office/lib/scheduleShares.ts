import type { InternalMessage } from "@c2t/types/office";
import { dateTime, time } from "./context";
import { workDate } from "./workCalendar";

export function latestShares(messages: InternalMessage[] = []) {
  const latest = new Map<string, { version: number; at: string }>();
  for (const { schedule, at } of messages) {
    if (!schedule) continue;
    for (const slot of [schedule, ...(schedule.occurrences ?? [])]) {
      if ((latest.get(slot.event)?.version ?? 0) < slot.version)
        latest.set(slot.event, { version: slot.version, at });
    }
  }
  return latest;
}

export const draftTime = (start: string, end: string) =>
  dateTime(start) +
  "–" +
  (workDate(start) === workDate(end) ? time(end) : dateTime(end)) +
  " น.";
