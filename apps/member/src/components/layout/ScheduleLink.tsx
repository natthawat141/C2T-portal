import type { ComponentProps, MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft } from "lucide-react";
import { guideTitle } from "@/i18n/guide";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { profileLabels } from "@/i18n/account";
import { alertLabels } from "@/i18n/notifications";
import { useOpenDetail } from "./ScheduleScroll";

function regularClick(event: MouseEvent<HTMLAnchorElement>) {
  return (
    !event.defaultPrevented &&
    event.button === 0 &&
    !event.altKey &&
    !event.metaKey &&
    !event.shiftKey &&
    !event.ctrlKey &&
    !event.currentTarget.target
  );
}

// Keep the viewport with the originating history entry, including its filter.
export function ScheduleLink({
  to,
  children,
  onClick,
  ...rest
}: Omit<ComponentProps<typeof Link>, "to"> & { to: string }) {
  const open = useOpenDetail();
  return (
    <Link
      {...rest}
      to={to}
      onClick={(event) => {
        onClick?.(event);
        if (!regularClick(event)) return;
        event.preventDefault();
        open(to);
      }}
    >
      {children}
    </Link>
  );
}

export function ScheduleBack({
  fallback,
  label,
  iconOnly = false,
}: {
  fallback: string;
  iconOnly?: boolean;
  label: string;
}) {
  const { language } = useI18n();
  const { state } = useLocation();
  const navigate = useNavigate();
  const from = String(state?.from ?? "");
  const member = memberCopy[language];
  const community = communityCopy[language];
  const destinations = new Map([
    ["/home", member.home],
    ["/account", community.backToAccount],
    ["/account/guide", guideTitle[language]],
    [
      "/account/qr?mode=friend",
      { th: "QR ของฉัน", en: "My QR code", zh: "我的二维码" }[language],
    ],
    ["/group", community.group],
    ["/members", community.members],
    ["/feed", community.feed],
    ["/updates", alertLabels[language].title],
    ["/friends", profileLabels[language].friends],
    ["/chats", fallback === "/chats" ? label : community.chats],
    ["/support", member.support],
    ["/support?data=access", member.support],
    ["/support?data=remove", member.support],
    ["/programme/documents", member.learningMaterials],
    ["/programme", member.backToSchedule],
    ["/programme?period=past", member.backToSchedule],
    ["/programme?period=all", member.backToSchedule],
    ["/programme?learning=1", programmeCopy[language].learning],
    ["/programme/attendance", community.attendance],
    ["/events", community.backToEvents],
    ["/events?pending=1", community.backToEvents],
    ["/events?category=group", community.backToEvents],
    ["/events?category=programme", community.backToEvents],
    ["/events?category=networking", community.backToEvents],
  ]);
  const origin =
    destinations.get(from) ??
    (/^\/chats\/[^/?#]+$/.test(from)
      ? community.chats
      : /^\/programme\/sessions\/[^/?#]+$/.test(from)
        ? member.sessionDetails
        : /^\/events\/[^/?#]+$/.test(from)
          ? community.viewEvent
          : /^\/members\/[^/?#]+$/.test(from)
            ? community.members
            : undefined);
  return (
    <Link
      aria-label={origin ?? label}
      className={
        iconOnly
          ? "inline-flex size-11 shrink-0 items-center justify-center rounded-full text-cuw-blue hover:bg-cuw-blue-soft"
          : "inline-flex min-h-11 w-fit items-center gap-2 rounded-lg font-medium text-cuw-blue hover:underline"
      }
      to={origin ? from : fallback}
      state={{ scrollY: origin ? state?.scrollY : 0 }}
      replace={!!origin || fallback === "/chats"}
      onClick={(event) => {
        // Pop the original entry to retain its own parent on nested visits.
        if (!origin || !state?.previousKey || !regularClick(event)) return;
        event.preventDefault();
        navigate(-1);
      }}
    >
      <ArrowLeft size={20} aria-hidden />
      {!iconOnly && (origin ?? label)}
    </Link>
  );
}
