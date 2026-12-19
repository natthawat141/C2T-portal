import type { MemberTabPress } from "@/components/layout/useMemberTabs";
import { MemberAction } from "./MemberAction";
import { useSession } from "@/state/session";
import { useMemberGroup } from "./useMemberGroup";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import {
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  BellOff,
  ChevronRight,
  ChevronDown,
  CircleHelp,
  ClipboardCheck,
  FolderOpen,
  UsersRound,
  ContactRound,
  GraduationCap,
  IdCard,
  FileText,
  MapPin,
  MessageCircle,
  Trophy,
  LayoutGrid,
} from "lucide-react";
import { Link, useOutletContext } from "react-router";
import type { MemberGroup } from "@/api/community";
import type { ChatThread, ProgrammeSession } from "@/api/portal";
import type { Language } from "@/api/types";
import roundtableArt from "@/assets/art/c2t-roundtable.webp";
import { ChatAvatar, PersonAvatar } from "@/components/chat/ChatAvatar";
import { chatPath } from "@/components/chat/chatDraft";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { memberCopy, memberLocale } from "@/i18n/member";
import { chatTranslation, memberChatCopy } from "@/i18n/memberChat";
import { inboxTime } from "@/shared/inboxModel";
import { programmeCopy } from "@/i18n/programme";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { getStandings } from "@/shared/standings";
import { alertLabels, useAlerts } from "./notifications";
import {
  appointmentPath,
  getAgenda,
  isRequiredPending,
  useMemberAgenda,
  type Appointment,
} from "./agenda";

import { ScheduleLink } from "./ScheduleLink";
import { useScheduleScroll } from "./ScheduleScroll";
import { scheduleCopy } from "./ScheduleCopy";
import "./HomePage.css";

const homeCopy = {
  en: {
    greet: "Hello, ",
    start: "Give feedback",
    chat: "Chat with your RM",
    read: "Read new messages",
    upcoming: "Coming up",
    past: "Past classes and events",
    chatHint: "Questions about your next visit?",
    more: "More services",
    prepare: "Prepare for class",
    respond: "Review invitation",
    confirm: "Review & confirm",
    invitations: "Pending invitations",
    empty: "No upcoming appointments",
    unavailable: "Schedule unavailable",
    incomplete: "Some appointments could not be loaded.",
    remaining: (count: number) => count + " remaining",
    rank: (n: number, points: number, tied: boolean) =>
      (tied ? "Tied for #" : "Rank #") + n + " · " + points + " pts",
  },
  th: {
    greet: "สวัสดี คุณ ",
    start: "เริ่มตอบ",
    chat: "แชตกับทีมดูแล (RM)",
    read: "เปิดอ่านข้อความใหม่",
    upcoming: "นัดและคำเชิญ",
    past: "ดูชั้นเรียนและกิจกรรมที่ผ่านมา",
    chatHint: "สอบถามเรื่องนัดหมายและการเตรียมตัว",
    more: "บริการเพิ่มเติม",
    prepare: "เตรียมเข้าเรียน",
    respond: "ดูคำเชิญ",
    confirm: "ดูและยืนยัน",
    invitations: "คำเชิญที่รอตอบ",
    empty: "ยังไม่มีนัดหมายถัดไป",
    unavailable: "โหลดกำหนดการไม่ได้",
    incomplete: "กำหนดการบางส่วนยังโหลดไม่สำเร็จ",
    remaining: (count: number) => "ค้าง " + count + " รายการ",
    rank: (n: number, points: number, tied: boolean) =>
      "อันดับ " + n + (tied ? " ร่วม" : "") + " · " + points + " คะแนน",
  },
  zh: {
    greet: "您好，",
    start: "填写反馈",
    chat: "联系客户经理 (RM)",
    read: "查看新消息",
    upcoming: "日程与邀请",
    past: "往期课程与活动",
    chatHint: "咨询下次活动或课前准备",
    more: "更多服务",
    prepare: "课前准备",
    respond: "查看邀请",
    confirm: "查看并确认",
    invitations: "待回复邀请",
    empty: "暂无即将开始的日程",
    unavailable: "无法加载日程",
    incomplete: "部分日程未能加载。",
    remaining: (count: number) => "待完成 " + count + " 项",
    rank: (n: number, points: number, tied: boolean) =>
      (tied ? "并列" : "") + "第 " + n + " 名 · " + points + " 分",
  },
};

function appointmentTime(item: Appointment, language: Language) {
  const start = new Date(item.startsAt);
  const end = new Date(item.endsAt);
  const spansDays =
    formatCommunityDate(item.startsAt, language) !==
    formatCommunityDate(item.endsAt, language);
  return new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    dateStyle: spansDays ? "medium" : undefined,
    timeStyle: "short",
    hourCycle: "h23",
  }).formatRange(start, end);
}

function appointmentPrompt(
  item: Appointment,
  active: boolean,
  language: Language,
) {
  const home = homeCopy[language];
  const community = communityCopy[language];
  const programme = programmeCopy[language];
  if (active) {
    return {
      action:
        "rsvp" in item
          ? community.viewEvent
          : memberCopy[language].sessionDetails,
      status: scheduleCopy[language].active,
    };
  }
  if (!("rsvp" in item)) return { action: home.prepare, status: null };
  if (isRequiredPending(item))
    return { action: home.confirm, status: scheduleCopy[language].required };
  if (item.rsvp === null)
    return { action: home.respond, status: programme.pending };
  return {
    action: community.viewEvent,
    status:
      item.rsvp === "going"
        ? community.going
        : programme.required + " · " + community.notGoing,
  };
}

function FeaturedAppointment({
  item,
  active,
}: {
  item: Appointment;
  active: boolean;
}) {
  const { language } = useI18n();
  const { action, status } = appointmentPrompt(item, active, language);
  return (
    <>
      <h1 className="home-title">{item.title}</h1>
      <div className="home-place">
        <CalendarDays size={19} aria-hidden />
        <time dateTime={item.startsAt} className="font-semibold tabular-nums">
          {formatCommunityDate(item.startsAt, language, {
            weekday: "short",
            day: "numeric",
            month: "short",
          })}
          {" · "}
          <span className="inline-block">
            {appointmentTime(item, language)}
          </span>
        </time>
        <MapPin size={19} aria-hidden />
        <span className="text-cuw-secondary">{item.venue}</span>
      </div>
      {status && (
        <p
          className={
            active || ("rsvp" in item && item.rsvp === "going")
              ? "mt-2 font-semibold text-cuw-green"
              : "mt-2 font-semibold text-[#85501d]"
          }
        >
          {status}
        </p>
      )}
      <div className="home-appointment-actions">
        <MemberAction appointment to={appointmentPath(item)}>
          {"rsvp" in item ? (
            <CalendarDays size={19} aria-hidden />
          ) : (
            <BookOpen size={19} aria-hidden />
          )}{" "}
          {action}
        </MemberAction>
      </div>
    </>
  );
}

function Reflections({ items }: { items: ProgrammeSession[] }) {
  const { language } = useI18n();
  const home = homeCopy[language];
  const feedback = items[0];
  const due = feedback.reflectionClosesAt;
  return (
    <section aria-labelledby="home-feedback" className="home-feedback">
      <BookOpenCheck className="home-symbol" aria-hidden />
      <div className="min-w-0 flex-1">
        <h2 id="home-feedback" className="font-semibold text-cuw-navy">
          {memberCopy[language].reflection}
          {items.length > 1 && (
            <span className="ms-2 text-sm text-[#75542b]">
              {home.remaining(items.length)}
            </span>
          )}
        </h2>
        {due ? (
          <time dateTime={due} className="text-[15px] text-[#805123]">
            {alertLabels[language].due}{" "}
            {formatCommunityDate(due, language, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            })}
          </time>
        ) : (
          <p className="text-[15px] text-cuw-secondary">{feedback.title}</p>
        )}
      </div>
      <ScheduleLink
        className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-cuw-blue after:absolute after:inset-0 hover:underline"
        to={"/programme/reflection?session=" + encodeURIComponent(feedback.id)}
      >
        {feedback.reflectionStatus === "draft"
          ? scheduleCopy[language].draft
          : home.start}
        <ChevronRight aria-hidden size={18} />
      </ScheduleLink>
    </section>
  );
}

function MemberCare() {
  const { language } = useI18n();
  const { concierge } = useOutletContext<{ concierge?: ChatThread }>();
  const { prefs } = useAlerts();
  const home = homeCopy[language];
  const chat = memberChatCopy[language];
  // The staff inbox contains several members' rooms, not a personal RM.
  const room = concierge?.participant ? undefined : concierge;
  const latest = room?.lastMessage;
  const unread = room?.unread ?? 0;
  let preview = unread ? home.read : home.chatHint;
  if (!prefs.hide && latest?.text) {
    preview =
      latest.text === "Sent a sticker"
        ? chat.quoteSticker
        : (chatTranslation(latest.text, language) ?? latest.text);
  }
  return (
    <ScheduleLink
      className="home-care"
      to={room ? chatPath(room.id) : "/chats"}
    >
      {room ? (
        <ChatAvatar thread={room} className="size-11" />
      ) : (
        <MessageCircle aria-hidden className="home-symbol" />
      )}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <h2 className="font-semibold text-cuw-navy">{home.chat}</h2>
          {room?.muted && (
            <BellOff size={16} aria-label={chat.muted} role="img" />
          )}
          {latest && (
            <time
              dateTime={latest.createdAt}
              className="ms-auto text-sm text-cuw-secondary tabular-nums"
            >
              {inboxTime(latest.createdAt, language, chat.yesterday)}
            </time>
          )}
        </div>
        <div className="flex items-center gap-2">
          <p className="line-clamp-2 min-w-0 flex-1 text-[15px] leading-6 text-cuw-secondary">
            {preview}
          </p>
          {unread > 0 && (
            <span className="min-w-6 shrink-0 rounded-full bg-cuw-blue px-1.5 text-center text-sm leading-6 font-semibold text-white">
              <span className="sr-only">
                {communityCopy[language].unreadMessages.replace(
                  "{count}",
                  String(unread),
                )}
              </span>
              <span aria-hidden>{unread > 99 ? "99+" : unread}</span>
            </span>
          )}
        </div>
      </div>
      <ChevronRight size={18} aria-hidden />
    </ScheduleLink>
  );
}

function Team({ group }: { group: MemberGroup }) {
  const { language } = useI18n();
  const { onTabPress } = useOutletContext<{ onTabPress: MemberTabPress }>();
  const standings = getStandings(group);
  return (
    <Link
      to="/group"
      className="home-row home-group"
      onClick={(event) => onTabPress(event, "/group")}
    >
      <Trophy aria-hidden className="home-symbol" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {communityCopy[language].group}
          {" · " + group.title}
        </p>
        {standings && standings.rank !== null && standings.score !== null && (
          <p className="text-[15px] text-cuw-secondary tabular-nums">
            {homeCopy[language].rank(
              standings.rank,
              standings.score,
              standings.tied,
            )}
          </p>
        )}
      </div>
      <ChevronRight size={18} aria-hidden />
    </Link>
  );
}

function MoreServices({ showLearning }: { showLearning: boolean }) {
  const { language } = useI18n();
  const community = communityCopy[language];
  const labels = homeCopy[language];
  const services = [
    {
      href: "/programme/documents",
      label: community.documents,
      icon: FileText,
    },
    {
      href: "/programme/attendance",
      label: community.attendance,
      icon: ClipboardCheck,
    },
    { href: "/members", label: community.members, icon: ContactRound },
  ];
  if (showLearning) {
    services.unshift({
      href: "/programme?learning=1",
      label: programmeCopy[language].learning,
      icon: GraduationCap,
    });
  }
  const list = (
    <ul className="home-service-list grid gap-x-4 sm:grid-cols-2">
      {services.map(({ href, label, icon: Icon }) => (
        <li key={href}>
          <Link
            to={href}
            className="flex min-h-12 items-center gap-3 border-t border-cuw-line py-2 ps-2 font-medium text-cuw-blue hover:bg-cuw-surface"
          >
            <Icon aria-hidden size={20} className="shrink-0" />
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
  return (
    <details className="group">
      <summary className="home-row">
        <LayoutGrid className="home-symbol" aria-hidden />
        <span className="flex-1 font-semibold">{labels.more}</span>
        <ChevronDown size={18} className="group-open:rotate-180" aria-hidden />
      </summary>
      {list}
    </details>
  );
}

function AppointmentRow({ item, now }: { item: Appointment; now: number }) {
  const { language } = useI18n();
  const active = Date.parse(item.startsAt) <= now;
  const { status } = appointmentPrompt(item, active, language);
  return (
    <ScheduleLink className="home-row home-date-row" to={appointmentPath(item)}>
      <time dateTime={item.startsAt} className="home-date">
        <strong>
          {formatCommunityDate(item.startsAt, language, { day: "numeric" })}
        </strong>
        {formatCommunityDate(item.startsAt, language, { month: "short" })}
      </time>
      <div className="min-w-0 flex-1">
        <p className="font-semibold text-cuw-navy">{item.title}</p>
        <p className="text-[15px] leading-6 text-cuw-secondary">
          <span className="tabular-nums">
            {appointmentTime(item, language)}
          </span>
          {status && (
            <>
              {" · "}
              <span
                className={
                  active || ("rsvp" in item && item.rsvp === "going")
                    ? "text-cuw-green"
                    : "text-[#85501d]"
                }
              >
                {status}
              </span>
            </>
          )}
        </p>
      </div>
      <ChevronRight size={18} aria-hidden />
    </ScheduleLink>
  );
}

function WelcomeMember() {
  const { language } = useI18n();
  const {
    session: { profile },
  } = useSession();
  if (!profile) return null;
  const name = profile.displayName || profile.registeredName;
  return (
    <div className="home-inset home-greeting">
      <div className="min-w-0">
        <p className="text-[1.25rem] font-semibold leading-snug text-cuw-navy">
          {homeCopy[language].greet}
          {name}
        </p>
        <p className="mt-0.5 text-[15px] text-cuw-secondary">
          {memberCopy[language].cohort} {profile.cohortLabel}
          {profile.tierLabel && " · " + profile.tierLabel}
        </p>
      </div>
      <Link
        to="/account"
        aria-label={communityCopy[language].me}
        className="shrink-0 rounded-full"
      >
        <PersonAvatar src={profile.avatarUrl} name={name} className="size-12" />
      </Link>
    </div>
  );
}

function MobileShortcuts({ group }: { group: MemberGroup | null }) {
  const { language } = useI18n();
  const { onTabPress } = useOutletContext<{ onTabPress: MemberTabPress }>();
  const copy = communityCopy[language];
  const items = [
    { href: "/account/card", label: copy.memberCard, Icon: IdCard },
    { href: "/programme/documents", label: copy.documents, Icon: FolderOpen },
    { href: "/members", label: copy.members, Icon: UsersRound },
  ];
  if (group) items.push({ href: "/group", label: copy.group, Icon: Trophy });
  return (
    <div className="home-quick">
      {items.map(({ href, label, Icon }) =>
        href !== "/members" && href !== "/group" ? (
          <ScheduleLink key={href} to={href}>
            <Icon aria-hidden />
            {label}
          </ScheduleLink>
        ) : (
          <Link
            key={href}
            to={href}
            onClick={(event) => onTabPress(event, href)}
          >
            <Icon aria-hidden />
            {label}
          </Link>
        ),
      )}
    </div>
  );
}

export function HomePage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const home = homeCopy[language];
  const community = communityCopy[language];
  const { group, seenGroup } = useMemberGroup();
  const desktop = useIsDesktop();
  const { sessions, invitations, now, loading, failed, retry } =
    useMemberAgenda();
  useScheduleScroll(!loading);
  const { next, later, pending, reflections } = getAgenda(
    sessions,
    invitations,
    now,
  );
  const firstLook =
    group &&
    group.rankingStatus === "pending" &&
    group.id !== seenGroup &&
    reflections.length === 0;
  const featured = next ?? pending[0];
  const hasHistory = [...sessions, ...invitations].some(
    (item) => Date.parse(item.endsAt) <= now,
  );
  // The featured appointment may itself be the first invitation.
  const remaining = next ? later : later.slice(1);
  const upcoming = remaining.slice(0, 3);
  const required = remaining.find(
    (item) => isRequiredPending(item) && Date.parse(item.startsAt) > now,
  );
  if (required && !upcoming.includes(required)) upcoming.push(required);
  return (
    <div className="home-page bg-white [overflow-wrap:anywhere]">
      {!desktop && <WelcomeMember />}
      <header className="home-hero relative isolate">
        {featured && (
          <img
            src={roundtableArt}
            alt=""
            fetchPriority="high"
            className="home-art pointer-events-none"
          />
        )}
        <div className="home-inset relative">
          <div className="home-lead">
            {loading ? (
              <LoadingPreview kind="home" label={copy.loading} />
            ) : featured ? (
              <FeaturedAppointment
                item={featured}
                active={Date.parse(featured.startsAt) <= now}
              />
            ) : (
              <>
                <CalendarDays className="home-symbol mb-3" aria-hidden />
                <h1 className="home-title">
                  {failed ? home.unavailable : home.empty}
                </h1>
                {!failed && (
                  <p className="mt-2 text-base text-cuw-secondary">
                    {
                      {
                        th: "เมื่อทีมงานยืนยันนัดแล้ว วัน เวลา และสถานที่จะปรากฏที่นี่",
                        en: "When a date is confirmed, you’ll find the time and place here.",
                        zh: "日程确认后，日期、时间和地点会显示在这里。",
                      }[language]
                    }
                  </p>
                )}
              </>
            )}
            {failed && !loading && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {featured && (
                  <p role="alert" className="text-[15px] text-cuw-red-text">
                    {home.incomplete}
                  </p>
                )}
                <Button
                  type="button"
                  className="min-h-11 text-base"
                  variant="outline"
                  onClick={retry}
                >
                  {copy.retry}
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>
      <section
        aria-label={community.services}
        className="home-inset home-panels text-cuw-blue"
      >
        <div className="home-priorities">
          <MemberCare />
          {!loading && reflections.length > 0 && (
            <Reflections items={reflections} />
          )}
          {!desktop && firstLook && (
            <ScheduleLink
              to="/group"
              className="home-row rounded-2xl bg-cuw-blue-soft px-4 mt-3"
            >
              <UsersRound size={23} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="text-cuw-navy font-semibold">
                  {
                    { en: "Your team", th: "กลุ่มของคุณ", zh: "你的小组" }[
                      language
                    ]
                  }{" "}
                  · {group.title}
                </p>
                <p className="text-[15px]">
                  {
                    {
                      en: "Meet your teammates",
                      th: "ดูเพื่อนร่วมกลุ่ม",
                      zh: "查看组员",
                    }[language]
                  }
                </p>
              </div>
              <ChevronRight size={18} aria-hidden />
            </ScheduleLink>
          )}
          {!desktop && <MobileShortcuts group={firstLook ? null : group} />}
        </div>
        {(loading || featured || hasHistory) && (
          <div className="home-schedule">
            {loading ? (
              <LoadingPreview kind="schedule" label={copy.loading} />
            ) : (
              <>
                <div className="home-section-title">
                  <h2>{upcoming.length ? home.upcoming : copy.programme}</h2>
                  <Link
                    to="/programme"
                    className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-cuw-blue hover:underline"
                  >
                    {copy.viewSchedule}
                    <ChevronRight size={17} aria-hidden />
                  </Link>
                </div>
                <div className="divide-y divide-cuw-line">
                  {upcoming.map((item) => (
                    <AppointmentRow
                      key={appointmentPath(item)}
                      item={item}
                      now={now}
                    />
                  ))}
                  {!upcoming.length && hasHistory && (
                    <>
                      <ScheduleLink
                        to="/programme?period=past"
                        className="home-row"
                      >
                        <CalendarDays className="home-symbol" aria-hidden />
                        <span className="flex-1 font-semibold">
                          {home.past}
                        </span>
                        <ChevronRight size={18} aria-hidden />
                      </ScheduleLink>
                      <ScheduleLink
                        to="/programme?learning=1"
                        className="home-row"
                      >
                        <GraduationCap className="home-symbol" aria-hidden />
                        <span className="flex-1 font-semibold">
                          {programmeCopy[language].learnMore}
                        </span>
                        <ChevronRight size={18} aria-hidden />
                      </ScheduleLink>
                    </>
                  )}
                </div>
                {pending.length > 0 && (
                  <ScheduleLink
                    to="/events?pending=1"
                    className="home-invitations"
                  >
                    {home.invitations + " (" + pending.length + ")"}
                    <ChevronRight size={16} aria-hidden />
                  </ScheduleLink>
                )}
              </>
            )}
          </div>
        )}
        <div className="home-services">
          {desktop && group && <Team group={group} />}
          <div className="home-shortcuts">
            {desktop ? (
              <ScheduleLink to="/account/card">
                <IdCard aria-hidden size={20} />
                {community.memberCard}
              </ScheduleLink>
            ) : (
              <ScheduleLink to="/programme/attendance">
                <ClipboardCheck aria-hidden size={20} />
                {community.attendance}
              </ScheduleLink>
            )}
            <Link to="/support">
              <CircleHelp aria-hidden size={20} />
              {memberCopy[language].openHelpCenter}
            </Link>
          </div>
          {desktop && (
            <MoreServices showLearning={upcoming.length > 0 || !hasHistory} />
          )}
        </div>
      </section>
    </div>
  );
}
