import { useEffect, useState } from "react";
import { alertLabels } from "@/pages/member/notifications";
import {
  Bell,
  CalendarDays,
  House,
  MessageCircle,
  UsersRound,
  UserRound,
} from "lucide-react";
import { Link, Outlet, useLocation, useMatch } from "react-router";
import wordmark from "@/assets/brand/c2t-wordmark.svg";
import { LuxuryLanguageSwitcher } from "@/components/common/LuxuryLanguageSwitcher";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { cn } from "@/lib/utils";
import { useChatUnread } from "@/pages/member/useChatUnread";

export default function MemberPortalLayout() {
  const { language, t } = useI18n();
  const copy = memberCopy[language];
  const community = communityCopy[language];
  const { pathname } = useLocation();
  const { unreadCount, hasAlerts, concierge } = useChatUnread(pathname);
  const [expired, setExpired] = useState(false);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const expire = () => setExpired(true);
    const connection = () => setOffline(!navigator.onLine);
    window.addEventListener("c2t-session-expired", expire);
    window.addEventListener("offline", connection);
    window.addEventListener("online", connection);
    return () => {
      window.removeEventListener("c2t-session-expired", expire);
      window.removeEventListener("offline", connection);
      window.removeEventListener("online", connection);
    };
  }, []);
  const alerts = alertLabels[language];
  const unreadLabel = community.unreadMessages.replace(
    "{count}",
    String(unreadCount),
  );
  const unreadDisplay = unreadCount > 99 ? "99+" : unreadCount;
  const isChatThread = useMatch("/chats/:threadId") !== null;
  const isMessages = useMatch({ path: "/chats", end: false }) !== null;
  const isHome = useMatch("/home") !== null;
  const network = /^\/(feed|members|group|friends)(\/|$)/.test(pathname);
  if (expired)
    return (
      <main className="mx-auto max-w-md px-5 py-16 text-cuw-navy">
        <h1 className="text-xl font-semibold">{alerts.expired}</h1>
        <a
          href="/login"
          className="mt-6 inline-flex min-h-12 items-center rounded-xl bg-cuw-navy px-6 text-white"
        >
          {alerts.login}
        </a>
      </main>
    );
  const destinations = [
    { href: "/home", label: copy.home, icon: House, active: isHome },
    {
      href: "/programme",
      label: copy.agenda,
      icon: CalendarDays,
      active: /^\/(programme|events)(\/|$)/.test(pathname),
    },
    {
      href: "/feed",
      label: community.community,
      icon: UsersRound,
      active: network,
    },
    {
      href: "/chats",
      label: community.chats,
      icon: MessageCircle,
      active: isMessages,
    },
    {
      href: "/account",
      label: community.me,
      icon: UserRound,
      active: pathname.startsWith("/account"),
    },
  ];

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col bg-cuw-surface",
        isMessages ? "overflow-hidden lg:h-dvh" : "min-h-dvh",
        isMessages && !isChatThread && "max-lg:h-dvh",
      )}
    >
      <a
        href="#portal-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-cuw-control focus:bg-cuw-navy focus:px-4 focus:py-3 focus:text-white"
      >
        {copy.skipToContent}
      </a>
      {unreadCount > 0 && (
        <span id="member-chat-unread" hidden>
          {unreadLabel}
        </span>
      )}
      <header
        className={cn(
          "sticky top-0 z-20 isolate flex min-h-[60px] shrink-0 items-center justify-between gap-2 border-b border-cuw-line bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:min-h-16 lg:gap-3 xl:px-8",
          !isHome && "max-lg:hidden",
        )}
      >
        <Link
          to="/home"
          aria-label={t.brand}
          className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-cuw-control sm:gap-3 lg:shrink-0"
        >
          <img src={wordmark} className="h-7 w-auto sm:h-[30px]" alt="" />
        </Link>

        <nav
          aria-label={copy.navigation}
          className="hidden min-w-0 flex-1 items-center justify-center gap-0.5 lg:flex xl:gap-1.5"
        >
          {destinations.map(({ href, label, active, icon: Icon }) => (
            <Link
              aria-current={active ? "page" : undefined}
              key={href}
              to={href}
              aria-describedby={
                href === "/chats" && unreadCount > 0
                  ? "member-chat-unread"
                  : undefined
              }
              className={cn(
                "relative inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-[15px] leading-5 whitespace-nowrap transition-colors xl:gap-2 xl:px-3 xl:text-base",
                active
                  ? "bg-cuw-blue-soft font-semibold text-cuw-blue"
                  : "font-medium text-cuw-secondary hover:bg-cuw-blue-soft/65 hover:text-cuw-navy",
              )}
            >
              <Icon aria-hidden="true" className="size-4 shrink-0" />
              {label}
              {href === "/chats" && unreadCount > 0 && (
                <span
                  aria-hidden="true"
                  className="inline-flex h-4 min-w-4 shrink-0 items-center justify-center rounded-full bg-cuw-blue px-1 text-[10px] leading-4 font-semibold text-white tabular-nums"
                >
                  {unreadDisplay}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          <Link
            to="/updates"
            className="relative grid size-11 place-items-center rounded-full text-cuw-secondary hover:bg-cuw-blue-soft aria-[current=page]:text-cuw-blue"
            aria-current={pathname === "/updates" ? "page" : undefined}
            aria-label={
              { en: "Notifications", th: "การแจ้งเตือน", zh: "通知" }[language]
            }
          >
            <Bell size={21} />
            {hasAlerts && (
              <span className="absolute top-2 right-2 size-2.5 rounded-full border-2 border-white bg-cuw-blue" />
            )}
          </Link>
          <LuxuryLanguageSwitcher compact />
        </div>
      </header>

      <main
        id="portal-content"
        tabIndex={-1}
        className={cn(
          "flex w-full min-w-0 flex-1 flex-col outline-none",
          isMessages
            ? "min-h-0 overflow-hidden"
            : isHome ||
                network ||
                [
                  "/account",
                  "/account/edit",
                  "/account/card",
                  "/updates",
                ].includes(pathname)
              ? "bg-white"
              : "mx-auto max-w-[1440px] px-4 py-5 sm:px-7 sm:py-8 lg:px-8 lg:py-9 xl:px-11",
          pathname === "/programme" && "max-lg:bg-white",
        )}
      >
        {offline && (
          <p
            role="alert"
            className="flex flex-wrap items-center justify-center gap-2 bg-amber-50 px-4 text-cuw-navy"
          >
            {alerts.offline}
            <button
              type="button"
              className="min-h-11 font-semibold underline"
              onClick={() => window.location.reload()}
            >
              {copy.retry}
            </button>
          </p>
        )}
        <Outlet context={{ concierge }} />
      </main>

      {!isChatThread && (
        <nav
          aria-label={copy.navigation}
          className="sticky bottom-0 z-20 grid shrink-0 grid-cols-5 border-t border-cuw-line bg-white/95 px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur-sm lg:hidden"
        >
          {destinations.map(({ href, label, active, icon: Icon }) => (
            <Link
              aria-current={active ? "page" : undefined}
              key={href}
              to={href}
              aria-describedby={
                href === "/chats" && unreadCount > 0
                  ? "member-chat-unread"
                  : undefined
              }
              className={cn(
                "group mx-auto flex w-full max-w-40 min-h-[51px] flex-col items-center justify-center gap-0.5 rounded-cuw-control px-0.5 py-1 text-center text-[clamp(11px,3.2vw,13px)] leading-4 transition-colors",
                active
                  ? "font-semibold text-cuw-blue"
                  : "font-medium text-cuw-secondary hover:bg-[var(--surface-subtle)] hover:text-cuw-navy",
              )}
            >
              <span
                aria-hidden="true"
                className="relative grid h-7 w-11 place-items-center rounded-full transition-colors group-aria-[current=page]:bg-cuw-blue group-aria-[current=page]:text-white"
              >
                <Icon className="size-[19px] shrink-0" />
                {href === "/chats" && unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 grid min-h-4 min-w-4 ring-2 ring-white place-items-center rounded-full bg-cuw-blue px-0.5 text-[9px] leading-3 font-semibold text-white tabular-nums">
                    {unreadDisplay}
                  </span>
                )}
              </span>
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
