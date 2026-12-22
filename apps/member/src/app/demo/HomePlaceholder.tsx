import { useEffect, useState } from "react";
import {
  Calendar,
  CalendarCheck,
  Check,
  ChevronRight,
  CreditCard,
  Crown,
  FileText,
  Heart,
  Home,
  LogOut,
  MapPin,
  MessageCircle,
  Newspaper,
  RotateCcw,
  User,
  Users,
  UsersRound,
} from "lucide-react";
import { useNavigate } from "react-router";
import sinoThaiSkylineHero from "@/assets/art/sino-thai-skyline-hero.png";
import memberAvatar from "@/assets/samples/member-avatar.png";
import { MemberChatWorkspace } from "@/features/chat/pages/MemberChatWorkspace";
import { DemoNavigator } from "@/features/onboarding/components/DemoNavigator";
import { LuxuryLanguageSwitcher } from "@/components/common/LuxuryLanguageSwitcher";
import { RouteTransition } from "@/components/common/RouteTransition";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOnboarding } from "@/features/onboarding/state/onboarding";
import { useSession } from "@/state/session";

type HomeTab = "home" | "chats" | "events" | "feed" | "me";

export default function HomePlaceholder({
  initialTab = "home",
}: {
  initialTab?: HomeTab;
}) {
  const { language, t } = useI18n();
  const { session, clearSession } = useSession();
  const { draft } = useOnboarding();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState<HomeTab>(initialTab);
  const [unreadChats, setUnreadChats] = useState<number>(4);
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [rsvpedEvents, setRsvpedEvents] = useState<Record<string, boolean>>({});
  const [likedPosts, setLikedPosts] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const profile = session.profile;
  const displayName =
    draft.displayName.trim() ||
    (language === "th" ? "คุณอเล็กซ์" : (profile?.registeredName ?? "Alex Chen"));
  const cohortNum = (profile?.cohortLabel ?? "01").replace(/^0/, "");
  const tierLabel = profile?.tierLabel ?? "Founding Member";

  function handleLogout() {
    clearSession();
    navigate("/login");
  }

  const navItems: Array<{
    key: HomeTab;
    label: string;
    icon: typeof Home;
  }> = [
    { key: "home", label: t.homePlaceholder.nav.home, icon: Home },
    { key: "chats", label: t.homePlaceholder.nav.chats, icon: MessageCircle },
    { key: "events", label: t.homePlaceholder.nav.events, icon: Calendar },
    { key: "feed", label: t.homePlaceholder.nav.feed, icon: Newspaper },
    { key: "me", label: t.homePlaceholder.nav.me, icon: User },
  ];

  const services = [
    {
      key: "schedule",
      label: t.homePlaceholder.services.schedule,
      icon: Calendar,
    },
    {
      key: "attendance",
      label: t.homePlaceholder.services.attendance,
      icon: CalendarCheck,
    },
    {
      key: "documents",
      label: t.homePlaceholder.services.documents,
      icon: FileText,
    },
    {
      key: "group",
      label: t.homePlaceholder.services.group,
      icon: UsersRound,
    },
    {
      key: "members",
      label: t.homePlaceholder.services.members,
      icon: Users,
    },
    {
      key: "card",
      label: t.homePlaceholder.services.card,
      icon: CreditCard,
    },
  ];

  const previewEvents = [
    {
      id: "ev-1",
      title:
        language === "th"
          ? "Executive Roundtable: โอกาสการลงทุนไทย–จีน 2026"
          : language === "zh"
            ? "高管圆桌：2026 中泰跨境投资新机遇"
            : "Executive Roundtable: Sino-Thai Investment Outlook",
      date: "Sat 10:00 · Park Hyatt Bangkok",
    },
    {
      id: "ev-2",
      title:
        language === "th"
          ? "Site Visit: โครงการพัฒนาพื้นที่เศรษฐกิจพิเศษ"
          : language === "zh"
            ? "企业参访：泰国重点经济特区发展项目"
            : "Site Visit: Strategic Economic Corridor Briefing",
      date: "Thu 14:00 · Bangkok",
    },
  ];

  const previewFeed = [
    {
      id: "post-1",
      author: "ChinThai Program Office",
      body:
        language === "th"
          ? "เอกสารประกอบ Session สัปดาห์นี้พร้อมดาวน์โหลดแล้วในเมนูเอกสาร"
          : language === "zh"
            ? "本周课程讲义与资料已在“学习资料”开放查阅。"
            : "This week's executive briefing materials are ready for preview.",
    },
    {
      id: "post-2",
      author: displayName,
      body:
        draft.profileBio.trim() ||
        (language === "th"
          ? "ยินดีที่ได้ร่วมแลกเปลี่ยนกับทุกท่านในรุ่นที่ 1 ครับ"
          : language === "zh"
            ? "很高兴与第一期的各位企业家朋友交流合作。"
            : "Looking forward to connecting with fellow Cohort 01 members."),
    },
  ];

  return (
    <div className="h-[100dvh] overflow-hidden md:h-auto md:min-h-[100dvh] md:overflow-visible w-full flex flex-col md:grid md:grid-cols-[260px_1fr] bg-[#F7F9FC]">
      {/* Desktop / Tablet Persistent App Sidebar */}
      <aside className="hidden md:flex flex-col justify-between bg-white border-r border-slate-200/80 text-cuw-navy p-5 md:sticky md:top-0 md:h-[100dvh] overflow-y-auto">
        <div className="flex flex-col gap-6">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[17px] font-semibold tracking-tight text-cuw-navy truncate">
              {t.brand}
            </span>
            <LuxuryLanguageSwitcher compact />
          </div>

          <nav aria-label={t.brand} className="flex flex-col gap-1">
            {navItems.map((item) => {
              const IconComp = item.icon;
              const isActive = activeTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  aria-current={isActive ? "page" : undefined}
                  onClick={() => setActiveTab(item.key)}
                  className={cn(
                    "w-full h-10 px-3 rounded-[8px] flex items-center gap-3 text-[13.5px] font-medium text-left cursor-pointer transition-colors",
                    isActive
                      ? "bg-[var(--action-primary-bg)] text-white shadow-[0_2px_6px_-2px_rgba(20,35,58,0.22)]"
                      : "text-slate-600 hover:text-cuw-navy hover:bg-[#F1F4F8]",
                  )}
                >
                  <IconComp aria-hidden="true" className="size-4 shrink-0" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {item.key === "chats" && unreadChats > 0 && (
                    <span
                      className={cn(
                        "inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold tabular-nums",
                        isActive
                          ? "bg-white/20 text-white"
                          : "bg-[var(--brand-accent-soft)] text-[var(--brand-accent)]",
                      )}
                    >
                      {unreadChats}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <Separator className="bg-slate-100" />

          <DemoNavigator />
        </div>

        <div className="flex flex-col gap-3 pt-4">
          <Separator className="bg-slate-100" />
          {profile && (
            <div className="flex items-center gap-2.5 px-1">
              <Avatar className="size-9 shrink-0 border border-slate-200/80">
                <AvatarImage src={profile.avatarUrl} alt={displayName} />
                <AvatarFallback className="bg-slate-100 text-cuw-navy text-xs font-semibold">
                  AC
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0 flex flex-col">
                <span className="text-[13px] font-semibold text-cuw-navy truncate">
                  {displayName}
                </span>
                <span className="text-[11px] text-muted-foreground truncate">
                  {tierLabel}
                </span>
              </div>
            </div>
          )}
          <Button
            type="button"
            variant="ghost"
            onClick={handleLogout}
            className="w-full justify-start text-slate-600 hover:text-cuw-navy h-10 px-2.5 rounded-xl"
          >
            <LogOut data-icon="inline-start" />
            <span>{t.homePlaceholder.logoutDemo}</span>
          </Button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col md:min-h-[100dvh] overflow-hidden md:overflow-visible">
        {/* Mobile App Header */}
        <header className="md:hidden shrink-0 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4">
          <div className="h-[54px] flex items-center justify-between gap-2">
            <h1 className="m-0 text-[18px] font-semibold text-cuw-navy truncate">
              {t.brand}
            </h1>
            <div className="flex items-center gap-1.5 shrink-0">
              <DemoNavigator variant="compact" />
              <LuxuryLanguageSwitcher compact />
              {profile && (
                <Avatar className="size-8 shrink-0 border border-slate-200/80">
                  <AvatarImage src={profile.avatarUrl} alt={displayName} />
                  <AvatarFallback className="bg-slate-100 text-cuw-navy text-xs font-semibold">
                    AC
                  </AvatarFallback>
                </Avatar>
              )}
            </div>
          </div>
        </header>

        {/* Scrollable Dashboard Content */}
        <main className="flex-1 min-h-0 overflow-y-auto md:overflow-visible px-4 py-5 md:px-8 md:py-8 lg:px-10 lg:py-9">
          <div className="w-full max-w-6xl mx-auto">
            <RouteTransition>
              {activeTab === "home" && (
                <div className="flex flex-col gap-6">
                  {/* Luminous Architectural Sino-Thai Hero Card */}
                  <section className="relative overflow-hidden rounded-[12px] border border-[var(--border-hairline)] bg-gradient-to-br from-[#FAFBFD] via-[#F3F8FF] to-[#E6F0FD] shadow-[0_2px_12px_-6px_rgba(17,28,46,0.06)] p-5 md:p-7 flex flex-col gap-5">
                    <img
                      src={sinoThaiSkylineHero}
                      alt=""
                      aria-hidden="true"
                      className="absolute inset-y-0 right-0 h-full w-full sm:w-[68%] object-cover object-right opacity-90 pointer-events-none select-none"
                    />
                    <div
                      aria-hidden="true"
                      className="absolute inset-0 bg-gradient-to-r from-[#FAFBFD] via-[#FAFBFD]/90 sm:via-[#FAFBFD]/70 to-transparent pointer-events-none"
                    />

                    <div className="relative z-10 flex flex-col gap-1.5 max-w-xl min-w-0">
                      <h2 className="m-0 text-[24px] sm:text-[28px] leading-[32px] sm:leading-[36px] font-semibold text-cuw-navy tracking-[-0.01em]">
                        {t.homePlaceholder.greeting.replace(
                          "{name}",
                          displayName,
                        )}
                      </h2>
                      <p className="m-0 text-[14px] sm:text-[15px] leading-[21px] text-slate-600">
                        {t.homePlaceholder.welcomeSubtitle}
                      </p>
                      <div className="pt-1.5">
                        <Badge
                          variant="outline"
                          className="bg-white/95 text-cuw-navy border-[var(--border-hairline)] px-2.5 py-1 text-[12px] font-medium gap-1.5"
                        >
                          <Crown className="size-3.5 text-[var(--brand-accent)]" />
                          <span>
                            {t.homePlaceholder.foundingBadge
                              .replace("{cohort}", cohortNum)
                              .replace("{tier}", tierLabel)}
                          </span>
                        </Badge>
                      </div>
                    </div>

                    {/* Floating Concierge Message Bar */}
                    <div className="relative z-10 bg-white/95 backdrop-blur-md rounded-[12px] border border-[var(--border-hairline)] shadow-[0_6px_20px_-10px_rgba(17,28,46,0.1)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <Avatar className="size-10 shrink-0 border border-slate-100">
                          <AvatarImage
                            src={memberAvatar}
                            alt={t.homePlaceholder.conciergeName}
                          />
                          <AvatarFallback className="bg-slate-100 text-cuw-navy text-xs font-semibold">
                            RM
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex flex-col">
                          <span className="text-[14px] font-semibold text-cuw-navy truncate">
                            {t.homePlaceholder.conciergeName}
                          </span>
                          <span className="text-[13px] text-muted-foreground truncate">
                            {t.homePlaceholder.conciergeMessage}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 sm:pl-4 sm:border-l sm:border-[var(--border-hairline)] shrink-0">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setActiveTab("chats")}
                          className="h-9 px-2.5 text-[13px] font-medium text-[var(--brand-accent)] hover:text-cuw-navy ml-auto"
                        >
                          <span>{t.homePlaceholder.conciergeAction}</span>
                          <ChevronRight className="size-4" />
                        </Button>
                      </div>
                    </div>
                  </section>

                  {/* Services Section — clean editorial heading without vertical accent bar */}
                  <section className="flex flex-col gap-3.5">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="m-0 text-[17px] leading-[24px] font-semibold tracking-[-0.01em] text-cuw-navy">
                        {t.homePlaceholder.servicesTitle}
                      </h3>
                      <Badge
                        variant="outline"
                        className="bg-white border-[var(--border-hairline)] text-muted-foreground text-[11px] font-medium"
                      >
                        {t.homePlaceholder.bannerTitle}
                      </Badge>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
                      {services.map((svc) => {
                        const IconComp = svc.icon;
                        return (
                          <button
                            key={svc.key}
                            type="button"
                            onClick={() => {
                              if (svc.key === "card") {
                                setActiveTab("me");
                                return;
                              }
                              setSelectedService(svc.label);
                            }}
                            className="min-h-[96px] p-4 rounded-[12px] bg-white border border-[var(--border-hairline)] shadow-[0_1px_2px_rgba(17,28,46,0.02)] flex flex-col items-center justify-center gap-2.5 text-center cursor-pointer transition-all duration-150 hover:border-[var(--border-strong)] hover:bg-[#FAFBFD]"
                          >
                            <span className="size-9 rounded-[8px] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-cuw-navy">
                              <IconComp aria-hidden="true" className="size-4" />
                            </span>
                            <span className="text-[13px] leading-[18px] font-medium text-cuw-navy">
                              {svc.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Quick Demo Actions */}
                  <div className="flex flex-col sm:flex-row gap-2.5 pt-1 pb-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={() => navigate("/onboarding/basic")}
                      className="h-11 sm:flex-1"
                    >
                      <RotateCcw data-icon="inline-start" />
                      <span>{t.homePlaceholder.reviewProfileDemo}</span>
                    </Button>
                    <Button
                      type="button"
                      variant="outline"
                      size="lg"
                      onClick={handleLogout}
                      className="h-11 sm:flex-1 md:hidden"
                    >
                      <LogOut data-icon="inline-start" />
                      <span>{t.homePlaceholder.logoutDemo}</span>
                    </Button>
                  </div>
                </div>
              )}

              {activeTab === "chats" && (
                <MemberChatWorkspace onUnreadCountChange={setUnreadChats} />
              )}

              {activeTab === "events" && (
                <Card className="rounded-2xl border-slate-200/80 bg-white shadow-2xs">
                  <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-[18px] text-cuw-navy">
                        {t.homePlaceholder.nav.events}
                      </CardTitle>
                      <CardDescription>
                        {t.homePlaceholder.previewBadge}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="bg-slate-50">
                      {t.homePlaceholder.previewBadge}
                    </Badge>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    {previewEvents.map((ev) => {
                      const joined = Boolean(rsvpedEvents[ev.id]);
                      return (
                        <div
                          key={ev.id}
                          className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex flex-col gap-1">
                            <p className="m-0 text-[15px] font-semibold text-cuw-navy">
                              {ev.title}
                            </p>
                            <p className="m-0 text-[13px] text-muted-foreground">
                              {ev.date}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant={joined ? "secondary" : "outline"}
                            size="sm"
                            onClick={() =>
                              setRsvpedEvents((prev) => ({
                                ...prev,
                                [ev.id]: !prev[ev.id],
                              }))
                            }
                            className="h-9 rounded-lg shrink-0"
                          >
                            {joined ? (
                              <>
                                <Check data-icon="inline-start" />
                                <span>{t.homePlaceholder.rsvpedLabel}</span>
                              </>
                            ) : (
                              <span>{t.homePlaceholder.rsvpAction}</span>
                            )}
                          </Button>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              {activeTab === "feed" && (
                <Card className="rounded-2xl border-slate-200/80 bg-white shadow-2xs">
                  <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
                    <div>
                      <CardTitle className="text-[18px] text-cuw-navy">
                        {t.homePlaceholder.nav.feed}
                      </CardTitle>
                      <CardDescription>
                        {t.homePlaceholder.previewBadge}
                      </CardDescription>
                    </div>
                    <Badge variant="outline" className="bg-slate-50">
                      {t.homePlaceholder.previewBadge}
                    </Badge>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-3">
                    {previewFeed.map((post) => {
                      const liked = Boolean(likedPosts[post.id]);
                      return (
                        <div
                          key={post.id}
                          className="p-4 rounded-xl border border-slate-200/80 bg-slate-50/50 flex flex-col gap-2.5"
                        >
                          <p className="m-0 text-[14px] font-semibold text-cuw-navy">
                            {post.author}
                          </p>
                          <p className="m-0 text-[14px] leading-[21px] text-foreground">
                            {post.body}
                          </p>
                          <div>
                            <Button
                              type="button"
                              variant={liked ? "secondary" : "ghost"}
                              size="sm"
                              onClick={() =>
                                setLikedPosts((prev) => ({
                                  ...prev,
                                  [post.id]: !prev[post.id],
                                }))
                              }
                              className="h-8 px-2.5 rounded-lg text-[12px]"
                            >
                              <Heart
                                data-icon="inline-start"
                                className={cn(
                                  "size-3.5",
                                  liked && "fill-primary text-primary",
                                )}
                              />
                              <span>
                                {t.homePlaceholder.likeAction}{" "}
                                {liked ? "(1)" : ""}
                              </span>
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </CardContent>
                </Card>
              )}

              {activeTab === "me" && (
                <Card className="rounded-2xl border-slate-200/80 bg-white shadow-2xs">
                  <CardHeader className="pb-3">
                    <CardTitle className="text-[18px] text-cuw-navy">
                      {t.homePlaceholder.services.card}
                    </CardTitle>
                    <CardDescription>{t.previewCard.subtitle}</CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-col gap-4">
                    <div className="flex items-center gap-4 p-4 rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-[#EEF5FF]">
                      <Avatar className="size-14 shrink-0 border border-white shadow-xs">
                        <AvatarImage
                          src={profile?.avatarUrl}
                          alt={displayName}
                        />
                        <AvatarFallback className="bg-cuw-navy text-white text-sm font-semibold">
                          AC
                        </AvatarFallback>
                      </Avatar>
                      <div className="min-w-0 flex flex-col gap-1">
                        <p className="m-0 text-[18px] font-semibold text-cuw-navy truncate">
                          {displayName}
                        </p>
                        <p className="m-0 text-[13px] text-muted-foreground">
                          {t.homePlaceholder.foundingBadge
                            .replace("{cohort}", cohortNum)
                            .replace("{tier}", tierLabel)}
                        </p>
                        {draft.location.trim() && (
                          <span className="inline-flex items-center gap-1 text-[12px] text-slate-600">
                            <MapPin className="size-3.5" />
                            {draft.location}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={() => navigate("/onboarding/basic")}
                        className="h-11 rounded-xl sm:flex-1 bg-white"
                      >
                        <RotateCcw data-icon="inline-start" />
                        <span>{t.homePlaceholder.reviewProfileDemo}</span>
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        size="lg"
                        onClick={handleLogout}
                        className="h-11 rounded-xl sm:flex-1 bg-white"
                      >
                        <LogOut data-icon="inline-start" />
                        <span>{t.homePlaceholder.logoutDemo}</span>
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </RouteTransition>
          </div>
        </main>

        {/* Mobile Fixed Bottom Navigation Bar */}
        <nav
          aria-label={t.brand}
          className="md:hidden shrink-0 border-t border-slate-200/80 bg-white/95 backdrop-blur-md px-2 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] grid grid-cols-5"
        >
          {navItems.map((item) => {
            const IconComp = item.icon;
            const isActive = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                aria-current={isActive ? "page" : undefined}
                onClick={() => setActiveTab(item.key)}
                className={cn(
                  "relative min-h-[48px] flex flex-col items-center justify-center gap-1 rounded-[8px] cursor-pointer transition-colors",
                  isActive
                    ? "text-[var(--action-primary-bg)] font-semibold"
                    : "text-slate-500 hover:text-cuw-navy",
                )}
              >
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-4 h-0.5 rounded-full bg-[var(--action-primary-bg)]"
                  />
                )}
                <div className="relative">
                  <IconComp aria-hidden="true" className="size-5" />
                  {item.key === "chats" && unreadChats > 0 && (
                    <span className="absolute -top-1 -right-2 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--action-primary-bg)] px-1 text-[10px] font-semibold tabular-nums text-white">
                      {unreadChats}
                    </span>
                  )}
                </div>
                <span className="text-[11px] leading-[14px] truncate max-w-full px-1">
                  {item.label}
                </span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Service Preview Sheet */}
      <Sheet
        open={Boolean(selectedService)}
        onOpenChange={(open) => {
          if (!open) setSelectedService(null);
        }}
      >
        <SheetContent
          side="bottom"
          className="rounded-t-2xl sm:max-w-lg mx-auto"
        >
          <SheetHeader className="text-left">
            <SheetTitle className="text-cuw-navy">{selectedService}</SheetTitle>
            <SheetDescription>
              {selectedService
                ? t.homePlaceholder.comingSoonToast.replace(
                    "{name}",
                    selectedService,
                  )
                : ""}
            </SheetDescription>
          </SheetHeader>
          <div className="pt-4">
            <Button
              type="button"
              className="w-full h-11 rounded-xl"
              onClick={() => setSelectedService(null)}
            >
              {t.common.close}
            </Button>
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
