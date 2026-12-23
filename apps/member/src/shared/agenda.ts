import type {
  ProgrammeSession,
  MemberEvent,
  ProgrammeDocument,
} from "./models";

export type Appointment = ProgrammeSession | MemberEvent;

const day = 86_400_000;
const bangkokOffset = 7 * 3_600_000;

// Programme dates follow Bangkok time, including when members travel.
export function agendaBoundaries(now: number) {
  const local = now + bangkokOffset;
  const tomorrow = (Math.floor(local / day) + 1) * day - bangkokOffset;
  const nextWeek =
    tomorrow + (6 - ((new Date(local).getUTCDay() + 6) % 7)) * day;
  return { tomorrow, nextWeek, followingWeek: nextWeek + 7 * day };
}

// The input is chronological. Never collapse today's remaining appointments
// or force a second tap to discover a single extra appointment.
export function agendaPreview(items: Appointment[], now: number) {
  const { tomorrow } = agendaBoundaries(now);
  const firstLater = items.findIndex(
    (item) => Date.parse(item.startsAt) >= tomorrow,
  );
  const limit = firstLater === -1 ? items.length : Math.max(3, firstLater);
  const rest = items.length > limit + 1 ? items.slice(limit) : [];
  return {
    limit: items.length - rest.length,
    hidden: rest.length,
    required: rest.filter(isRequiredPending).length,
  };
}

export function byStartTime(a: Appointment, b: Appointment) {
  return Date.parse(a.startsAt) - Date.parse(b.startsAt);
}

// A response records attendance intent. It never removes a required activity.
export function isScheduled(item: Appointment) {
  return (
    !("rsvp" in item) ||
    item.required ||
    item.rsvp === "going" ||
    item.invitation?.state === "info" ||
    item.invitation?.state === "waitlist"
  );
}

export function isRequiredPending(item: Appointment) {
  return (
    "rsvp" in item &&
    item.required &&
    item.rsvp === null &&
    (!item.invitation || item.invitation.state === "response")
  );
}

export function isPendingInvitation(event: MemberEvent, now: number) {
  return (
    !event.required &&
    event.rsvp === null &&
    (!event.invitation || event.invitation.state === "response") &&
    Date.parse(event.invitation?.closesAt || event.startsAt) > now
  );
}

export function documentsForSession(
  session: Appointment | undefined,
  documents: ProgrammeDocument[],
) {
  if (!session || !("documentIds" in session)) return [];
  return documents.filter(
    (doc) =>
      session.documentIds.includes(doc.id) || doc.sessionId === session.id,
  );
}

function deadline(session: ProgrammeSession) {
  return session.reflectionClosesAt
    ? Date.parse(session.reflectionClosesAt)
    : Infinity;
}

export function getAgenda(
  sessions: ProgrammeSession[],
  events: MemberEvent[],
  now: number,
) {
  const confirmed = [...sessions, ...events]
    .filter((item) => isScheduled(item) && Date.parse(item.endsAt) > now)
    .sort(byStartTime);
  const pending = events
    .filter((item) => isPendingInvitation(item, now))
    .sort(byStartTime);
  const reflections = sessions
    .filter(
      (session) =>
        (session.reflectionStatus === "pending" ||
          session.reflectionStatus === "draft") &&
        Date.parse(session.endsAt) <= now &&
        deadline(session) > now,
    )
    .sort((a, b) => deadline(a) - deadline(b) || byStartTime(a, b));
  return {
    next: confirmed[0],
    later: [...confirmed.slice(1), ...pending].sort(byStartTime),
    confirmed,
    pending,
    reflections,
  };
}
