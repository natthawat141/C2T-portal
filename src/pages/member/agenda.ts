import { useEffect, useState } from "react";
import { communityApi, type MemberEvent } from "@/api/community";
import { programmeApi, type ProgrammeSession } from "@/api/portal";
import { useProgrammeResource } from "./useProgrammeResource";

export type Appointment = ProgrammeSession | MemberEvent;

export function byStartTime(a: Appointment, b: Appointment) {
  return Date.parse(a.startsAt) - Date.parse(b.startsAt);
}

export function appointmentPath(item: Appointment) {
  const base = "rsvp" in item ? "/events" : "/programme/sessions";
  return `${base}/${encodeURIComponent(item.id)}`;
}

export function getAgenda(
  sessions: ProgrammeSession[],
  events: MemberEvent[],
  now: number,
) {
  const agenda = [...sessions, ...events]
    .filter((item) => {
      if (Date.parse(item.endsAt) <= now) return false;
      if (!("rsvp" in item)) return true;
      return (
        item.rsvp === "going" ||
        (item.rsvp === null && Date.parse(item.startsAt) > now)
      );
    })
    .sort(byStartTime);

  // A pending invitation may occur before the next confirmed appointment.
  const next = agenda.find(
    (item) => !("rsvp" in item) || item.rsvp === "going",
  );
  return { next, later: agenda.filter((item) => item !== next) };
}

function useAgendaTime(items: Appointment[]) {
  const [now, setNow] = useState(Date.now);
  let boundary = Infinity;
  for (const item of items) {
    const start = Date.parse(item.startsAt);
    const end = Date.parse(item.endsAt);
    if ("reflectionClosesAt" in item && item.reflectionClosesAt) {
      const close = Date.parse(item.reflectionClosesAt);
      if (close > now) boundary = Math.min(boundary, close);
    }
    if (start > now) boundary = Math.min(boundary, start);
    if (end > now) boundary = Math.min(boundary, end);
  }

  useEffect(() => {
    if (!Number.isFinite(boundary)) return;
    const refresh = () => setNow(Date.now());
    // A browser timeout cannot exceed a signed 32-bit millisecond delay.
    const timer = window.setTimeout(
      refresh,
      Math.min(boundary - Date.now(), 2_147_483_647),
    );
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [boundary, now]);

  return now;
}

export function useMemberAgenda() {
  const classes = useProgrammeResource(programmeApi.listSessions);
  const events = useProgrammeResource(communityApi.listEvents);
  const sessions =
    classes.result && "value" in classes.result ? classes.result.value : [];
  const invitations =
    events.result && "value" in events.result ? events.result.value : [];
  const now = useAgendaTime([...sessions, ...invitations]);
  const failedResources = [classes, events].filter(
    ({ result }) => result && "error" in result,
  );
  return {
    sessions,
    invitations,
    now,
    loading: !classes.result || !events.result,
    failed: failedResources.length > 0,
    retry: () => failedResources.forEach((resource) => resource.retry()),
  };
}
