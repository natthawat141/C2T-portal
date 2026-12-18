import { programmeCopy } from "@/i18n/programme";
import { communityCopy } from "@/i18n/community";
import { ProgrammeFeedback } from "./ProgrammeFeedback";
import { useCallback, useState } from "react";
import { ArrowLeft, ArrowRight, GraduationCap } from "lucide-react";
import { Link, useParams, useSearchParams } from "react-router";
import { byStartTime, appointmentPath, useMemberAgenda } from "./agenda";
import { programmeApi } from "@/api/portal";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";
import {
  DocumentList,
  ResourceBody,
  SessionDate,
  SessionMeta,
  SessionRow,
} from "./ProgrammeContent";
import { ProgrammeHeader } from "./ProgrammeHeader";
import { useProgrammeResource } from "./useProgrammeResource";

export function ProgrammePage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const { sessions, invitations, now, loading, failed, retry } =
    useMemberAgenda();
  const [filter, setFilter] = useState<"upcoming" | "past" | "all">("upcoming");
  const filters = {
    upcoming: copy.upcomingSessions,
    past: copy.pastSessions,
    all: copy.allSessions,
  } as const;

  const t = programmeCopy[language];
  const [params] = useSearchParams();
  if (params.has("learning")) {
    const items = [
      ...[...sessions]
        .sort(byStartTime)
        .filter((s) => Date.parse(s.startsAt) > now)
        .map((s) => [t.preClass, s.title, appointmentPath(s)]),
      [copy.learningMaterials, copy.materialsSummary, "/programme/documents"],
      ...sessions
        .filter((s) => Date.parse(s.endsAt) <= now)
        .map((s) => [t.feedback, s.title, appointmentPath(s)]),
      ...invitations
        .filter(
          (e) => e.category === "networking" && Date.parse(e.endsAt) <= now,
        )
        .map((e) => [t.network, e.title, appointmentPath(e)]),
      [
        communityCopy[language].attendance,
        communityCopy[language].attendanceSummary,
        "/programme/attendance",
      ],
    ];
    return (
      <div className="space-y-4">
        <ProgrammeHeader title={t.learning} description={t.learnMore} />
        <Button asChild variant="link">
          <Link to="/programme">
            <ArrowLeft />
            {copy.backToSchedule}
          </Link>
        </Button>
        {loading && <p role="status">{copy.loading}</p>}
        {failed && (
          <div role="alert">
            {copy.loadError}
            <Button variant="link" onClick={retry}>
              {copy.retry}
            </Button>
          </div>
        )}
        <ul className="divide-y divide-cuw-line rounded-cuw-12 border border-cuw-line bg-white">
          {items.map(([label, description, url]) => (
            <li key={url}>
              <Link
                to={url}
                className="flex items-center justify-between gap-2 p-4 text-cuw-navy hover:bg-cuw-blue-soft"
              >
                <div className="min-w-0">
                  <strong className="font-semibold">{label}</strong>
                  <p className="mt-1 text-sm text-cuw-secondary [overflow-wrap:anywhere]">
                    {description}
                  </p>
                </div>
                <ArrowRight className="size-4 shrink-0" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    );
  }
  const confirmed = invitations.filter((event) => event.rsvp === "going");
  const appointments = [...sessions, ...confirmed]
    .filter(({ endsAt }) => {
      if (filter === "all") return true;
      const past = Date.parse(endsAt) <= now;
      return filter === "past" ? past : !past;
    })
    .sort(byStartTime);
  if (filter === "past") appointments.reverse();

  return (
    <div className="lg:space-y-5">
      <ProgrammeHeader
        title={copy.schedule}
        description={copy.programmeSummary}
      />
      <section
        aria-labelledby="programme-schedule-title"
        className="-mx-4 bg-white sm:-mx-7 lg:mx-0 lg:rounded-2xl lg:border lg:border-cuw-line"
      >
        <div className="flex items-center border-b border-cuw-line px-4 py-4 sm:px-5">
          <h2 id="programme-schedule-title" className="sr-only">
            {copy.schedule}
          </h2>
          <div
            role="group"
            aria-label={copy.sessionFilter}
            className="flex w-full gap-1 rounded-[15px] bg-cuw-blue-soft p-1 sm:max-w-md"
          >
            {(["upcoming", "past", "all"] as const).map((key) => (
              <Button
                key={key}
                type="button"
                variant="ghost"
                aria-pressed={filter === key}
                onClick={() => setFilter(key)}
                className="min-h-11 flex-1 rounded-xl px-1 text-[15px] text-cuw-secondary aria-pressed:bg-white aria-pressed:font-semibold aria-pressed:text-cuw-blue aria-pressed:shadow-sm"
              >
                {filters[key]}
              </Button>
            ))}
          </div>
        </div>
        <div className="px-1.5 sm:px-0">
          {failed && (
            <div className="flex items-center gap-3 p-4">
              <p role="alert" className="text-sm text-cuw-red-text">
                {copy.loadError}
              </p>
              <Button type="button" variant="outline" onClick={retry}>
                {copy.retry}
              </Button>
            </div>
          )}
          {loading ? (
            <p role="status" className="p-4 text-sm text-cuw-secondary">
              {copy.loading}
            </p>
          ) : appointments.length ? (
            <ul>
              {appointments.map((session) => (
                <SessionRow key={appointmentPath(session)} session={session} />
              ))}
            </ul>
          ) : (
            !failed && (
              <p className="px-4 py-5 text-sm leading-6 text-cuw-secondary sm:px-5">
                {filter === "upcoming"
                  ? copy.noUpcoming
                  : filter === "past"
                    ? copy.noPastSessions
                    : copy.noSessions}
              </p>
            )
          )}
        </div>
        <Link
          to="/programme?learning=1"
          className="flex min-h-16 items-center gap-3 border-t border-cuw-line px-5 py-4 text-cuw-blue hover:bg-cuw-blue-soft"
        >
          <GraduationCap aria-hidden="true" size={23} />
          <span className="flex-1">
            <strong className="font-semibold">{t.learning}</strong>
            <span className="block text-sm text-cuw-secondary">
              {t.learnMore}
            </span>
          </span>
          <ArrowRight aria-hidden="true" size={18} />
        </Link>
      </section>
    </div>
  );
}

export function ProgrammeDocumentsPage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const resource = useProgrammeResource(programmeApi.listDocuments);

  return (
    <div className="space-y-4 sm:space-y-5">
      <ProgrammeHeader
        title={copy.learningMaterials}
        description={copy.materialsSummary}
      />
      <section
        aria-label={copy.learningMaterials}
        className="rounded-cuw-12 border border-cuw-line bg-white"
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
  const { sessionId } = useParams<{ sessionId: string }>();
  const { language } = useI18n();
  const copy = memberCopy[language];
  const loadSession = useCallback(
    (signal: AbortSignal) => programmeApi.getSession(sessionId ?? "", signal),
    [sessionId],
  );
  const sessionResource = useProgrammeResource(loadSession);
  const documentsResource = useProgrammeResource(programmeApi.listDocuments);

  return (
    <div className="space-y-4 sm:space-y-5">
      <Button asChild variant="link" className="min-h-11 px-0">
        <Link to="/programme">
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          {copy.backToSchedule}
        </Link>
      </Button>
      <ResourceBody
        resource={sessionResource}
        missingMessage={copy.missingSession}
      >
        {(session) => (
          <>
            <header className="rounded-cuw-12 border border-cuw-line bg-white px-5 py-6 sm:px-7 sm:py-8">
              <div className="flex min-w-0 items-start gap-3 sm:gap-5">
                <SessionDate session={session} />
                <div className="min-w-0 flex-1">
                  <h1 className="text-[clamp(1.45rem,4vw,2.5rem)] leading-[1.25] font-semibold tracking-[-0.025em] text-cuw-navy [overflow-wrap:anywhere]">
                    {session.title}
                  </h1>
                  <div className="mt-3">
                    <SessionMeta session={session} />
                  </div>
                  {session.speaker && (
                    <p className="mt-2 text-sm leading-6 text-cuw-secondary">
                      {copy.speaker} · {session.speaker}
                    </p>
                  )}
                </div>
              </div>
            </header>
            {session.description && (
              <section
                aria-labelledby="session-overview-title"
                className="rounded-cuw-12 border border-cuw-line bg-white px-5 py-5 sm:px-7"
              >
                <h2
                  id="session-overview-title"
                  className="text-lg font-semibold text-cuw-navy"
                >
                  {copy.sessionSummary}
                </h2>
                <p className="mt-2 max-w-[80ch] text-sm leading-7 whitespace-pre-line text-cuw-secondary">
                  {session.description}
                </p>
              </section>
            )}
            <section
              aria-labelledby="session-materials-title"
              className="rounded-cuw-12 border border-cuw-line bg-white"
            >
              <h2
                id="session-materials-title"
                className="border-b border-cuw-line px-4 py-4 text-lg font-semibold text-cuw-navy sm:px-5"
              >
                {copy.learningMaterials}
              </h2>
              <ResourceBody resource={documentsResource}>
                {(documents) => (
                  <DocumentList
                    documents={documents.filter((document) =>
                      session.documentIds.includes(document.id),
                    )}
                  />
                )}
              </ResourceBody>
            </section>
            {Date.parse(session.startsAt) > Date.now() && (
              <ProgrammeFeedback id={session.id} kind="preClass" />
            )}
            {Date.parse(session.endsAt) <= Date.now() && (
              <ProgrammeFeedback id={session.id} kind="feedback" />
            )}
            <Button asChild variant="link">
              <Link to="/chats/rm-concierge">{programmeCopy[language].rm}</Link>
            </Button>
            {Date.parse(session.endsAt) < Date.now() && (
              <Button asChild variant="outline" className="min-h-11">
                <Link
                  to={`/programme/reflection?session=${encodeURIComponent(session.id)}`}
                >
                  {copy.reflection}
                </Link>
              </Button>
            )}
          </>
        )}
      </ResourceBody>
    </div>
  );
}
