import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { ProgrammeFeedback } from "./ProgrammeFeedback";
import { ProgrammeEventForm } from "./ProgrammeEventForm";
import { useCallback, useState } from "react";
import {
  ArrowLeft,
  Plus,
  Ticket,
  ArrowUpRight,
  CalendarClock,
  Check,
  MapPin,
} from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import {
  communityApi,
  type MemberEvent,
  type MembershipCard,
} from "@/api/community";
import cityCover from "@/assets/art/sino-thai-skyline-hero.png";
import riverCover from "@/assets/art/sino-thai-welcome-arrival.png";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { cn } from "@/lib/utils";
import { CommunityPanel } from "./CommunityContent";
import { ProgrammeHeader } from "./ProgrammeHeader";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

function EventCover({
  event,
  detail = false,
}: {
  event: MemberEvent;
  detail?: boolean;
}) {
  const { language } = useI18n();
  const isRiver = event.coverStyle === "river";

  return (
    <div
      className={cn(
        "relative isolate overflow-hidden rounded-xl bg-cuw-blue-soft",
        detail ? "aspect-[5/4]" : "aspect-[2/1] sm:aspect-[2.5/1]",
      )}
    >
      <img
        src={isRiver ? riverCover : cityCover}
        alt=""
        className={cn(
          "absolute inset-0 size-full object-cover",
          isRiver ? "object-[center_55%]" : "object-[center_65%]",
        )}
      />
      <div
        className={cn(
          "absolute inset-0 bg-linear-to-tr",
          isRiver
            ? "from-[#112943]/55 to-transparent"
            : "from-[#172c43]/30 to-transparent",
        )}
      />
      <time
        dateTime={event.startsAt}
        className="absolute bottom-3 left-3 flex min-w-15 flex-col items-center rounded-lg bg-white px-2.5 py-2 text-cuw-navy shadow-sm sm:bottom-4 sm:left-4"
      >
        <span className="text-xs leading-4">
          {formatCommunityDate(event.startsAt, language, { month: "short" })}
        </span>
        <span className="text-xl leading-6 font-semibold tabular-nums">
          {formatCommunityDate(event.startsAt, language, { day: "2-digit" })}
        </span>
      </time>
    </div>
  );
}

function EventMeta({ event }: { event: MemberEvent }) {
  const { language } = useI18n();
  const startDay = formatCommunityDate(event.startsAt, language, {
    dateStyle: "short",
  });
  const endDay = formatCommunityDate(event.endsAt, language, {
    dateStyle: "short",
  });

  return (
    <div className="space-y-2.5 text-sm leading-5 text-cuw-secondary">
      <div className="flex items-start gap-2.5">
        <CalendarClock
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-cuw-blue"
        />
        <span>
          <time dateTime={event.startsAt}>
            {formatCommunityDate(event.startsAt, language, {
              dateStyle: "medium",
              timeStyle: "short",
            })}
          </time>
          {" – "}
          <time dateTime={event.endsAt}>
            {formatCommunityDate(
              event.endsAt,
              language,
              startDay === endDay
                ? { timeStyle: "short" }
                : { dateStyle: "medium", timeStyle: "short" },
            )}
          </time>
        </span>
      </div>
      <p className="flex items-start gap-2.5">
        <MapPin
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-cuw-blue"
        />
        <span className="[overflow-wrap:anywhere]">{event.venue}</span>
      </p>
    </div>
  );
}

function EventType({ event }: { event: MemberEvent }) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  return (
    <p className="text-sm font-medium text-cuw-blue">
      {t[event.category]} · {event.required ? t.required : t.optional}
    </p>
  );
}

function EventRsvp({
  event,
  prominent = false,
  onChange,
}: {
  event: MemberEvent;
  prominent?: boolean;
  onChange?: () => void;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = programmeCopy[language];
  const [rsvp, setRsvp] = useState(event.rsvp);
  const [status, setStatus] = useState<"ready" | "saving" | "error">("ready");
  const [confirm, setConfirm] = useState(false);
  const going = rsvp === "going";
  const canRsvp = Date.parse(event.startsAt) > Date.now();
  async function handleRsvp() {
    if (status === "saving") return;
    if (going && !confirm) {
      setConfirm(true);
      return;
    }
    setStatus("saving");
    try {
      setRsvp(
        (await communityApi.saveRsvp(event.id, going ? "not_going" : "going"))
          .rsvp,
      );
      setStatus("ready");
      setConfirm(false);
      onChange?.();
    } catch {
      setStatus("error");
    }
  }
  return (
    <div className="flex w-full min-w-0 flex-wrap items-center gap-2">
      <span
        role="status"
        className={cn(
          "inline-flex items-center gap-1.5 text-sm font-medium",
          going ? "text-cuw-green" : "text-cuw-secondary",
        )}
      >
        {going && <Check className="size-4" aria-hidden />}
        {going
          ? copy.going
          : rsvp
            ? copy.notGoing
            : canRsvp
              ? t.pending
              : copy.rsvpClosed}
      </span>
      {canRsvp && (
        <>
          {confirm && (
            <p className="w-full text-sm text-cuw-secondary">{t.cancel}</p>
          )}
          <Button
            className={cn(
              "h-auto min-h-11 max-w-full whitespace-normal",
              prominent ? "w-full" : "ml-auto",
            )}
            variant={
              confirm
                ? "destructive"
                : going || !prominent
                  ? "outline"
                  : "default"
            }
            disabled={status === "saving"}
            onClick={() => void handleRsvp()}
          >
            {status === "saving"
              ? copy.saving
              : confirm
                ? t.confirm
                : going
                  ? copy.cancelRsvp
                  : copy.goingAction}
          </Button>
          {confirm && (
            <Button
              variant="ghost"
              disabled={status === "saving"}
              className="h-auto min-h-11 max-w-full whitespace-normal"
              onClick={() => {
                setConfirm(false);
                setStatus("ready");
              }}
            >
              {t.stay}
            </Button>
          )}
          {going && prominent && !confirm && (
            <Button variant="link" asChild className="w-full">
              <Link to="/events?passes=1">
                <Ticket />
                {t.passes}
              </Link>
            </Button>
          )}
        </>
      )}
      {status === "error" && (
        <p role="alert" className="w-full text-sm text-cuw-red-text">
          {copy.saveError}
        </p>
      )}
    </div>
  );
}

function EventCard({
  event,
  pass,
  reload,
}: {
  event: MemberEvent;
  pass?: MembershipCard;
  reload: () => void;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = programmeCopy[language];
  return (
    <article className="flex min-w-0 flex-col rounded-cuw-12 border border-cuw-line bg-white p-3 sm:p-4">
      <EventCover event={event} />
      <div className="space-y-3 px-1 py-4">
        <h2 className="text-xl font-semibold tracking-[-0.025em] text-cuw-navy [overflow-wrap:anywhere]">
          {event.title}
        </h2>
        <EventType event={event} />
        <EventMeta event={event} />
        {pass && (
          <div className="space-y-1 border-t border-dashed border-cuw-line pt-3 text-sm text-cuw-navy [overflow-wrap:anywhere]">
            <p className="font-semibold">{pass.displayName}</p>
            <p>{pass.membershipNumber}</p>
            <p className="text-cuw-secondary">{t.previewPass}</p>
          </div>
        )}
      </div>
      <div className="mt-auto space-y-3 border-t border-cuw-line pt-3">
        <EventRsvp event={event} onChange={reload} />
        <Button asChild className="min-h-11 w-full">
          <Link to={`/events/${encodeURIComponent(event.id)}`}>
            {copy.viewEvent}
            <ArrowUpRight aria-hidden="true" />
          </Link>
        </Button>
      </div>
    </article>
  );
}

function EventPasses({
  events,
  reload,
}: {
  events: MemberEvent[];
  reload: () => void;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  const card = useProgrammeResource(communityApi.getCard);
  const passes = events.filter(
    (event) => event.rsvp === "going" && Date.parse(event.endsAt) > Date.now(),
  );
  return (
    <>
      <Button asChild variant="link">
        <Link to="/events">
          <ArrowLeft />
          {communityCopy[language].backToEvents}
        </Link>
      </Button>
      {passes.length ? (
        <ResourceBody resource={card}>
          {(pass) => (
            <div className="grid gap-4 md:grid-cols-2">
              {passes.map((event) => (
                <EventCard
                  key={event.id}
                  event={event}
                  pass={pass}
                  reload={reload}
                />
              ))}
            </div>
          )}
        </ResourceBody>
      ) : (
        <CommunityPanel>
          <p className="text-sm text-cuw-secondary">{t.noPass}</p>
        </CommunityPanel>
      )}
    </>
  );
}

export function EventsPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = programmeCopy[language];
  const [params, setParams] = useSearchParams();
  const category = params.get("category");
  const passes = params.has("passes");
  const create = params.get("create") === "group";
  const resource = useProgrammeResource(communityApi.listEvents);
  const filters = [
    ["", memberCopy[language].allSessions],
    ["programme", t.programme],
    ["group", t.group],
    ["networking", t.networking],
  ];
  return (
    <div className="space-y-4 sm:space-y-5">
      <ProgrammeHeader
        title={passes ? t.passes : copy.events}
        description={copy.eventsSummary}
      />
      {create ? (
        <ProgrammeEventForm />
      ) : (
        <>
          {!passes && (
            <div className="flex flex-wrap items-center justify-between gap-2 sm:rounded-cuw-12 sm:border sm:border-cuw-line sm:bg-white sm:px-4 sm:py-2">
              <select
                className="h-11 min-w-0 max-w-[54%] flex-1 rounded-lg border border-cuw-line bg-white px-2 text-base font-medium text-cuw-navy min-[640px]:hidden"
                aria-label={copy.events}
                value={category ?? ""}
                onChange={(e) =>
                  setParams(e.target.value ? { category: e.target.value } : {})
                }
              >
                {filters.map(([key, label]) => (
                  <option key={key} value={key}>
                    {key
                      ? label
                      : { en: "All events", th: "ทุกกิจกรรม", zh: "所有活动" }[
                          language
                        ]}
                  </option>
                ))}
              </select>
              <div
                role="group"
                aria-label={copy.events}
                className="hidden gap-1 min-[640px]:flex min-[640px]:flex-wrap"
              >
                {filters.map(([key, label]) => (
                  <Button
                    variant="ghost"
                    key={key}
                    className="min-h-11 px-2 text-[13px] aria-pressed:bg-cuw-blue-soft aria-pressed:text-cuw-blue sm:px-3"
                    aria-pressed={key === (category ?? "")}
                    onClick={() => setParams(key ? { category: key } : {})}
                  >
                    {label}
                  </Button>
                ))}
              </div>
              <Button variant="link" asChild className="min-h-11 px-2">
                <Link to="/events?passes=1">
                  <Ticket />
                  {t.passes}
                </Link>
              </Button>
            </div>
          )}
          {category === "group" && (
            <Button asChild className="min-h-11">
              <Link to="/events?create=group">
                <Plus />
                {t.create}
              </Link>
            </Button>
          )}
          <ResourceBody resource={resource}>
            {(events) => {
              if (passes)
                return <EventPasses events={events} reload={resource.retry} />;
              const visible = events
                .filter(
                  (event) =>
                    (!category || event.category === category) &&
                    Date.parse(event.endsAt) > Date.now(),
                )
                .sort(
                  (a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt),
                );
              const months = new Map<string, MemberEvent[]>();
              for (const event of visible) {
                const key = formatCommunityDate(event.startsAt, language, {
                  month: "long",
                  year: "numeric",
                });
                months.set(key, [...(months.get(key) ?? []), event]);
              }
              return visible.length ? (
                [...months].map(([month, items]) => (
                  <section key={month}>
                    <h2 className="mb-3 text-lg font-semibold text-cuw-navy">
                      {month}
                    </h2>
                    <div className="grid gap-4 md:grid-cols-2 sm:gap-5">
                      {items.map((event) => (
                        <EventCard
                          event={event}
                          key={event.id}
                          reload={resource.retry}
                        />
                      ))}
                    </div>
                  </section>
                ))
              ) : (
                <CommunityPanel>
                  <p className="text-sm leading-6 text-cuw-secondary">
                    {copy.noEvents}
                  </p>
                </CommunityPanel>
              );
            }}
          </ResourceBody>
        </>
      )}
    </div>
  );
}

export function EventDetailPage() {
  const { eventId = "" } = useParams();
  const { language } = useI18n();
  const copy = communityCopy[language];
  const load = useCallback(
    (signal: AbortSignal) => communityApi.getEvent(eventId, signal),
    [eventId],
  );
  const resource = useProgrammeResource(load);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-3.5">
      <Button asChild variant="link" className="min-h-11 px-0">
        <Link to="/events">
          <ArrowLeft aria-hidden="true" />
          {copy.backToEvents}
        </Link>
      </Button>
      <ResourceBody resource={resource} missingMessage={copy.eventUnavailable}>
        {(event) => (
          <div className="grid items-start gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-8 lg:gap-11">
            <EventCover event={event} detail />
            <div className="min-w-0 space-y-5">
              <header className="space-y-4">
                <h1 className="text-[clamp(1.85rem,5vw,3rem)] leading-[1.12] font-semibold tracking-[-0.04em] text-cuw-navy [overflow-wrap:anywhere]">
                  {event.title}
                </h1>
                <EventType event={event} />
                <EventMeta event={event} />
              </header>
              <section
                className="rounded-cuw-12 border border-cuw-line bg-white p-4 sm:p-5"
                aria-labelledby="registration-title"
              >
                <h2
                  id="registration-title"
                  className="text-base font-semibold text-cuw-navy"
                >
                  {copy.eventRegistration}
                </h2>
                <p className="mb-3 mt-1 text-sm leading-6 text-cuw-secondary">
                  {copy.eventRegistrationSummary}
                </p>
                <EventRsvp key={event.id} event={event} prominent />
              </section>
              <section
                className="border-t border-cuw-line pt-4"
                aria-labelledby="event-about-title"
              >
                <h2
                  id="event-about-title"
                  className="text-base font-semibold text-cuw-navy"
                >
                  {copy.eventAbout}
                </h2>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-7 text-cuw-secondary [overflow-wrap:anywhere]">
                  {event.description}
                </p>
                {event.agenda && (
                  <>
                    <h2 className="mt-4 font-semibold">
                      {programmeCopy[language].agenda}
                    </h2>
                    <ul className="mt-2 space-y-2 text-sm text-cuw-secondary">
                      {event.agenda.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </>
                )}
              </section>
              {event.category === "networking" &&
                Date.parse(event.endsAt) <= Date.now() && (
                  <ProgrammeFeedback kind="network" id={event.id} />
                )}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <Link to="/chats/rm-concierge">
                    {programmeCopy[language].rm}
                  </Link>
                </Button>
                <Button asChild variant="link">
                  <Link to="/programme">
                    {memberCopy[language].viewSchedule}
                  </Link>
                </Button>
              </div>
            </div>
          </div>
        )}
      </ResourceBody>
    </div>
  );
}
