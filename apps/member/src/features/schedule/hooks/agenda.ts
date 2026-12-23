import { useMemberGroup } from "@/state/useMemberGroup";
import { agendaBoundaries, type Appointment } from "@/shared/agenda";
export {
  byStartTime,
  getAgenda,
  isRequiredPending,
  isScheduled,
  isPendingInvitation,
  documentsForSession,
  type Appointment,
} from "@/shared/agenda";
import { useEffect, useState } from "react";
import { communityApi } from "@/api/community";
import { programmeApi } from "@/api/portal";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export function appointmentPath(item: Appointment) {
  const base = "rsvp" in item ? "/events" : "/programme/sessions";
  return `${base}/${encodeURIComponent(item.id)}`;
}

export function useAgendaTime(items: Appointment[]) {
  const [now, setNow] = useState(Date.now);
  let boundary = items.length ? agendaBoundaries(now).tomorrow : Infinity;
  for (const item of items) {
    const start = Date.parse(item.startsAt);
    const end = Date.parse(item.endsAt);
    if ("reflectionClosesAt" in item && item.reflectionClosesAt) {
      const close = Date.parse(item.reflectionClosesAt);
      if (close > now) boundary = Math.min(boundary, close);
    }
    if ("invitation" in item && item.invitation?.closesAt) {
      const deadline = Date.parse(item.invitation.closesAt);
      if (deadline > now) boundary = Math.min(boundary, deadline);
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
  const membership = useMemberGroup();
  const classes = useProgrammeResource(programmeApi.listSessions, true);
  const events = useProgrammeResource(communityApi.listEvents, true);
  const sessions =
    classes.result && "value" in classes.result ? classes.result.value : [];
  const invitations =
    events.result && "value" in events.result
      ? events.result.value.filter(
          (event) => event.category !== "group" || membership.group,
        )
      : [];
  const now = useAgendaTime([...sessions, ...invitations]);
  const failedResources = [classes, events].filter(
    ({ result }) => result && "error" in result,
  );
  return {
    sessions,
    invitations,
    now,
    loading:
      sessions.length === 0 &&
      invitations.length === 0 &&
      (!classes.result || !events.result || !membership.result),
    failed: failedResources.length > 0,
    teamUnavailable: !!membership.result && "error" in membership.result,
    retryTeam: membership.retry,
    retry: () => failedResources.forEach((resource) => resource.retry()),
  };
}
