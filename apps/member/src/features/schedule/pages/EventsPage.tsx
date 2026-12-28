import { PortalApiError } from "@/api/portal";
import { officeMode } from "@/api/officeSession";
import { invitationNotice } from "../lib/invitationNotice";
import { useAppearance } from "@/appearance/useAppearance";
import { programmeText } from "../lib/programmePreviewText";
import { useMemberGroup } from "@/state/useMemberGroup";
import { HomeCalendarAction } from "../components/HomeCalendarAction";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { ProgrammeFeedback } from "../components/ProgrammeFeedback";
import { ProgrammeEventForm } from "../components/ProgrammeEventForm";
import { useCallback, useState } from "react";
import {
  Plus,
  GraduationCap,
  Mail,
  UsersRound,
  Handshake,
  Ticket,
  CalendarClock,
  Check,
  MapPin,
} from "lucide-react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { communityApi, type MemberEvent } from "@/api/community";
import { useMemberArt } from "@/appearance/useMemberArt";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { cn } from "@/lib/utils";
import { ProgrammeHeader } from "../components/ProgrammeHeader";
import { ChoiceSelect } from "@/components/ui/select";
import { ResourceBody } from "@/components/common/ResourceBody";
import { DocumentList, SessionRow } from "../components/ProgrammeContent";
import {
  byStartTime,
  isPendingInvitation,
  useAgendaTime,
} from "../hooks/agenda";
import { ScheduleBack, ScheduleLink } from "@/components/layout/ScheduleLink";
import { useScheduleScroll } from "@/components/layout/ScheduleScroll";
import { scheduleCopy } from "../lib/ScheduleCopy";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

function EventCover({ event }: { event: MemberEvent }) {
  const { language } = useI18n();
  const isRiver = event.coverStyle === "river";
  const art = useMemberArt(isRiver ? "arrival" : "skyline");
  if (!art) return null;

  return (
    <div className="event-cover relative isolate overflow-hidden rounded-xl bg-cuw-blue-soft aspect-[2/1] md:aspect-[5/4]">
      <img
        {...art}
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
          </time>{" "}
          <span className="inline-block text-sm">
            {scheduleCopy[language].thaiTime}
          </span>
        </span>
      </div>
      <p className="flex items-start gap-2.5">
        <MapPin
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-cuw-blue"
        />
        <span className="[overflow-wrap:anywhere]">
          {programmeText(event.venue, language)}
        </span>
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
  reload,
}: {
  event: MemberEvent;
  reload: () => void;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = programmeCopy[language];
  const [current, setCurrent] = useState(event);
  const { rsvp, invitation } = current;
  const [status, setStatus] = useState<"ready" | "saving" | "error" | "stale">(
    "ready",
  );
  const [confirm, setConfirm] = useState(false);
  const going = rsvp === "going";
  const now = useAgendaTime([current]);
  const notice = invitationNotice(current, language, now);
  const waitlist = invitation?.state === "waitlist";
  const canRsvp = invitation
    ? invitation.state !== "info" &&
      !!invitation.closesAt &&
      Date.parse(invitation.closesAt) > now &&
      Date.parse(event.endsAt) > now
    : Date.parse(event.startsAt) > now;
  async function handleRsvp(decline = false) {
    if (
      status === "saving" ||
      !canRsvp ||
      (event.required && (going || decline))
    )
      return;
    if (going && !confirm) {
      setConfirm(true);
      return;
    }
    setStatus("saving");
    try {
      setCurrent(
        await communityApi.saveRsvp(
          event.id,
          decline || going ? "not_going" : "going",
          invitation?.version,
        ),
      );
      setStatus("ready");
      setConfirm(false);
    } catch (error) {
      setStatus(
        invitation &&
          error instanceof PortalApiError &&
          [404, 409].includes(error.status)
          ? "stale"
          : "error",
      );
    }
  }
  if (status === "stale")
    return (
      <div className="space-y-3">
        <p role="alert" className="text-sm text-cuw-secondary">
          {
            {
              th: "คำเชิญนี้มีการเปลี่ยนแปลง โปรดตรวจข้อมูลล่าสุดก่อนตอบรับ",
              en: "This invitation has changed. Review it before responding.",
              zh: "邀请已更改，请查看最新内容后再回复。",
            }[language]
          }
        </p>
        <Button variant="outline" onClick={reload}>
          {
            { th: "ดูข้อมูลล่าสุด", en: "Refresh invitation", zh: "刷新邀请" }[
              language
            ]
          }
        </Button>
      </div>
    );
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
        {notice ??
          (going
            ? copy.going
            : rsvp
              ? event.required
                ? scheduleCopy[language].confirmWithRm
                : copy.notGoing
              : canRsvp
                ? t.pending
                : copy.rsvpClosed)}
      </span>
      {canRsvp &&
        invitation?.closesAt &&
        Date.parse(invitation.closesAt) < Date.parse(event.endsAt) && (
          <span className="text-sm text-cuw-secondary">
            {{ th: "ตอบภายใน", en: "Reply by", zh: "回复截止" }[language]}{" "}
            <time dateTime={invitation.closesAt}>
              {formatCommunityDate(invitation.closesAt, language, {
                dateStyle: "medium",
                timeStyle: "short",
              })}
            </time>
          </span>
        )}
      {canRsvp && (
        <>
          {confirm && (
            <p className="w-full text-sm text-cuw-secondary">{t.cancel}</p>
          )}
          {!waitlist && (!going || !event.required) && (
            <Button
              className="h-auto min-h-12 w-full rounded-2xl text-base whitespace-normal"
              variant={confirm ? "destructive" : going ? "outline" : "default"}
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
          )}
          {event.required && (
            <Button
              variant="outline"
              asChild
              className="h-auto min-h-12 w-full rounded-2xl text-base whitespace-normal"
            >
              <ScheduleLink to="/chats/rm-concierge">
                {scheduleCopy[language].attendanceHelp}
              </ScheduleLink>
            </Button>
          )}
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
          {!event.required && rsvp === null && (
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
          {going && !confirm && (
            <div className="w-full">
              <HomeCalendarAction item={event} />
            </div>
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
  const create = !officeMode && params.get("create") === "group";
  const resource = useProgrammeResource(communityApi.listEvents, officeMode);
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
        title={copy.events}
        description={copy.eventsSummary}
        action={
          !create && (
            <ChoiceSelect
              variant="filter"
              size="sm"
              className="max-w-full"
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
          className="programme-list programme-events -mx-4 min-w-0 bg-white sm:-mx-7 lg:mx-0 lg:rounded-2xl lg:border lg:border-cuw-line motion-safe:animate-in motion-safe:fade-in-50 motion-safe:slide-in-from-top-1 motion-safe:duration-200"
        >
          {(pending || category === "group") && (
            <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-2 border-b border-cuw-line px-4 text-[15px] font-medium text-cuw-blue sm:px-6">
              {(pending ||
                (category === "group" && state?.from === "/group")) && (
                <ScheduleBack
                  fallback="/programme"
                  label={memberCopy[language].backToSchedule}
                />
              )}
              {!officeMode && category === "group" && (
                <ScheduleLink
                  className="inline-flex min-h-11 items-center gap-1.5 hover:underline"
                  to="/events?create=group"
                >
                  <Plus size={18} aria-hidden />
                  {t.create}
                </ScheduleLink>
              )}
            </div>
          )}
          <ResourceBody resource={resource}>
            {(allEvents) => {
              const events = allEvents.filter(
                (event) => event.category !== "group" || group,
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
                    <h2 className="px-4 pt-4 text-xl tracking-tight font-semibold text-cuw-navy sm:px-6">
                      {month}
                    </h2>
                    <ul className="appointment-list">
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
  const modern = useAppearance() === "modern";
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
    <div className="programme-event-detail mx-auto w-full max-w-5xl space-y-3.5">
      <ScheduleBack fallback="/events" label={copy.backToEvents} />
      <ResourceBody resource={resource} missingMessage={copy.eventUnavailable}>
        {(event) => (
          <div
            className={
              modern
                ? "event-body"
                : "grid items-start gap-5 md:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] md:gap-8 lg:gap-11"
            }
          >
            {!modern && <EventCover event={event} />}
            <div className="min-w-0 space-y-5">
              <header className="space-y-3">
                {modern && <EventCover event={event} />}
                <h1 className="text-[clamp(1.62rem,5vw,2.45rem)] leading-[1.2] font-semibold tracking-[-0.04em] text-cuw-navy [overflow-wrap:anywhere]">
                  {event.title}
                </h1>
                <EventType event={event} />
                <EventMeta event={event} />
              </header>
              <section
                className="rounded-cuw-12 bg-white p-4 sm:p-5"
                aria-labelledby="registration-title"
              >
                <h2
                  id="registration-title"
                  className="text-base font-semibold text-cuw-navy"
                >
                  {copy.eventRegistration}
                </h2>

                <div className="mt-2">
                  <EventRsvp
                    key={event.id + ":" + event.invitation?.version}
                    reload={resource.retry}
                    event={event}
                  />
                </div>
              </section>
              {(event.description || !!event.agenda?.length) && (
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
                    {programmeText(event.description, language)}
                  </p>
                  {event.agenda && (
                    <>
                      <h2 className="mt-4 font-semibold">
                        {programmeCopy[language].agenda}
                      </h2>
                      <ul className="mt-2 space-y-2 text-sm text-cuw-secondary">
                        {event.agenda.map((item) => (
                          <li key={item}>{programmeText(item, language)}</li>
                        ))}
                      </ul>
                    </>
                  )}
                </section>
              )}
              {event.invitation &&
                (event.invitation.checkin ||
                  event.invitation.survey ||
                  event.invitation.map) && (
                  <div className="flex flex-wrap gap-2">
                    {event.invitation.checkin && (
                      <Button asChild>
                        <ScheduleLink
                          to={
                            "/office/checkin?event=" +
                            encodeURIComponent(event.id)
                          }
                        >
                          {
                            { th: "เช็กชื่อ", en: "Check in", zh: "签到" }[
                              language
                            ]
                          }
                        </ScheduleLink>
                      </Button>
                    )}
                    {event.invitation.survey && (
                      <Button asChild variant="outline">
                        <ScheduleLink
                          to={
                            "/office/surveys?event=" +
                            encodeURIComponent(event.id)
                          }
                        >
                          {
                            {
                              th: "แบบสำรวจของกิจกรรมนี้",
                              en: "Event surveys",
                              zh: "活动问卷",
                            }[language]
                          }
                        </ScheduleLink>
                      </Button>
                    )}
                    {event.invitation.map &&
                      /^https:\/\//i.test(event.invitation.map) && (
                        <Button asChild variant="outline">
                          <a
                            href={event.invitation.map}
                            target="_blank"
                            rel="noreferrer"
                          >
                            {
                              { th: "เปิดแผนที่", en: "Open map", zh: "查看地图" }[
                                language
                              ]
                            }
                          </a>
                        </Button>
                      )}
                  </div>
                )}
              {!!event.invitation?.documents?.length && (
                <section aria-label={memberCopy[language].learningMaterials}>
                  <h3 className="font-semibold text-cuw-navy">
                    {memberCopy[language].learningMaterials}
                  </h3>
                  <DocumentList documents={event.invitation.documents} />
                </section>
              )}
              {event.feedbackSubmitted &&
                event.category === "networking" &&
                Date.parse(event.endsAt) <= now && (
                  <ProgrammeFeedback kind="network" id={event.id} />
                )}
              <div className="flex flex-wrap gap-2">
                {(!event.required ||
                  Date.parse(event.startsAt) <= now ||
                  !!(
                    event.invitation &&
                    (event.invitation.state === "info" ||
                      !event.invitation.closesAt ||
                      Date.parse(event.invitation.closesAt) <= now)
                  )) && (
                  <Button asChild variant="outline">
                    <ScheduleLink to="/chats/rm-concierge">
                      {programmeCopy[language].rm}
                    </ScheduleLink>
                  </Button>
                )}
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
