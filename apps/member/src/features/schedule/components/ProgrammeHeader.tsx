import { useAppearance } from "@/appearance/useAppearance";
import { capabilities } from "@/api/capabilities";
import type { ReactNode } from "react";
import { useLocation } from "react-router";
import { CalendarDays, Ticket, GraduationCap } from "lucide-react";
import { useMemberArt } from "@/appearance/useMemberArt";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { SectionNav } from "@/components/layout/SectionNav";
import { ScheduleBack } from "@/components/layout/ScheduleLink";

export function ProgrammeHeader({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  const { language } = useI18n();
  const modern = useAppearance() === "modern";
  const { pathname, search } = useLocation();
  const learning = programmeCopy[language].learning;
  const events = pathname.startsWith("/events");
  const art = useMemberArt(events && modern ? "arrival" : "skyline");
  const attendance = pathname === "/programme/attendance";
  const detail =
    pathname.startsWith("/programme/") &&
    !(attendance && capabilities.connected);
  const studying = !events && new URLSearchParams(search).has("learning");
  const links = [
    {
      href: "/programme",
      label: { en: "Agenda", th: "นัดหมาย", zh: "日程" }[language],
      Icon: CalendarDays,
      active: capabilities.connected ? !attendance : !events && !studying,
    },
    ...(capabilities.connected
      ? [
          {
            href: "/programme/attendance",
            label: communityCopy[language].attendance,
            Icon: GraduationCap,
            active: attendance,
          },
        ]
      : [
          {
            href: "/events",
            label: communityCopy[language].events,
            Icon: Ticket,
            active: events,
          },
          {
            href: "/programme?learning=1",
            label: learning,
            Icon: GraduationCap,
            active: studying,
          },
        ]),
  ];
  return (
    <header className="programme-header relative isolate -mx-4 -mt-5 overflow-hidden bg-white px-4 sm:-mx-7 sm:-mt-8 sm:px-7 lg:mx-0 lg:mt-0 lg:rounded-2xl lg:pb-5 max-lg:pt-[env(safe-area-inset-top)]">
      {art && modern && !detail && (
        <img
          {...art}
          alt=""
          className={events ? "programme-scenery river" : "programme-scenery"}
        />
      )}
      {art && !modern && (
        <>
          <img
            {...art}
            alt=""
            className="pointer-events-none max-lg:hidden absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[right_55%] opacity-60 sm:w-4/5 lg:w-3/5"
          />
          <div className="pointer-events-none max-lg:hidden absolute inset-0 -z-10 bg-linear-to-r from-white from-25% via-white/70 via-48% to-transparent" />
        </>
      )}
      {detail && (
        <ScheduleBack
          fallback={
            capabilities.connected ? "/programme" : "/programme?learning=1"
          }
          label={
            capabilities.connected ? memberCopy[language].programme : learning
          }
        />
      )}
      <div className="programme-heading flex flex-wrap min-h-14 items-center justify-between gap-2 pb-3 pt-2 sm:min-h-16 lg:py-5">
        <div className="min-w-0">
          <h1 className="text-[clamp(1.375rem,8vw,1.75rem)] leading-snug font-semibold text-cuw-navy [overflow-wrap:anywhere] sm:text-3xl">
            {title}
          </h1>
          <p className="sr-only mt-1 max-w-2xl text-base text-cuw-secondary lg:not-sr-only">
            {description}
          </p>
        </div>
        {action}
      </div>
      {!detail && (
        <div className="px-0.5 pb-3 [&_.member-segments_.k-button]:[font-size:min(1rem,5.3vw)]!">
          <SectionNav label={memberCopy[language].programme} links={links} />
        </div>
      )}
    </header>
  );
}
