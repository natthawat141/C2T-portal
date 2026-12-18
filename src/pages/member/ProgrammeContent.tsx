import { programmeCopy } from "@/i18n/programme";
import { useProgrammeResource } from "./useProgrammeResource";
import { useCallback, useState, type ReactNode } from "react";
import {
  ArrowRight,
  CalendarClock,
  Download,
  FileText,
  MapPin,
} from "lucide-react";
import { Link } from "react-router";
import { programmeApi, type ProgrammeDocument } from "@/api/portal";
import type { Language } from "@/api/types";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { appointmentPath, type Appointment } from "./agenda";
import { communityCopy } from "@/i18n/community";
import { useI18n } from "@/i18n";
import { memberCopy, memberLocale } from "@/i18n/member";
import { cn } from "@/lib/utils";

export function ResourceBody<T>({
  resource,
  children,
  missingMessage,
}: {
  resource: ReturnType<typeof useProgrammeResource<T>>;
  children: (value: T) => ReactNode;
  missingMessage?: string;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const { result, retry } = resource;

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
            className="min-h-10"
          >
            {copy.retry}
          </Button>
        )}
      </div>
    );
  }
  return children(result.value);
}

function formatProgrammeDate(
  value: string,
  language: Language,
  options: Intl.DateTimeFormatOptions,
) {
  return new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    ...options,
  }).format(new Date(value));
}

export function SessionDate({ session }: { session: Appointment }) {
  const { language } = useI18n();
  return (
    <time
      dateTime={session.startsAt}
      className="flex w-14 shrink-0 flex-col-reverse items-center overflow-hidden rounded-xl border border-cuw-line bg-white text-cuw-blue sm:w-16"
    >
      <span
        aria-hidden="true"
        className="py-1 text-[22px] leading-7 font-semibold tabular-nums"
      >
        {formatProgrammeDate(session.startsAt, language, { day: "2-digit" })}
      </span>
      <span
        aria-hidden="true"
        className="w-full bg-cuw-blue py-0.5 text-center text-[13px] font-medium text-white"
      >
        {formatProgrammeDate(session.startsAt, language, { month: "short" })}
      </span>
      <span className="sr-only">
        {formatProgrammeDate(session.startsAt, language, { dateStyle: "long" })}
      </span>
    </time>
  );
}

export function SessionMeta({ session }: { session: Appointment }) {
  const { language } = useI18n();
  const start = formatProgrammeDate(session.startsAt, language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  const end = formatProgrammeDate(session.endsAt, language, {
    hour: "2-digit",
    minute: "2-digit",
  });
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm leading-5 text-cuw-secondary">
      <span className="inline-flex items-center gap-1.5">
        <CalendarClock
          aria-hidden="true"
          className="size-4 shrink-0 text-cuw-blue"
        />
        {start}–{end}
      </span>
      <span className="inline-flex min-w-0 items-start gap-1.5">
        <MapPin
          aria-hidden="true"
          className="mt-0.5 size-4 shrink-0 text-cuw-blue"
        />
        <span className="min-w-0 [overflow-wrap:anywhere]">
          {session.venue}
        </span>
      </span>
    </div>
  );
}

export function SessionRow({ session }: { session: Appointment }) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  return (
    <li className="relative flex min-w-0 items-start gap-3 border-b border-cuw-line px-3 py-4 last:border-b-0 sm:gap-4 sm:px-5 sm:py-5">
      <SessionDate session={session} />
      <div className="min-w-0 flex-1 space-y-2 pt-0.5">
        <Link
          to={appointmentPath(session)}
          className="inline-flex items-center gap-2 rounded-cuw-control text-[16px] leading-6 font-semibold text-cuw-navy [overflow-wrap:anywhere] hover:text-cuw-blue hover:underline hover:underline-offset-4 after:absolute after:inset-0 sm:text-lg"
        >
          <span>
            {session.title}
            {"rsvp" in session ? (
              <span className="block text-sm font-medium text-cuw-green">
                {communityCopy[language].events} ·{" "}
                {communityCopy[language].going}
              </span>
            ) : (
              <span className="sr-only"> · {copy.sessionDetails}</span>
            )}
          </span>
          <ArrowRight
            aria-hidden="true"
            className="size-4 shrink-0 text-cuw-blue"
          />
        </Link>
        <SessionMeta session={session} />
      </div>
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
        aria-label={`${status === "pending" ? copy.downloading : copy.download} · ${document.title}`}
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
            {content}
          </div>
        ) : (
          <object
            type="application/pdf"
            aria-label={document.title}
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
          className="grid min-w-0 grid-cols-[2.25rem_minmax(0,1fr)] gap-x-3 gap-y-2.5 border-b border-cuw-line px-3 py-4 last:border-b-0 sm:grid-cols-[2.75rem_minmax(0,1fr)_auto] sm:gap-x-4 sm:px-5"
        >
          <FileText
            aria-hidden="true"
            className="size-9 shrink-0 rounded-cuw-control bg-cuw-blue-soft p-2 text-cuw-blue sm:size-11 sm:p-3"
          />
          <div className="min-w-0">
            <p className="font-semibold leading-6 text-cuw-navy [overflow-wrap:anywhere]">
              {document.title}
            </p>
            {document.description && (
              <p className="mt-1 text-[13px] leading-[1.6] text-cuw-secondary">
                {document.description}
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
