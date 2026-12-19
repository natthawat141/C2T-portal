import { useMemberGroup } from "./useMemberGroup";
import { HomeCalendarAction } from "./HomeCalendarAction";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { ProgrammeFeedback } from "./ProgrammeFeedback";
import { ProgrammeEventForm } from "./ProgrammeEventForm";
import { useCallback, useState } from "react";
import {
  Plus,
  GraduationCap,
  Mail,
  UsersRound,
  Handshake,
  Ticket,
  ArrowUpRight,
  CalendarClock,
  Check,
  MapPin,
} from "lucide-react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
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
import { ChoiceSelect } from "@/components/ui/select";
import { ResourceBody, SessionRow } from "./ProgrammeContent";
import { byStartTime, isPendingInvitation, useAgendaTime } from "./agenda";
import { ScheduleBack, ScheduleLink } from "./ScheduleLink";
import { useScheduleScroll } from "./ScheduleScroll";
import { scheduleCopy } from "./ScheduleCopy";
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
        detail
          ? "aspect-[2/1] md:aspect-[5/4]"
          : "aspect-[2/1] sm:aspect-[2.5/1]",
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
    <div className="space-y-2.5 text-base leading-6 text-cuw-secondary">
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
  const canRsvp = Date.parse(event.startsAt) > useAgendaTime([event]);
  async function handleRsvp(decline = false) {
    if (status === "saving") return;
    if (going && !confirm) {
      setConfirm(true);
      return;
    }
    setStatus("saving");
    try {
      setRsvp(
        (
          await communityApi.saveRsvp(
            event.id,
            decline || going ? "not_going" : "going",
          )
        ).rsvp,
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
              prominent ? "w-full min-h-12 rounded-2xl text-base" : "ml-auto",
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
          {prominent && !event.required && rsvp === null && (
            <Button
              variant="secondary"
              className="min-h-12 w-full rounded-2xl text-base"
              disabled={status === "saving"}
              onClick={() => void handleRsvp(true)}
            >
              {
                { en: "Can’t attend", th: "ไม่สะดวกเข้าร่วม", zh: "无法参加" }[
                  language
                ]
              }
            </Button>
          )}
          {going && prominent && !confirm && (
            <div className="w-full">
              <HomeCalendarAction item={event} />
            </div>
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

function EventPass({
  event,
  pass,
  reload,
}: {
  event: MemberEvent;
  pass: MembershipCard;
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
        {pass?.status === "active" && (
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
          <ScheduleLink to={`/events/${encodeURIComponent(event.id)}`}>
            {copy.viewEvent}
            <ArrowUpRight aria-hidden="true" />
          </ScheduleLink>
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
      <ScheduleBack
        fallback="/events"
        label={communityCopy[language].backToEvents}
      />
      {passes.length ? (
        <ResourceBody resource={card}>
          {(pass) => (
            <div className="grid gap-4 md:grid-cols-2">
              {passes.map((event) => (
                <EventPass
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

function UnavailableEvent({ loading }: { loading: boolean }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  return (
    <div className="space-y-3">
      <ScheduleBack fallback="/events" label={copy.backToEvents} />
      <p role="status">
        {loading ? memberCopy[language].loading : copy.eventUnavailable}
      </p>
    </div>
  );
}

export function EventsPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = programmeCopy[language];
  const [params, setParams] = useSearchParams();
  const { group, result } = useMemberGroup();
  const requested = params.get("category");
  const category =
    requested === "programme" ||
    requested === "group" ||
    requested === "networking"
      ? requested
      : null;
  const passes = params.has("passes");
  const create = params.get("create") === "group";
  const resource = useProgrammeResource(communityApi.listEvents);
  const { state } = useLocation();
  const pending = params.has("pending");
  const rows =
    resource.result && "value" in resource.result ? resource.result.value : [];
  const now = useAgendaTime(rows);
  useScheduleScroll(!!resource.result);
  const filters = [
    {
      value: "all",
      label: { en: "All events", th: "ทุกกิจกรรม", zh: "所有活动" }[language],
      icon: Ticket,
    },
    { value: "pending", label: scheduleCopy[language].invitations, icon: Mail },
    { value: "programme", label: t.programme, icon: GraduationCap },
    { value: "group", label: t.group, icon: UsersRound },
    { value: "networking", label: t.networking, icon: Handshake },
  ].filter((option) => option.value !== "group" || group);
  if (!group && (category === "group" || create))
    return <UnavailableEvent loading={!result} />;
  const filter = pending ? "pending" : (category ?? "all");
  return (
    <div className="lg:space-y-5">
      <ProgrammeHeader
        title={passes ? t.passes : copy.events}
        description={copy.eventsSummary}
        action={
          !passes &&
          !create && (
            <ChoiceSelect
              variant="filter"
              size="sm"
              className="max-w-[56%]"
              options={filters}
              aria-label={copy.events}
              value={filter}
              onValueChange={(value) =>
                setParams(
                  value === "pending"
                    ? { pending: "1" }
                    : value !== "all"
                      ? { category: value }
                      : {},
                )
              }
            />
          )
        }
      />
      {create ? (
        <div className="pt-4 lg:pt-0">
          <ProgrammeEventForm />
        </div>
      ) : (
        <div
          key={filter}
          className="-mx-4 min-w-0 bg-white sm:-mx-7 lg:mx-0 lg:rounded-2xl lg:border lg:border-cuw-line motion-safe:animate-in motion-safe:fade-in-50 motion-safe:slide-in-from-top-1 motion-safe:duration-200"
        >
          {!passes && (
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b border-cuw-line px-4 text-[15px] font-medium text-cuw-blue sm:px-6">
              {(pending ||
                (category === "group" && state?.from === "/group")) && (
                <ScheduleBack
                  fallback="/programme"
                  label={memberCopy[language].backToSchedule}
                />
              )}
              {category === "group" && (
                <ScheduleLink
                  className="inline-flex min-h-11 items-center gap-1.5 hover:underline"
                  to="/events?create=group"
                >
                  <Plus size={18} aria-hidden />
                  {t.create}
                </ScheduleLink>
              )}
              <ScheduleLink
                className="ms-auto inline-flex min-h-11 items-center gap-2 hover:underline"
                to="/events?passes=1"
              >
                <Ticket size={18} aria-hidden />
                {t.passes}
              </ScheduleLink>
            </div>
          )}
          <ResourceBody resource={resource}>
            {(allEvents) => {
              const events = allEvents.filter(
                (event) => event.category !== "group" || group,
              );
              if (passes)
                return (
                  <div className="space-y-3 px-4 pb-4 sm:px-6">
                    <EventPasses events={events} reload={resource.retry} />
                  </div>
                );
              const visible = events
                .filter((event) =>
                  pending
                    ? isPendingInvitation(event, now)
                    : (!category || event.category === category) &&
                      Date.parse(event.endsAt) > now,
                )
                .sort(byStartTime);
              const months = new Map<string, MemberEvent[]>();
              for (const event of visible) {
                const key = formatCommunityDate(event.startsAt, language, {
                  month: "long",
                  year: "numeric",
                });
                const items = months.get(key) ?? [];
                items.push(event);
                months.set(key, items);
              }
              return visible.length ? (
                [...months].map(([month, items]) => (
                  <section key={month}>
                    <h2 className="bg-cuw-blue-soft/60 px-4 py-2 text-base font-semibold text-cuw-navy sm:px-6">
                      {month}
                    </h2>
                    <ul className="divide-y divide-cuw-line">
                      {items.map((event) => (
                        <SessionRow
                          key={event.id}
                          session={event}
                          now={now}
                          eventList
                        />
                      ))}
                    </ul>
                  </section>
                ))
              ) : (
                <p className="px-4 py-5 text-base text-cuw-secondary sm:px-6">
                  {copy.noEvents}
                </p>
              );
            }}
          </ResourceBody>
        </div>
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

  useScheduleScroll(!!resource.result);
  const item =
    resource.result && "value" in resource.result
      ? resource.result.value
      : undefined;
  const now = useAgendaTime(item ? [item] : []);
  const membership = useMemberGroup();
  if (item?.category === "group" && !membership.group)
    return <UnavailableEvent loading={!membership.result} />;
  return (
    <div className="mx-auto w-full max-w-5xl space-y-3.5">
      <ScheduleBack fallback="/events" label={copy.backToEvents} />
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

                <div className="mt-2">
                  <EventRsvp key={event.id} event={event} prominent />
                </div>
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
                Date.parse(event.endsAt) <= now && (
                  <ProgrammeFeedback kind="network" id={event.id} />
                )}
              <div className="flex flex-wrap gap-2">
                <Button asChild variant="outline">
                  <ScheduleLink to="/chats/rm-concierge">
                    {programmeCopy[language].rm}
                  </ScheduleLink>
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
