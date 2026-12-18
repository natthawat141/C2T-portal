import { NavLink } from "react-router";
import {
  CalendarDays,
  Ticket,
  ClipboardCheck,
  FolderOpen,
  MessageSquareText,
} from "lucide-react";
import skylineArt from "@/assets/art/sino-thai-skyline-hero.png";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { cn } from "@/lib/utils";

export function ProgrammeHeader({
  title,
  description,
}: {
  title: string;
  description: string;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const compact = {
    en: ["Agenda", "Events", "Files", "Attendance", "Feedback"],
    th: ["นัดหมาย", "กิจกรรม", "เอกสาร", "เข้าเรียน", "ประเมิน"],
    zh: ["日程", "活动", "资料", "出勤", "反馈"],
  }[language];
  const links = [
    {
      href: "/programme",
      label: copy.schedule,
      Icon: CalendarDays,
      tone: "bg-[#e8f0fc] text-[#274e88]",
    },
    {
      href: "/events",
      label: communityCopy[language].events,
      Icon: Ticket,
      tone: "bg-[#fbefe2] text-[#965926]",
    },
    {
      href: "/programme/documents",
      label: copy.learningMaterials,
      Icon: FolderOpen,
      tone: "bg-[#e4f3f3] text-[#1a696c]",
    },
    {
      href: "/programme/attendance",
      label: communityCopy[language].attendance,
      Icon: ClipboardCheck,
      tone: "bg-[#e5f2ed] text-[#226148]",
    },
    {
      href: "/programme/reflection",
      label: copy.reflection,
      Icon: MessageSquareText,
      tone: "bg-[#efebf7] text-[#654988]",
    },
  ];

  return (
    <header className="@container -mx-4 -mt-5 overflow-hidden border-b border-cuw-line bg-white sm:-mx-7 sm:-mt-8 lg:mx-0 lg:mt-0 lg:rounded-2xl lg:border">
      <div className="relative isolate flex min-h-[84px] flex-col justify-center px-5 py-4 sm:min-h-28 sm:px-7">
        <img
          src={skylineArt}
          alt=""
          className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-full object-cover object-[right_58%] sm:w-3/4"
        />
        <div className="absolute inset-0 -z-10 bg-linear-to-r from-white from-28% via-white/80 to-transparent" />
        <h1 className="w-fit max-w-[82%] text-[clamp(1.55rem,6cqw,2rem)] leading-[1.32] font-semibold text-cuw-navy sm:max-w-[68%]">
          {title}
        </h1>
        <p className="sr-only mt-1 max-w-[60%] text-base text-cuw-secondary sm:not-sr-only">
          {description}
        </p>
      </div>
      <nav
        aria-label={copy.programme}
        className={cn(
          "grid gap-0.5 px-1 sm:px-3 @min-[800px]:grid-cols-[1fr_1fr_1.35fr_1.1fr_1.35fr]",
          language === "en"
            ? "grid-cols-[1fr_0.9fr_0.75fr_1.43fr_1.28fr]"
            : "grid-cols-[1.25fr_1fr_1fr_1fr_1fr]",
        )}
      >
        {links.map(({ href, label, Icon, tone }, index) => (
          <NavLink
            to={href}
            end
            aria-label={label}
            key={href}
            className="group relative flex min-h-14 min-w-0 flex-col items-center justify-center gap-1.5 py-3 text-center text-[clamp(.72rem,3.5cqw,.91rem)] leading-5 font-medium text-cuw-secondary hover:text-cuw-blue aria-[current=page]:font-semibold aria-[current=page]:text-cuw-blue aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-[12%] aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-t-full aria-[current=page]:after:bg-cuw-blue @min-[640px]:flex-row @min-[640px]:gap-2 @min-[800px]:text-[15px]"
          >
            <span
              className={cn(
                "grid size-10 shrink-0 place-items-center rounded-[14px] transition-colors group-hover:bg-cuw-blue-soft group-aria-[current=page]:bg-cuw-blue group-aria-[current=page]:text-white",
                tone,
              )}
            >
              <Icon aria-hidden="true" size={22} strokeWidth={1.85} />
            </span>
            <span className="@min-[800px]:hidden">{compact[index]}</span>
            <span className="hidden @min-[800px]:inline">
              {index === 0 ? compact[0] : label}
            </span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
