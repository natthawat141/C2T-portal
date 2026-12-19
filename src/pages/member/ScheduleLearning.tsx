import {
  ArrowRight,
  BookOpenCheck,
  Clock3,
  History,
  MessageCircleQuestion,
  Star,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ClipboardCheck,
  FolderOpen,
  MessageSquareText,
  type LucideIcon,
} from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import type { ProgrammeSession } from "@/shared/models";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";
import { communityCopy } from "@/i18n/community";
import { programmeCopy } from "@/i18n/programme";
import {
  type Appointment,
  appointmentPath,
  byStartTime,
  type useMemberAgenda,
  type getAgenda,
} from "./agenda";
import { ScheduleLink } from "./ScheduleLink";
import { scheduleCopy, formatProgrammeDate } from "./ScheduleCopy";

export function Resources({
  learning = false,
  showReflections = false,
}: {
  learning?: boolean;
  showReflections?: boolean;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const resources = [
    {
      label: copy.learningMaterials,
      href: "/programme/documents",
      Icon: FolderOpen,
    },
    {
      label: communityCopy[language].attendance,
      href: "/programme/attendance",
      Icon: ClipboardCheck,
    },
  ];
  if (showReflections) {
    resources.push({
      label: learning ? scheduleCopy[language].allReflections : copy.reflection,
      href: "/programme/reflection",
      Icon: MessageSquareText,
    });
  }
  return (
    <section className="min-w-0 divide-y divide-cuw-line bg-white lg:rounded-2xl lg:border lg:border-cuw-line">
      <h2 className="px-4 py-3 text-lg font-semibold sm:px-6">
        {scheduleCopy[language].resources}
      </h2>
      {resources.map(({ label, href, Icon }) => (
        <ScheduleLink
          key={href}
          to={href}
          className="flex min-h-16 items-center gap-3 px-4 py-2 text-base font-medium text-cuw-navy hover:bg-cuw-blue-soft/40 sm:px-6"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cuw-blue-soft text-cuw-blue">
            <Icon size={21} aria-hidden />
          </span>
          {label}
          <ChevronRight
            aria-hidden
            size={18}
            className="ms-auto shrink-0 text-cuw-secondary"
          />
        </ScheduleLink>
      ))}
    </section>
  );
}

function WeeklyReflection({ items }: { items: ProgrammeSession[] }) {
  const { language } = useI18n();
  const labels = scheduleCopy[language];
  return (
    <section
      className="m-4 rounded-[20px] bg-[#fcf5ea] px-4 py-4 sm:m-6 sm:px-6 sm:py-6"
      aria-labelledby="weekly-heading"
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2
          id="weekly-heading"
          className="flex items-center gap-2 text-xl font-semibold text-cuw-navy"
        >
          <BookOpenCheck
            size={23}
            aria-hidden
            className="shrink-0 text-[#8b571e]"
          />
          {memberCopy[language].reflection}
        </h2>
        <span className="inline-flex items-center gap-1.5 text-[15px] text-cuw-secondary">
          <Clock3 aria-hidden size={16} />
          {labels.duration}
        </span>
      </div>
      <p className="mt-1.5 text-base leading-relaxed text-pretty text-cuw-secondary">
        {labels.weeklyPrompt}
      </p>
      <ul className="mt-4 divide-y divide-[#e2dbcd]">
        {items.map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center gap-x-5 gap-y-3 py-4 first:pt-0 last:pb-0"
          >
            <div className="min-w-0 flex-1 basis-56">
              <p className="text-[17px] font-semibold text-cuw-navy [overflow-wrap:anywhere]">
                {session.title}
              </p>
              {session.reflectionClosesAt && (
                <time
                  className="mt-0.5 block text-[15px] font-medium text-[#865019]"
                  dateTime={session.reflectionClosesAt}
                >
                  {programmeCopy[language].deadline}{" "}
                  {formatProgrammeDate(session.reflectionClosesAt, language, {
                    day: "numeric",
                    month: "short",
                    hour: "2-digit",
                    minute: "2-digit",
                    hourCycle: "h23",
                  })}
                </time>
              )}
            </div>
            <ScheduleLink
              className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-cuw-blue px-5 py-2 text-base font-semibold text-white hover:bg-cuw-blue focus-visible:outline-offset-4 min-[500px]:w-auto"
              to={
                "/programme/reflection?session=" +
                encodeURIComponent(session.id)
              }
            >
              {session.reflectionStatus === "draft"
                ? labels.draft
                : labels.openForm}
              {items.length > 1 && (
                <span className="sr-only"> · {session.title}</span>
              )}
              <ArrowRight size={19} aria-hidden />
            </ScheduleLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

type Work = {
  session: Appointment;
  kind: "preClass" | "feedback" | "network" | "reflection";
};
type Panel = "before" | "after" | "answers";

function WorkSection({
  panel,
  items,
  Icon,
}: {
  panel: Panel;
  items: Work[];
  Icon: LucideIcon;
}) {
  const { language } = useI18n();
  const labels = scheduleCopy[language];
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  if (!items.length) return null;
  const open = state?.learningPanel === panel;
  const id = "learning-" + panel;
  const sent = panel === "answers";
  // Keep the expanded action on the same history entry when a member visits a form.
  function toggle() {
    navigate(
      { pathname, search },
      {
        replace: true,
        state: {
          ...state,
          learningPanel: open ? null : panel,
          scrollY: window.scrollY,
        },
      },
    );
  }
  return (
    <section>
      <h2>
        <button
          type="button"
          className="flex min-h-16 w-full items-center gap-3 px-4 py-3 text-start text-[17px] font-semibold text-cuw-navy hover:bg-cuw-blue-soft/40 focus-visible:outline-offset-[-3px] sm:px-6"
          onClick={toggle}
          aria-expanded={open}
          aria-controls={id}
        >
          <span
            className={
              "grid size-10 shrink-0 place-items-center rounded-xl " +
              (panel === "before"
                ? "bg-[#e5f3f2] text-[#176765]"
                : sent
                  ? "bg-cuw-blue-soft text-cuw-blue"
                  : "bg-[#fbefdf] text-[#91521d]")
            }
          >
            <Icon size={21} aria-hidden />
          </span>
          <span className="min-w-0 grow">{labels[panel]}</span>
          <ChevronDown
            aria-hidden
            className={open ? "shrink-0 rotate-180" : "shrink-0"}
            size={21}
          />
        </button>
      </h2>
      <ul
        id={id}
        hidden={!open}
        className="divide-y divide-cuw-line border-t border-cuw-line bg-cuw-surface"
      >
        {items.map(({ session, kind }) => {
          const weekly = kind === "reflection";
          const name = weekly
            ? memberCopy[language].reflection
            : programmeCopy[language][kind];
          return (
            <li key={kind + session.id}>
              <ScheduleLink
                to={
                  weekly
                    ? "/programme/reflection?session=" +
                      encodeURIComponent(session.id)
                    : appointmentPath(session) + "#" + kind
                }
                className="flex min-h-16 flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-cuw-blue-soft sm:px-6"
              >
                <span className="min-w-0 grow basis-44 [overflow-wrap:anywhere]">
                  <span className="block text-base font-semibold text-cuw-navy">
                    {session.title}
                  </span>
                  <span className="block text-[15px] text-cuw-secondary">
                    {sent && name + " · "}
                    {formatProgrammeDate(session.startsAt, language, {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </span>
                </span>
                <span
                  className={
                    "inline-flex items-center gap-1 text-[15px] font-medium " +
                    (sent ? "text-cuw-green" : "text-cuw-blue")
                  }
                >
                  {sent && <CheckCircle2 size={16} aria-hidden />}
                  {sent
                    ? labels.sent
                    : kind === "preClass"
                      ? labels.ask
                      : labels.rate}
                  <ChevronRight size={17} aria-hidden />
                </span>
              </ScheduleLink>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function ScheduleLearning({
  sessions,
  invitations,
  now,
  reflections,
}: Pick<
  ReturnType<typeof useMemberAgenda>,
  "sessions" | "invitations" | "now"
> &
  Pick<ReturnType<typeof getAgenda>, "reflections">) {
  const before: Work[] = [];
  const after: Work[] = [];
  const sent: Work[] = [];
  for (const session of sessions) {
    if (Date.parse(session.startsAt) > now) {
      (session.questionSubmitted ? sent : before).push({
        session,
        kind: "preClass",
      });
    } else if (Date.parse(session.endsAt) <= now) {
      (session.feedbackSubmitted ? sent : after).push({
        session,
        kind: "feedback",
      });
      if (session.reflectionStatus === "submitted")
        sent.push({ session, kind: "reflection" });
    }
  }
  for (const session of invitations) {
    if (session.category === "networking" && Date.parse(session.endsAt) <= now)
      (session.feedbackSubmitted ? sent : after).push({
        session,
        kind: "network",
      });
  }
  before.sort((a, b) => byStartTime(a.session, b.session));
  for (const list of [after, sent])
    list.sort((a, b) => byStartTime(b.session, a.session));
  return (
    <div className="divide-y divide-cuw-line">
      {reflections.length > 0 && <WeeklyReflection items={reflections} />}
      <WorkSection panel="before" Icon={MessageCircleQuestion} items={before} />
      <WorkSection panel="after" Icon={Star} items={after} />
      <WorkSection panel="answers" Icon={History} items={sent} />
    </div>
  );
}
