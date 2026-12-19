import { type ReactNode } from "react";
import {
  BookOpenCheck,
  CalendarDays,
  Check,
  ChevronRight,
  FileText,
  Mail,
} from "lucide-react";
import { Link } from "react-router";
import { programmeApi } from "@/api/portal";
import { ChatAvatar } from "@/components/chat/ChatAvatar";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { roomTitle } from "@/i18n/memberChat";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import {
  appointmentPath,
  byStartTime,
  getAgenda,
  isRequiredPending,
  useMemberAgenda,
} from "./agenda";
import { alertLabels, useAlerts } from "./notifications";
import { formatProgrammeDate, scheduleCopy } from "./ScheduleCopy";
import { ResourceBody } from "./ProgrammeContent";
import type { MessageAlerts } from "./useChatUnread";
import { useProgrammeResource } from "./useProgrammeResource";

function Notice({
  to,
  icon,
  title,
  children,
  count,
}: {
  to: string;
  icon: ReactNode;
  title: string;
  children?: ReactNode;
  count?: number;
}) {
  const { language } = useI18n();
  return (
    <Link
      to={to}
      className="-mx-2 flex min-h-16 items-center gap-3 rounded-2xl px-2 py-2.5 hover:bg-cuw-surface focus-visible:outline-2 focus-visible:outline-cuw-blue active:bg-cuw-blue-soft motion-safe:transition motion-safe:active:scale-[.985]"
    >
      {icon}
      <div className="min-w-0 flex-1 text-[15px] leading-relaxed text-cuw-secondary [overflow-wrap:anywhere]">
        <p className="text-base leading-snug font-semibold text-cuw-navy">
          {title}
        </p>
        {children}
      </div>
      {count ? (
        <span className="min-w-6 rounded-full bg-cuw-blue px-1.5 text-center text-sm leading-6 font-semibold text-white">
          <span aria-hidden>{count}</span>
          <span className="sr-only">
            {communityCopy[language].unreadMessages.replace(
              "{count}",
              String(count),
            )}
          </span>
        </span>
      ) : (
        <ChevronRight
          aria-hidden
          size={18}
          className="shrink-0 text-cuw-secondary"
        />
      )}
    </Link>
  );
}

const iconStyle =
  "size-11 shrink-0 rounded-full bg-cuw-blue-soft p-2.5 text-cuw-blue";
const heading = "pt-3 pb-1 text-base font-semibold text-cuw-secondary";

function PreviewCount({ shown, total }: { shown: number; total: number }) {
  const { language } = useI18n();
  if (shown >= total) return null;
  const summary = {
    th: shown + " จาก " + total,
    en: shown + " of " + total,
    zh: "显示 " + shown + " / " + total,
  }[language];
  return (
    <span className="ms-2 inline-block text-sm font-normal tabular-nums">
      {summary}
    </span>
  );
}

function Time({ date }: { date: string }) {
  const { language } = useI18n();
  return (
    <time dateTime={date}>
      {formatProgrammeDate(date, language, {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })}
    </time>
  );
}

function Clear() {
  const { language } = useI18n();
  const labels = alertLabels[language];
  return (
    <div
      role="status"
      className="py-6 text-center text-base text-cuw-secondary"
    >
      <Check
        aria-hidden
        size={40}
        className="mx-auto mb-3 rounded-full bg-emerald-50 p-2 text-emerald-800"
      />
      <p className="font-semibold text-cuw-navy">{labels.clear}</p>
      {labels.clearHint}
    </div>
  );
}

function Retry({ retry }: { retry: () => void }) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-3 py-2 text-base text-cuw-secondary"
    >
      {copy.loadError}
      <button
        type="button"
        onClick={retry}
        className="min-h-11 font-semibold text-cuw-blue"
      >
        {copy.retry}
      </button>
    </div>
  );
}

function Materials() {
  const { language } = useI18n();
  const docs = useProgrammeResource(programmeApi.listDocuments);
  return (
    <ResourceBody resource={docs}>
      {(items) =>
        items.length > 0 && (
          <Notice
            icon={<FileText aria-hidden className={iconStyle} />}
            title={memberCopy[language].learningMaterials}
            to="/programme/documents"
          >
            {
              [...items].sort(
                (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
              )[0].title
            }
          </Notice>
        )
      }
    </ResourceBody>
  );
}

function ProgrammeNotices({
  compact,
  canShowClear,
}: {
  compact: boolean;
  canShowClear: boolean;
}) {
  const { language } = useI18n();
  const Heading = compact ? "h3" : "h2";
  const copy = memberCopy[language];
  const labels = alertLabels[language];
  const { sessions, invitations, now, loading, failed, retry } =
    useMemberAgenda();
  const { confirmed, pending, reflections } = getAgenda(
    sessions,
    invitations,
    now,
  );
  const needsReply = confirmed.filter(
    (item) => isRequiredPending(item) && Date.parse(item.startsAt) > now,
  );
  const requests = [...needsReply, ...pending].sort(byStartTime);
  const total = reflections.length + requests.length;
  const limit = compact ? 3 : total;
  const upcoming = confirmed.filter((item) => !needsReply.includes(item));
  if (loading) return <LoadingPreview kind="schedule" label={copy.loading} />;
  return (
    <>
      {failed && <Retry retry={retry} />}
      {total > 0 && (
        <section>
          <Heading className={heading}>
            {labels.action}
            <PreviewCount shown={limit} total={total} />
          </Heading>
          {reflections.slice(0, limit).map((s) => (
            <Notice
              key={s.id}
              title={copy.reflection}
              to={"/programme/reflection?session=" + encodeURIComponent(s.id)}
              icon={
                <BookOpenCheck
                  aria-hidden
                  className="size-11 shrink-0 rounded-full bg-amber-50 p-2.5 text-amber-800"
                />
              }
            >
              <p>{s.title}</p>
              {s.reflectionClosesAt && (
                <p className="font-medium text-amber-800">
                  {labels.due} <Time date={s.reflectionClosesAt} />
                </p>
              )}
            </Notice>
          ))}
          {requests
            .slice(0, Math.max(0, limit - reflections.length))
            .map((item) => (
              <Notice
                key={item.id}
                to={appointmentPath(item)}
                icon={<Mail className={iconStyle} aria-hidden />}
                title={item.title}
              >
                <p>
                  {isRequiredPending(item)
                    ? scheduleCopy[language].required
                    : labels.rsvp}{" "}
                  · <Time date={item.startsAt} />
                </p>
              </Notice>
            ))}
        </section>
      )}
      {canShowClear && total === 0 && !failed && <Clear />}
      {!compact && (
        <>
          {upcoming.length > 0 && (
            <section>
              <Heading className={heading}>{labels.upcoming}</Heading>
              {upcoming.slice(0, 4).map((item) => (
                <Notice
                  key={appointmentPath(item)}
                  to={appointmentPath(item)}
                  title={item.title}
                  icon={<CalendarDays aria-hidden className={iconStyle} />}
                >
                  <Time date={item.startsAt} /> · {item.venue}
                </Notice>
              ))}
              {upcoming.length > 4 && (
                <Link
                  to="/programme"
                  className="flex min-h-12 items-center gap-2 font-semibold text-cuw-blue"
                >
                  {copy.viewSchedule}
                  <ChevronRight aria-hidden size={18} />
                </Link>
              )}
            </section>
          )}
          <Materials />
        </>
      )}
    </>
  );
}

export default function NotificationList({
  alerts,
  compact = false,
}: {
  alerts: MessageAlerts;
  compact?: boolean;
}) {
  const { language } = useI18n();
  const { prefs } = useAlerts();
  const { threads, status, retry } = alerts;
  const Heading = compact ? "h3" : "h2";
  const visibleThreads = compact ? threads.slice(0, 2) : threads;
  const clear = status === "ready" && !threads.length;
  return (
    <div className="pb-2">
      {status === "loading" && (
        <LoadingPreview kind="chats" label={memberCopy[language].loading} />
      )}
      {status === "failed" && <Retry retry={retry} />}
      {threads.length > 0 && (
        <section>
          <Heading className={heading}>
            {alertLabels[language].unread}
            <PreviewCount
              shown={visibleThreads.length}
              total={threads.length}
            />
          </Heading>
          {visibleThreads.map((thread) => (
            <Notice
              key={thread.id}
              title={roomTitle(thread, language)}
              to={"/chats/" + encodeURIComponent(thread.id)}
              icon={<ChatAvatar thread={thread} className="size-11" />}
              count={thread.unread}
            >
              {thread.lastMessage && (
                <>
                  {!prefs.hide && (
                    <p className="truncate">{thread.lastMessage.text}</p>
                  )}
                  <Time date={thread.lastMessage.createdAt} />
                </>
              )}
            </Notice>
          ))}
        </section>
      )}
      {prefs.schedule ? (
        <ProgrammeNotices compact={compact} canShowClear={clear} />
      ) : (
        clear && <Clear />
      )}
    </div>
  );
}
