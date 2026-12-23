import { useMemberArt } from "@/appearance/useMemberArt";
import { capabilities } from "@/api/capabilities";
import { programmeApi } from "@/api/portal";
import { programmeText } from "../lib/programmePreviewText";
import { HomeCalendarAction } from "../components/HomeCalendarAction";
import { Fragment, useCallback } from "react";
import {
  CalendarClock,
  CalendarDays,
  History,
  ChevronDown,
  ChevronRight,
  Mail,
} from "lucide-react";
import {
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router";
import { agendaPreview, agendaBoundaries } from "@/shared/agenda";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import {
  byStartTime,
  appointmentPath,
  useMemberAgenda,
  useAgendaTime,
  getAgenda,
  isScheduled,
  documentsForSession,
  type Appointment,
} from "../hooks/agenda";
import {
  DocumentList,
  SessionDate,
  SessionMeta,
  SessionRow,
} from "../components/ProgrammeContent";
import { ResourceBody } from "@/components/common/ResourceBody";
import { ScoreAppeal } from "../components/ScoreAppeal";
import { ProgrammeFeedback } from "../components/ProgrammeFeedback";
import { ProgrammeHeader } from "../components/ProgrammeHeader";
import { ChoiceSelect } from "@/components/ui/select";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { Resources, ScheduleLearning } from "../components/ScheduleLearning";
import { ScheduleBack, ScheduleLink } from "@/components/layout/ScheduleLink";
import {
  useScheduleScroll,
  useScheduleAnchor,
} from "@/components/layout/ScheduleScroll";
import { scheduleCopy, formatProgrammeDate } from "../lib/ScheduleCopy";

function AppointmentList({
  items,
  now,
  upcoming,
}: {
  items: Appointment[];
  now: number;
  upcoming: boolean;
}) {
  const { language } = useI18n();
  const labels = scheduleCopy[language];
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const expanded = state?.expanded === true;
  const { nextWeek, followingWeek } = agendaBoundaries(now);
  const { limit, hidden, required } = agendaPreview(items, now);
  const compact = upcoming && hidden > 0;
  const toggle = () =>
    navigate(
      { pathname, search },
      {
        replace: true,
        state: { ...state, expanded: !expanded, scrollY: window.scrollY },
      },
    );
  const groups = new Map<string, Appointment[]>();
  for (const item of compact && !expanded ? items.slice(0, limit) : items) {
    const time = Date.parse(item.startsAt);
    const group =
      upcoming && time < nextWeek
        ? labels.thisWeek
        : upcoming && time < followingWeek
          ? labels.nextWeek
          : upcoming && items.length <= 4
            ? labels.later
            : formatProgrammeDate(item.startsAt, language, {
                month: "long",
                year: "numeric",
              });
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group)!.push(item);
  }
  return Array.from(groups, ([group, rows]) => (
    <section key={group}>
      <h2 className="px-4 pt-4 pb-0.5 text-xl font-semibold tracking-tight text-cuw-navy sm:px-6">
        {group}
      </h2>
      <ul className="appointment-list">
        {rows.map((session) => (
          <Fragment key={appointmentPath(session)}>
            <SessionRow session={session} now={now} />
            {compact && session === items[limit - 1] && (
              <li>
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={toggle}
                  className="flex min-h-12 w-full items-center justify-center gap-2 px-4 py-2 font-medium text-cuw-blue hover:bg-cuw-blue-soft/60"
                >
                  {expanded
                    ? labels.fewer
                    : labels.moreAppointments(hidden, required)}
                  <ChevronDown
                    size={18}
                    aria-hidden
                    className={expanded ? "shrink-0 rotate-180" : "shrink-0"}
                  />
                </button>
              </li>
            )}
          </Fragment>
        ))}
      </ul>
    </section>
  ));
}

export function ProgrammePage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const t = programmeCopy[language];
  const labels = scheduleCopy[language];
  const {
    sessions,
    invitations,
    now,
    loading,
    failed,
    retry,
    teamUnavailable,
    retryTeam,
  } = useMemberAgenda();
  const [params, setParams] = useSearchParams();
  useScheduleScroll(!loading);
  const learning = !capabilities.connected && params.has("learning");
  const period = params.get("period");
  const filter = period === "all" || period === "past" ? period : "upcoming";
  const filters = [
    { value: "upcoming", label: copy.upcomingSessions, icon: CalendarClock },
    { value: "past", label: copy.pastSessions, icon: History },
    { value: "all", label: copy.allSessions, icon: CalendarDays },
  ];
  const { confirmed, pending, reflections } = getAgenda(
    sessions,
    invitations,
    now,
  );
  const items =
    filter === "upcoming"
      ? confirmed
      : [...sessions, ...invitations]
          .filter(
            (item) =>
              isScheduled(item) &&
              (filter === "all" || Date.parse(item.endsAt) <= now),
          )
          .sort(byStartTime);
  if (filter === "past") items.reverse();

  return (
    <div className="lg:space-y-5">
      <ProgrammeHeader
        title={learning ? t.learning : copy.agenda}
        description={learning ? t.learnMore : labels.summary}
        action={
          !learning && (
            <ChoiceSelect
              variant="filter"
              size="sm"
              className="max-w-full"
              aria-label={copy.sessionFilter}
              value={filter}
              options={filters}
              onValueChange={(value) =>
                setParams(value === "upcoming" ? {} : { period: value })
              }
            />
          )
        }
      />
      <div className="programme-body -mx-4 grid items-start gap-2 bg-cuw-surface sm:-mx-7 lg:mx-0 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-5 lg:bg-transparent">
        <section
          data-learning={learning || undefined}
          aria-label={
            learning
              ? t.learning
              : filters.find((f) => f.value === filter)?.label
          }
          className={
            "programme-list min-w-0 overflow-hidden bg-white lg:rounded-2xl lg:border lg:border-cuw-line" +
            (capabilities.connected ? " lg:col-span-2" : "")
          }
        >
          {failed && (
            <div className="flex items-center gap-3 p-4" role="alert">
              {copy.loadError}
              <Button variant="outline" onClick={retry}>
                {copy.retry}
              </Button>
            </div>
          )}
          {teamUnavailable && (
            <div className="flex flex-wrap items-center gap-3 p-4" role="alert">
              {labels.teamUnavailable}
              <Button variant="outline" onClick={retryTeam}>
                {copy.retry}
              </Button>
            </div>
          )}
          {loading ? (
            <LoadingPreview kind="schedule" label={copy.loading} />
          ) : learning ? (
            <ScheduleLearning
              sessions={sessions}
              invitations={invitations}
              now={now}
              reflections={reflections}
            />
          ) : (
            <div
              key={filter}
              className="motion-safe:animate-in motion-safe:fade-in-50 motion-safe:slide-in-from-top-1 motion-safe:duration-200"
            >
              {filter !== "past" && pending.length > 0 && (
                <ScheduleLink
                  to="/events?pending=1"
                  className="agenda-invite mx-4 mt-2 flex min-h-12 items-center gap-2 rounded-2xl bg-[#fdf5e9] px-4 py-2 font-medium text-[#864816] hover:bg-[#fcf0de] sm:mx-6"
                >
                  <Mail size={20} aria-hidden />
                  {labels.invitations} ({pending.length})
                  <ChevronRight size={19} aria-hidden className="ms-auto" />
                </ScheduleLink>
              )}
              {items.length ? (
                <AppointmentList
                  items={items}
                  now={now}
                  upcoming={filter === "upcoming"}
                />
              ) : (
                !failed && (
                  <p className="px-4 py-5 text-cuw-secondary sm:px-6">
                    {filter === "upcoming"
                      ? labels.upcomingEmpty
                      : filter === "past"
                        ? copy.noPastSessions
                        : copy.noSessions}
                  </p>
                )
              )}
            </div>
          )}
        </section>
        {!capabilities.connected && (
          <div className={learning ? "" : "hidden lg:block"}>
            <Resources
              learning={learning}
              showReflections={!learning && reflections.length > 0}
            />
          </div>
        )}
      </div>
    </div>
  );
}

export function ProgrammeDocumentsPage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const resource = useProgrammeResource(programmeApi.listDocuments, true);
  useScheduleScroll(!!resource.result);

  return (
    <div className="space-y-4 sm:space-y-5">
      <ProgrammeHeader
        title={copy.learningMaterials}
        description={copy.materialsSummary}
      />
      <section
        aria-label={copy.learningMaterials}
        className="rounded-cuw-12 bg-white"
      >
        <ResourceBody resource={resource}>
          {(documents) => (
            <DocumentList
              documents={[...documents].sort(
                (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
              )}
            />
          )}
        </ResourceBody>
      </section>
    </div>
  );
}

export function ProgrammeSessionPage() {
  const art = useMemberArt("roundtable");
  const { sessionId } = useParams<{ sessionId: string }>();
  const { language } = useI18n();
  const copy = memberCopy[language];
  const loadSession = useCallback(
    (signal: AbortSignal) => programmeApi.getSession(sessionId ?? "", signal),
    [sessionId],
  );
  const sessionResource = useProgrammeResource(loadSession);
  const documentsResource = useProgrammeResource(programmeApi.listDocuments);
  const result = sessionResource.result;
  const now = useAgendaTime(result && "value" in result ? [result.value] : []);
  useScheduleScroll(!!result);
  const materials = useScheduleAnchor(
    "session-materials-title",
    !!result && !!documentsResource.result,
  );

  return (
    <div className="programme-detail mx-auto w-full max-w-3xl space-y-3 sm:space-y-5 max-sm:-mt-3">
      <ScheduleBack fallback="/programme" label={copy.backToSchedule} />
      <ResourceBody
        resource={sessionResource}
        missingMessage={copy.missingSession}
      >
        {(session) => (
          <>
            <header className="rounded-2xl bg-white p-4 sm:p-6">
              {art && (
                <img
                  alt=""
                  {...art}
                  className="-mx-4 -mt-4 mb-4 h-28 w-[calc(100%+2rem)] max-w-none rounded-t-2xl object-cover object-[75%_62%] sm:-mx-6 sm:-mt-6 sm:h-48 sm:w-[calc(100%+3rem)]"
                />
              )}
              <div className="flex min-w-0 items-start gap-3 sm:gap-5">
                <SessionDate session={session} />
                <div className="min-w-0 flex-1">
                  <h1 className="text-[clamp(1.45rem,4vw,2.5rem)] leading-[1.25] font-semibold tracking-[-0.025em] text-cuw-navy [overflow-wrap:anywhere]">
                    {session.title}
                  </h1>
                  <div className="mt-3">
                    <SessionMeta session={session} detail />
                  </div>
                  {session.speaker && (
                    <p className="mt-2 text-sm leading-6 text-cuw-secondary">
                      {copy.speaker} ·{" "}
                      {programmeText(session.speaker, language)}
                    </p>
                  )}
                </div>
              </div>
              {Date.parse(session.startsAt) > now && (
                <div className="mt-4 max-w-sm">
                  <HomeCalendarAction item={session} />
                </div>
              )}
            </header>
            {session.points !== undefined && (
              <section className="flex items-center justify-between gap-4 rounded-2xl bg-white p-4 sm:px-6">
                <h2 className="text-lg font-semibold text-cuw-navy">
                  {
                    { th: "คะแนนของฉัน", en: "My score", zh: "我的成绩" }[
                      language
                    ]
                  }
                </h2>
                <strong className="text-xl text-cuw-navy">
                  {session.points} / 100
                </strong>
              </section>
            )}
            {capabilities.connected &&
              session.points !== undefined &&
              Date.parse(session.endsAt) <= now && (
                <ScoreAppeal sessionId={session.id} />
              )}
            {session.description && (
              <section
                aria-labelledby="session-overview-title"
                className="rounded-2xl bg-white p-4 sm:px-6"
              >
                <h2
                  id="session-overview-title"
                  className="text-lg font-semibold text-cuw-navy"
                >
                  {copy.sessionSummary}
                </h2>
                <p className="mt-2 max-w-[80ch] text-base leading-7 whitespace-pre-line text-cuw-secondary">
                  {programmeText(session.description, language)}
                </p>
              </section>
            )}
            {!capabilities.connected && (
              <section
                aria-labelledby="session-materials-title"
                className="rounded-cuw-12 bg-white"
              >
                <h2
                  id="session-materials-title"
                  ref={materials}
                  tabIndex={-1}
                  className="scroll-mt-4 lg:scroll-mt-24 border-b border-cuw-line px-4 py-4 text-lg font-semibold text-cuw-navy sm:px-5"
                >
                  {copy.learningMaterials}
                </h2>
                <ResourceBody resource={documentsResource}>
                  {(documents) => (
                    <DocumentList
                      documents={documentsForSession(session, documents)}
                    />
                  )}
                </ResourceBody>
              </section>
            )}
            {!capabilities.connected &&
              (session.questionSubmitted ||
                Date.parse(session.startsAt) > now) && (
                <ProgrammeFeedback id={session.id} kind="preClass" />
              )}
            {session.feedbackSubmitted && Date.parse(session.endsAt) <= now && (
              <ProgrammeFeedback id={session.id} kind="feedback" />
            )}
            <Button asChild variant="link">
              <ScheduleLink to="/chats/rm-concierge">
                {programmeCopy[language].rm}
              </ScheduleLink>
            </Button>
            {(session.reflectionStatus === "submitted" ||
              getAgenda([session], [], now).reflections.length > 0) && (
              <Button asChild variant="outline" className="min-h-11">
                <ScheduleLink
                  to={`/programme/reflection?session=${encodeURIComponent(session.id)}`}
                >
                  {copy.reflection}
                </ScheduleLink>
              </Button>
            )}
          </>
        )}
      </ResourceBody>
    </div>
  );
}
