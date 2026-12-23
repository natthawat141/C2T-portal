import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { sqliteMode } from "@/api/portal";
import { useSession } from "@/state/session";
import { ChatDraftProvider } from "@/features/chat/state/ChatDraftProvider";
import { MemberGroupContext, useGroupResource } from "@/state/useMemberGroup";
import { KonstaProvider, Tabbar, TabbarLink } from "konsta/react";
import { NotificationBell } from "@/features/notifications/components/NotificationBell";
import { NetworkNav } from "@/components/layout/SectionNav";
import "./mobile-controls.css";
import { useMemberTabs } from "@/components/layout/useMemberTabs";
import { MemberUIProvider } from "@/shared/ui/MemberUIProvider";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { UnreadBadge } from "@/shared/ui/UnreadBadge";
import { Suspense, useEffect, useState } from "react";
import { alertLabels } from "@/i18n/notifications";
import {
  BookOpen,
  CalendarDays,
  House,
  QrCode,
  MessageCircle,
  UsersRound,
  UserRound,
} from "lucide-react";
import { Link, Navigate, Outlet, useLocation, useMatch } from "react-router";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import { LuxuryLanguageSwitcher } from "@/components/common/LuxuryLanguageSwitcher";
import { guideTitle } from "@/i18n/guide";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { cn } from "@/lib/utils";
import { useChatUnread } from "@/features/notifications/hooks/useChatUnread";

export default function MemberPortalLayout() {
  const { session } = useSession();
  const { pathname } = useLocation();
  if (sqliteMode) {
    // Old bookmarks must not open actions that require the preview-only services.
    if (/^\/chats(\/|$)/.test(pathname))
      return <Navigate to="/support" replace />;
    if (/^\/feed(\/|$)/.test(pathname))
      return <Navigate to="/members" replace />;
    if (/^\/(events|programme\/(documents|attendance))(\/|$)/.test(pathname))
      return <Navigate to="/programme" replace />;
  }
  const profile = session.profile;
  const scope = profile
    ? JSON.stringify([
        profile.memberId,
        profile.enrollmentId ?? profile.cohortLabel,
      ])
    : "";
  return (
    <MemberUIProvider>
      <KonstaProvider theme="ios" materialTouchRipple={false}>
        <MemberScope key={scope} scope={scope} />
      </KonstaProvider>
    </MemberUIProvider>
  );
}

function MemberScope({ scope }: { scope: string }) {
  const membership = useGroupResource();
  return (
    <MemberGroupContext.Provider value={membership}>
      <ChatDraftProvider scope={scope}>
        <MemberShell />
      </ChatDraftProvider>
    </MemberGroupContext.Provider>
  );
}
function MemberShell() {
  const { language, t } = useI18n();
  const copy = memberCopy[language];
  const community = communityCopy[language];
  const { pathname, key } = useLocation();
  const onTabPress = useMemberTabs();
  // Search stays in this signed-in shell, out of URLs and browser storage.
  const [directory, setDirectory] = useState({
    query: "",
    cohort: "",
    friendsOnly: false,
  });
  const {
    unreadCount,
    showInbox,
    alerts: messageAlerts,
    concierge,
  } = useChatUnread(pathname);
  const [offline, setOffline] = useState(!navigator.onLine);
  useEffect(() => {
    const connection = () => setOffline(!navigator.onLine);
    window.addEventListener("offline", connection);
    window.addEventListener("online", connection);
    return () => {
      window.removeEventListener("offline", connection);
      window.removeEventListener("online", connection);
    };
  }, []);
  const alerts = alertLabels[language];
  const unreadLabel = community.unreadMessages.replace(
    "{count}",
    String(unreadCount),
  );
  const isChatThread = useMatch("/chats/:threadId") !== null;
  const isMessages = useMatch({ path: "/chats", end: false }) !== null;
  const isHome = useMatch("/home") !== null;
  const network = /^\/(feed|members|group|friends)(\/|$)/.test(pathname);
  const destinations = [
    { href: "/home", label: copy.home, icon: House, active: isHome },
    {
      href: "/programme",
      label: copy.agenda,
      icon: CalendarDays,
      active: /^\/(programme|events)(\/|$)/.test(pathname),
    },
    {
      href: sqliteMode ? "/members" : "/feed",
      label: sqliteMode ? community.members : community.community,
      icon: UsersRound,
      active: network,
    },
    {
      href: sqliteMode ? "/support" : "/chats",
      label: sqliteMode
        ? { th: "ช่วยเหลือ", en: "Help", zh: "帮助" }[language]
        : community.chats,
      icon: MessageCircle,
      active: sqliteMode ? pathname === "/support" : isMessages,
    },
    {
      href: "/account",
      label: community.me,
      icon: UserRound,
      active: pathname.startsWith("/account"),
    },
  ];

  const mobileItems = destinations.map(
    ({ href, label, active, icon: Icon }) => {
      const hasUnread = href === "/chats" && unreadCount > 0;
      const linkProps = {
        to: href,
        onClick: (event: React.MouseEvent<HTMLAnchorElement>) =>
          onTabPress(event, href),
        "aria-current": active ? ("page" as const) : undefined,
        "aria-describedby": hasUnread ? "member-chat-unread" : undefined,
      };
      const icon = (
        <span aria-hidden className="member-dock-icon">
          <Icon size={24} strokeWidth={1.85} />
          {hasUnread && (
            <span className="member-dock-badge">
              <UnreadBadge count={unreadCount} />
            </span>
          )}
        </span>
      );
      return (
        <TabbarLink
          key={href}
          component={Link}
          linkProps={linkProps}
          active={active}
          icon={icon}
          label={label}
        />
      );
    },
  );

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
          "member-top-bar sticky top-0 z-20 isolate flex min-h-[60px] shrink-0 items-center justify-between gap-2 lg:border-b border-cuw-line bg-white/95 px-4 backdrop-blur-sm sm:px-6 lg:min-h-16 lg:gap-3 xl:px-8",
          !isHome && "max-lg:hidden",
        )}
      >
        <Link
          to="/home"
          aria-label={t.brand}
          className="inline-flex min-h-11 min-w-0 items-center gap-2.5 rounded-cuw-control sm:gap-3 lg:shrink-0"
        >
          <img src={wordmark} className="h-6 w-auto sm:h-[30px]" alt="" />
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
              onClick={(event) => onTabPress(event, href)}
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
                <UnreadBadge count={unreadCount} />
              )}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-1">
          {pathname !== "/account/guide" && (
            <ScheduleLink
              to="/account/guide"
              aria-label={guideTitle[language]}
              title={guideTitle[language]}
              className="flex size-11 items-center justify-center rounded-full text-cuw-navy hover:bg-cuw-blue-soft"
            >
              <BookOpen aria-hidden size={21} strokeWidth={1.9} />
            </ScheduleLink>
          )}
          <ScheduleLink
            to="/account/qr"
            aria-label={
              { th: "QR ของฉัน", en: "My QR code", zh: "我的二维码" }[language]
            }
            className="flex size-11 items-center justify-center rounded-full text-cuw-navy hover:bg-cuw-blue-soft active:bg-cuw-blue-soft"
          >
            <QrCode aria-hidden size={22} strokeWidth={1.9} />
          </ScheduleLink>
          <NotificationBell key={key} alerts={messageAlerts} />
          <LuxuryLanguageSwitcher compact />
        </div>
      </header>

      <main
        id="portal-content"
        data-page={pathname}
        tabIndex={-1}
        className={cn(
          "flex w-full min-w-0 flex-1 flex-col outline-none",
          isMessages
            ? "min-h-0 overflow-hidden"
            : isHome ||
                network ||
                [
                  "/account",
                  "/account/guide",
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
        {network && !sqliteMode && <NetworkNav onSelect={onTabPress} />}
        <Suspense
          fallback={
            <div className="mx-auto w-full max-w-4xl px-4 py-6">
              <LoadingPreview
                kind={
                  isMessages
                    ? "chats"
                    : pathname === "/feed"
                      ? "feed"
                      : isHome
                        ? "home"
                        : "schedule"
                }
                label={copy.loading}
              />
            </div>
          }
        >
          <Outlet
            context={{
              concierge,
              showInbox,
              onTabPress,
              messageAlerts,
              directory,
              setDirectory,
            }}
          />
        </Suspense>
      </main>

      {!isChatThread && (
        <Tabbar
          component="nav"
          aria-label={copy.navigation}
          icons
          labels
          className="member-dock lg:hidden"
          innerClassName="member-dock-items"
        >
          {mobileItems}
        </Tabbar>
      )}
    </div>
  );
}
