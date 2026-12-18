import {
  BookOpenCheck,
  CalendarDays,
  ChevronRight,
  FileText,
  MessageCircle,
  Settings,
} from "lucide-react";
import { Link } from "react-router";
import { chatApi, programmeApi } from "@/api/portal";
import { useI18n } from "@/i18n";
import { roomTitle } from "@/i18n/memberChat";
import { memberCopy } from "@/i18n/member";
import { formatCommunityDate } from "@/i18n/community";
import { useProgrammeResource } from "./useProgrammeResource";
import { ResourceBody } from "./ProgrammeContent";
import { alertLabels, enabled, useAlerts } from "./notifications";
import { appointmentPath, getAgenda, useMemberAgenda } from "./agenda";

export default function UpdatesPage() {
  const { language } = useI18n();
  const { prefs } = useAlerts();
  const labels = alertLabels[language];
  const threads = useProgrammeResource(chatApi.listThreads);
  const docs = useProgrammeResource(programmeApi.listDocuments);
  const { sessions, invitations, now, failed, retry } = useMemberAgenda();
  const { next, later } = getAgenda(sessions, invitations, now);
  const copy = memberCopy[language];
  const row =
    "flex items-center gap-3 py-4 text-cuw-blue hover:underline [&>svg]:size-5 [&>svg]:shrink-0";
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-6 text-cuw-navy">
      <h1 className="mb-3 text-2xl font-semibold">{labels.title}</h1>
      <div className="divide-y divide-cuw-line">
        <ResourceBody resource={threads}>
          {(items) => {
            const unread = items.filter(
              (t) => t.unread > 0 && enabled(t, prefs),
            );
            return unread.length ? (
              unread.map((t) => (
                <Link
                  key={t.id}
                  className={row}
                  to={"/chats/" + encodeURIComponent(t.id)}
                >
                  <MessageCircle />
                  <div className="min-w-0 flex-1">
                    <strong>{roomTitle(t, language)}</strong>
                    {!prefs.hide && (
                      <p className="truncate text-cuw-secondary">
                        {t.lastMessage?.text}
                      </p>
                    )}
                  </div>
                  <span className="rounded-full bg-cuw-blue px-2 text-sm text-white">
                    {t.unread}
                  </span>
                  <ChevronRight />
                </Link>
              ))
            ) : (
              <p className="py-4 text-cuw-secondary">{labels.empty}</p>
            );
          }}
        </ResourceBody>
        {prefs.schedule && (
          <>
            {failed && (
              <button className={row} onClick={retry}>
                {copy.loadError} · {copy.retry}
              </button>
            )}
            {sessions
              .filter(
                (s) =>
                  (s.reflectionStatus === "pending" ||
                    s.reflectionStatus === "draft") &&
                  (!s.reflectionClosesAt ||
                    Date.parse(s.reflectionClosesAt) > now),
              )
              .map((s) => (
                <Link
                  key={s.id}
                  className={row}
                  to={
                    "/programme/reflection?session=" + encodeURIComponent(s.id)
                  }
                >
                  <BookOpenCheck />
                  <div className="flex-1">
                    <strong>{copy.reflection}</strong>
                    <p className="text-cuw-secondary">{s.title}</p>
                  </div>
                  <ChevronRight />
                </Link>
              ))}
            {[next, ...later].slice(0, 4).map(
              (item) =>
                item && (
                  <Link
                    key={appointmentPath(item)}
                    className={row}
                    to={appointmentPath(item)}
                  >
                    <CalendarDays />
                    <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <strong>{item.title}</strong>
                      <p className="text-cuw-secondary">
                        {formatCommunityDate(item.startsAt, language, {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}{" "}
                        · {item.venue}
                      </p>
                    </div>
                    <ChevronRight />
                  </Link>
                ),
            )}
            <ResourceBody resource={docs}>
              {(list) =>
                list.length ? (
                  <Link className={row} to="/programme/documents">
                    <FileText />
                    <div className="flex-1">
                      <strong>{copy.learningMaterials}</strong>
                      <p className="text-cuw-secondary">{list[0].title}</p>
                    </div>
                    <ChevronRight />
                  </Link>
                ) : null
              }
            </ResourceBody>
          </>
        )}
        <Link className={row} to="/account/settings#alerts">
          <Settings />
          {labels.settings}
          <ChevronRight className="ms-auto" />
        </Link>
      </div>
    </div>
  );
}
