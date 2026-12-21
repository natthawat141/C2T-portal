import { useAppearance } from "@/appearance/useAppearance";
import { programmeText } from "./programmePreviewText";
import cityCover from "@/assets/art/sino-thai-skyline-hero.png";
import riverCover from "@/assets/art/sino-thai-welcome-arrival.png";
import { programmeCopy } from "@/i18n/programme";
import { useProgrammeResource } from "./useProgrammeResource";
import { useCallback, useState, type ReactNode } from "react";
import {
  ChevronRight,
  CalendarClock,
  Download,
  FileText,
  MapPin,
} from "lucide-react";
import { ScheduleLink } from "./ScheduleLink";
import { scheduleCopy, formatProgrammeDate } from "./ScheduleCopy";
import { programmeApi, type ProgrammeDocument } from "@/api/portal";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { appointmentPath, isRequiredPending, type Appointment } from "./agenda";
import { communityCopy } from "@/i18n/community";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";
import { cn } from "@/lib/utils";

export function ResourceBody<T>({
  resource,
  children,
  missingMessage,
  loadingPreview,
}: {
  resource: ReturnType<typeof useProgrammeResource<T>>;
  children: (value: T) => ReactNode;
  missingMessage?: string;
  loadingPreview?: ReactNode;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const { result, retry } = resource;

  if (!result && loadingPreview) return loadingPreview;
  if (!result)
    return (
      <p
        role="status"
        className="flex items-center gap-2 py-4 text-sm text-cuw-secondary"
      >
        <Spinner aria-hidden="true" />
        {copy.loading}
      </p>
    );
  if ("error" in result) {
    const missing =
      result.error instanceof Error &&
      "status" in result.error &&
      result.error.status === 404;
    return (
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
        <p role="alert" className="text-sm text-cuw-red-text">
          {missing && missingMessage ? missingMessage : copy.loadError}
        </p>
        {!(missing && missingMessage) && (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={retry}
            className="min-h-11"
          >
            {copy.retry}
          </Button>
        )}
      </div>
    );
  }
  return children(result.value);
}

export function SessionDate({ session }: { session: Appointment }) {
  const { language } = useI18n();
  return (
    <time
      dateTime={session.startsAt}
      className="agenda-date flex w-[52px] shrink-0 flex-col items-center justify-center rounded-2xl bg-cuw-blue-soft py-1.5 text-cuw-blue sm:w-14"
    >
      <span
        aria-hidden="true"
        className="text-[22px] leading-7 font-semibold tabular-nums"
      >
        {formatProgrammeDate(session.startsAt, language, { day: "numeric" })}
      </span>
      <span
        aria-hidden="true"
        className="w-full text-center text-sm font-medium"
      >
        {formatProgrammeDate(session.startsAt, language, { month: "short" })}
      </span>
      <span className="sr-only">
        {formatProgrammeDate(session.startsAt, language, { dateStyle: "long" })}
      </span>
    </time>
  );
}

export function SessionMeta({
  session,
  detail = false,
}: {
  session: Appointment;
  detail?: boolean;
}) {
  const { language } = useI18n();
  const start = formatProgrammeDate(session.startsAt, language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const sameDay =
    formatProgrammeDate(session.startsAt, language, { dateStyle: "short" }) ===
    formatProgrammeDate(session.endsAt, language, { dateStyle: "short" });
  const end = formatProgrammeDate(session.endsAt, language, {
    ...(!sameDay && ({ day: "numeric", month: "short" } as const)),
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className="session-meta flex flex-wrap gap-x-4 gap-y-0.5 text-[15px] leading-5.5 text-cuw-secondary">
      <span className="inline-flex items-center gap-1.5">
        <CalendarClock
          aria-hidden="true"
          className="size-4 shrink-0 text-cuw-secondary"
        />
        <span>
          {formatProgrammeDate(session.startsAt, language, {
            weekday: "short",
          })}
          {" · "}
          <span className={sameDay ? "inline-block" : undefined}>
            {start}–{end}
          </span>
          {detail && (
            <>
              {" "}
              <span className="inline-block text-sm">
                {scheduleCopy[language].thaiTime}
              </span>
            </>
          )}
        </span>
      </span>
      <span className="inline-flex min-w-0 items-start gap-1.5">
        <MapPin
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-cuw-secondary"
        />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {programmeText(session.venue, language)}
        </span>
      </span>
    </div>
  );
}

export function SessionRow({
  session,
  now,
  eventList = false,
}: {
  session: Appointment;
  now: number;
  eventList?: boolean;
}) {
  const { language } = useI18n();
  const modern = useAppearance() === "modern";
  const t = scheduleCopy[language];
  const event = communityCopy[language];
  const started = Date.parse(session.startsAt) <= now;
  const live = started && Date.parse(session.endsAt) > now;
  const waiting = !started && isRequiredPending(session);
  let status = "";
  if ("rsvp" in session) {
    const kind = session.required
      ? programmeCopy[language].required
      : event.events;
    const response =
      session.rsvp === "going"
        ? event.going
        : session.required
          ? t.confirmWithRm
          : event.notGoing;
    if (eventList && !session.required)
      status = session.rsvp
        ? response
        : started
          ? ""
          : programmeCopy[language].pending;
    else
      status = waiting
        ? t.required
        : session.rsvp
          ? kind + " · " + response
          : kind;
  }
  return (
    <li>
      <ScheduleLink
        to={appointmentPath(session)}
        data-invited={
          (!started && "rsvp" in session && session.rsvp === null) || undefined
        }
        className="appointment-row flex items-start gap-3.5 px-4 py-4 text-cuw-navy hover:bg-cuw-blue-soft/40 active:bg-cuw-blue-soft focus-visible:outline-offset-[-2px] sm:gap-5 sm:px-6"
      >
        <SessionDate session={session} />
        <div className="min-w-0 flex-1 space-y-1">
          <div className="text-[17px] leading-snug font-semibold [overflow-wrap:anywhere]">
            {session.title}
            <span className="sr-only">
              {" "}
              ·{" "}
              {"rsvp" in session
                ? event.viewEvent
                : memberCopy[language].sessionDetails}
            </span>
          </div>
          <SessionMeta session={session} />
          {(live || status) && (
            <div
              className={cn(
                "agenda-status text-[15px] font-medium",
                waiting
                  ? "text-[#875218]"
                  : live || ("rsvp" in session && session.rsvp === "going")
                    ? "text-cuw-green"
                    : "text-cuw-secondary",
              )}
            >
              {[live && t.active, status].filter(Boolean).join(" · ")}
            </div>
          )}
        </div>
        {!modern && eventList && "coverStyle" in session ? (
          <img
            alt=""
            src={session.coverStyle === "river" ? riverCover : cityCover}
            className="size-[min(16vw,4rem)] shrink-0 self-center rounded-2xl object-cover object-[78%_60%] max-[350px]:hidden sm:size-20"
          />
        ) : (
          <ChevronRight
            aria-hidden
            size={19}
            className="shrink-0 self-center text-cuw-secondary"
          />
        )}
      </ScheduleLink>
    </li>
  );
}

export function DownloadDocument({
  document,
  className,
}: {
  document: ProgrammeDocument;
  className?: string;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const [status, setStatus] = useState<"idle" | "pending" | "error">("idle");

  async function download() {
    setStatus("pending");
    try {
      const file = await programmeApi.downloadDocument(document.id);
      const url = URL.createObjectURL(file);
      const link = window.document.createElement("a");
      link.href = url;
      link.download = document.fileName;
      window.document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 15_000);
      setStatus("idle");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="max-w-full sm:text-right">
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={download}
        disabled={status === "pending"}
        aria-label={`${status === "pending" ? copy.downloading : copy.download} · ${programmeText(document.title, language)}`}
        className={cn("min-h-11", className)}
      >
        {status === "pending" ? (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        ) : (
          <Download data-icon="inline-start" aria-hidden="true" />
        )}
        {status === "pending" ? copy.downloading : copy.download}
      </Button>
      {status === "error" && (
        <p
          role="alert"
          className="mt-1 max-w-48 text-xs leading-5 text-cuw-red-text"
        >
          {copy.downloadError}
        </p>
      )}
    </div>
  );
}

function DocumentPreview({ document }: { document: ProgrammeDocument }) {
  const { language } = useI18n();
  const load = useCallback(
    async (signal: AbortSignal) => {
      const blob = await programmeApi.downloadDocument(document.id, signal);
      if (
        document.mimeType === "application/pdf" &&
        blob.type.split(";")[0] === "application/pdf"
      )
        return blob;
      return blob.text();
    },
    [document.id, document.mimeType],
  );
  return (
    <ResourceBody resource={useProgrammeResource(load)}>
      {(content) =>
        typeof content === "string" ? (
          <div className="rounded-cuw-12 border border-cuw-line bg-cuw-blue-soft/30 p-4 text-sm leading-7 whitespace-pre-wrap text-cuw-navy [overflow-wrap:anywhere]">
            {document.id === "programme-roundtable-agenda"
              ? content
                  .split("\n")
                  .map((line) => programmeText(line, language))
                  .join("\n")
              : content}
          </div>
        ) : (
          <object
            type="application/pdf"
            aria-label={programmeText(document.title, language)}
            className="h-[65vh] w-full"
            ref={(node) => {
              if (!node) return;
              const url = URL.createObjectURL(content);
              node.data = url;
              return () => URL.revokeObjectURL(url);
            }}
          >
            <DownloadDocument document={document} />
          </object>
        )
      }
    </ResourceBody>
  );
}

export function DocumentList({
  documents,
}: {
  documents: ProgrammeDocument[];
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const [open, setOpen] = useState<string | null>(null);
  if (documents.length === 0)
    return (
      <p className="px-4 py-5 text-sm leading-6 text-cuw-secondary sm:px-5">
        {copy.noDocuments}
      </p>
    );

  return (
    <ul>
      {documents.map((document) => (
        <li
          key={document.id}
          className="grid min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 border-b border-cuw-line px-3 py-4 last:border-b-0 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:gap-x-4 sm:px-5"
        >
          <FileText
            aria-hidden="true"
            className="size-10 shrink-0 rounded-cuw-control bg-cuw-blue-soft p-2.5 text-cuw-blue sm:size-11 sm:p-3"
          />
          <div className="min-w-0">
            <p className="font-semibold leading-6 text-cuw-navy [overflow-wrap:anywhere]">
              {programmeText(document.title, language)}
            </p>
            {document.description && (
              <p className="mt-1 text-[13px] leading-[1.6] text-cuw-secondary">
                {programmeText(document.description, language)}
              </p>
            )}
            <p className="mt-1.5 text-xs leading-5 text-cuw-muted">
              {copy.published}{" "}
              <time dateTime={document.publishedAt}>
                {formatProgrammeDate(document.publishedAt, language, {
                  dateStyle: "medium",
                })}
              </time>
            </p>
          </div>
          <div className="col-span-2 flex flex-wrap items-center gap-2 sm:col-span-1 sm:col-start-3">
            {["text/plain", "application/pdf"].includes(document.mimeType) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="min-h-11"
                aria-expanded={open === document.id}
                onClick={() =>
                  setOpen(open === document.id ? null : document.id)
                }
              >
                {programmeCopy[language].preview}
              </Button>
            )}
            <DownloadDocument document={document} />
          </div>
          {open === document.id && (
            <div className="col-span-full">
              <DocumentPreview document={document} />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}
