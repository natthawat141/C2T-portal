import { officeMode, loadOfficeMember } from "@/api/officeSession";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { translateGuide } from "@/i18n/guide";
import { useAppearance } from "@/appearance/useAppearance";
import { useContext } from "react";
import { memberChatCopy } from "@/i18n/memberChat";
import { useSession } from "@/state/session";
import { capabilities } from "@/api/capabilities";
import {
  programmeText,
  invitationNotice,
  SessionDate,
  appointmentPath,
  getAgenda,
  isRequiredPending,
  useMemberAgenda,
  type Appointment,
  scheduleCopy,
} from "@/features/schedule/public";
import type { MemberTabPress } from "@/components/layout/useMemberTabs";
import { MemberAction } from "@/components/common/MemberAction";

import { useMemberGroup } from "@/state/useMemberGroup";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import {
  ArrowRight,
  Clock3,
  BookOpen,
  BookOpenCheck,
  CalendarDays,
  Ticket,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  FolderOpen,
  UsersRound,
  ContactRound,
  GraduationCap,
  IdCard,
  MapPin,
  MessageCircle,
  Trophy,
} from "lucide-react";
import { Link, useOutletContext } from "react-router";
import type { MemberGroup } from "@/api/community";
import type { ChatThread, ProgrammeSession } from "@/api/portal";
import type { Language } from "@/api/types";
import { useMemberArt } from "@/appearance/useMemberArt";
import {
  ConversationPreview,
  ChatDraftContext,
  chatPath,
  previewText,
} from "@/features/chat/public";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { memberCopy, memberLocale } from "@/i18n/member";

import { programmeCopy } from "@/i18n/programme";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { getStandings } from "@/shared/standings";
import { alertLabels } from "@/i18n/notifications";
import { useAlerts } from "@/features/notifications/public";

import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { useScheduleScroll } from "@/components/layout/ScheduleScroll";
import "./HomePage.css";

const homeCopy = {
  en: {
    start: "Start",
    read: "New messages",
    upcoming: "Coming up",
    past: "Past classes and events",
    chatHint: "Questions about your next visit?",
    prepare: "Prepare for class",
    respond: "Review invitation",
    confirm: "Review & confirm",
    invitations: "Pending invitations",
    empty: "No upcoming appointments",
    unavailable: "Schedule unavailable",
    incomplete: "Only some appointments loaded. Retry to check what’s next.",
    remaining: (count: number) => count + " remaining",
    rank: (n: number, points: number, tied: boolean) =>
      (tied ? "Tied for #" : "Rank #") + n + " · " + points + " pts",
  },
  th: {
    start: "เริ่มตอบ",
    read: "คุณมีข้อความใหม่",
    upcoming: "นัดและคำเชิญ",
    past: "ดูชั้นเรียนและกิจกรรมที่ผ่านมา",
    chatHint: "สอบถามเรื่องนัดหมายและการเตรียมตัว",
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
    start: "填写反馈",
    read: "您有新消息",
    upcoming: "日程与邀请",
    past: "往期课程与活动",
    chatHint: "咨询下次活动或课前准备",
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
  now: number,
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
  if (!("rsvp" in item))
    return {
      action: capabilities.connected
        ? memberCopy[language].sessionDetails
        : home.prepare,
      status: null,
    };
  const notice = invitationNotice(item, language, now);
  if (notice) return { action: community.viewEvent, status: notice };
  if (isRequiredPending(item))
    return { action: home.confirm, status: scheduleCopy[language].required };
  if (item.rsvp === null)
    return { action: home.respond, status: programme.pending };
  return {
    action: community.viewEvent,
    status:
      item.rsvp === "going"
        ? community.going
        : programme.required + " · " + scheduleCopy[language].confirmWithRm,
  };
}

function FeaturedAppointment({
  item,
  active,
  now,
}: {
  item: Appointment;
  active: boolean;
  now: number;
}) {
  const { language } = useI18n();
  const modern = useAppearance() === "modern";
  const { action, status } = appointmentPrompt(item, active, language, now);
  return (
    <>
      <h1 className="home-title">{item.title}</h1>
      {modern && <SessionDate session={item} />}
      <div className="home-place">
        {modern ? (
          <Clock3 size={19} aria-hidden />
        ) : (
          <CalendarDays size={19} aria-hidden />
        )}
        <time dateTime={item.startsAt} className="font-semibold tabular-nums">
          {formatCommunityDate(item.startsAt, language, {
            weekday: modern ? "long" : "short",
            ...(!modern && { day: "numeric", month: "short" }),
          })}{" "}
          <span className={modern ? undefined : "inline-block"}>
            <span className="inline-block">
              {appointmentTime(item, language)}
            </span>{" "}
            <span className="inline-block text-sm font-normal text-cuw-secondary">
              {scheduleCopy[language].thaiTime}
            </span>
          </span>
        </time>
        <MapPin size={19} aria-hidden />
        <span className="text-cuw-secondary">
          {programmeText(item.venue, language)}
        </span>
      </div>
      {status && (
        <p
          className={
            active || ("rsvp" in item && item.rsvp === "going")
              ? "home-attendance mt-2 font-semibold text-cuw-green"
              : "home-attendance mt-2 font-semibold text-[#85501d]"
          }
        >
          {status}
        </p>
      )}
      <div className="home-appointment-actions">
        <MemberAction appointment to={appointmentPath(item)}>
          {modern ? null : "rsvp" in item ? (
            <CalendarDays size={19} aria-hidden />
          ) : (
            <BookOpen size={19} aria-hidden />
          )}
          {action}
          {modern && <ArrowRight size={19} aria-hidden />}
        </MemberAction>
      </div>
    </>
  );
}

function Reflections({
  items,
  showTimeZone,
}: {
  items: ProgrammeSession[];
  showTimeZone: boolean;
}) {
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
        <p
          id="home-feedback-session"
          className="text-[15px] text-cuw-secondary"
        >
          {feedback.title}
        </p>
        {due && (
          <time dateTime={due} className="text-[15px] text-[#805123]">
            {alertLabels[language].due}{" "}
            {formatCommunityDate(due, language, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
              hourCycle: "h23",
            })}{" "}
            <span className={showTimeZone ? "inline-block" : "sr-only"}>
              {scheduleCopy[language].thaiTime}
            </span>
          </time>
        )}
      </div>
      <ScheduleLink
        aria-describedby="home-feedback home-feedback-session"
        className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-cuw-blue after:absolute after:inset-0"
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
  // The staff inbox contains several members' rooms, not a personal RM.
  const room = concierge?.participant ? undefined : concierge;
  const composer = useContext(ChatDraftContext);
  const unsent =
    room &&
    composer?.outbox[room.id]?.filter((entry) => entry.state !== "sent").at(-1);
  const latest = room?.lastMessage;
  const unread = room?.unread ?? 0;
  let preview = unread ? home.read : home.chatHint;
  if (unsent) {
    const chat = memberChatCopy[language];
    preview = unsent.state === "failed" ? chat.failedLabel : chat.sending;
  } else if (!prefs.hide && latest?.text) {
    preview = previewText(latest, language);
  }
  return (
    <ScheduleLink
      className="home-care"
      to={room ? chatPath(room.id) : "/chats"}
    >
      {room ? (
        <>
          <ConversationPreview thread={room}>{preview}</ConversationPreview>
          {!latest && !unsent && (
            <span className="inline-flex shrink-0 items-center gap-1 text-[15px] font-semibold">
              <span className="hidden md:inline">
                {communityCopy[language].openChat}
              </span>
              <ChevronRight size={18} aria-hidden />
            </span>
          )}
        </>
      ) : (
        <>
          <MessageCircle aria-hidden className="home-symbol" />
          <span>{communityCopy[language].chats}</span>
        </>
      )}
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

function AppointmentRow({ item, now }: { item: Appointment; now: number }) {
  const { language } = useI18n();
  const active = Date.parse(item.startsAt) <= now;
  const { status } = appointmentPrompt(item, active, language, now);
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

function MobileShortcuts({ group }: { group: MemberGroup | null }) {
  const { language } = useI18n();
  const { onTabPress } = useOutletContext<{ onTabPress: MemberTabPress }>();
  const copy = communityCopy[language];
  const items = [
    {
      href: "/programme",
      label: memberCopy[language].schedule,
      Icon: CalendarDays,
    },
    ...(group ? [{ href: "/group", label: copy.group, Icon: UsersRound }] : []),
    capabilities.connected
      ? { href: "/account/card", label: copy.memberCard, Icon: IdCard }
      : { href: "/events", label: copy.events, Icon: Ticket },
    { href: "/members", label: copy.members, Icon: ContactRound },
  ];
  return (
    <div className="home-quick">
      {items.map(({ href, label, Icon }) => (
        <Link
          key={href}
          to={href}
          aria-label={
            href === "/programme"
              ? memberCopy[language].viewSchedule
              : undefined
          }
          onClick={(event) => onTabPress(event, href)}
        >
          <Icon aria-hidden />
          {label}
        </Link>
      ))}
    </div>
  );
}

const portal = import.meta.env.MODE === "portal";
async function portalActions() {
  if (!portal) return null;
  // This shares the in-flight, member-scoped read used by the agenda.
  const d = await loadOfficeMember();
  const own = d.context.id;
  const pending = d.surveys
    .filter((r) => r.status === "open" && !r.submitted)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
  return {
    surveys: pending.map((r) => ({
      id: r.id,
      title: r.title,
      deadline: r.deadline,
    })),
    approvals: d.needs.filter(
      (n) =>
        n.person === own &&
        n.status === "consent" &&
        n.shared &&
        (!n.until || Date.parse(n.until) > Date.parse(d.now)),
    ).length,
    scores:
      d.cohort.features.includes("scores") &&
      (d.gradebook?.transcripts.some(
        (t) => t.person === own && t.total !== undefined,
      ) ||
        !!d.gradebook?.board?.rows.length),
    documents: d.meetings.some(
      (m) =>
        m.publishedAt &&
        m.state !== "cancelled" &&
        (!!m.materialFiles?.length || /^https:\/\//i.test(m.material ?? "")) &&
        d.invites.some((i) => i.event === m.id && i.person === own),
    ),
    card:
      d.cohort.features.includes("cards") &&
      d.people.some((m) => m.id === own && m.card === "issued"),
    hasSurveys: d.surveys.length > 0,
  };
}

export function HomePage() {
  const { session } = useSession();
  const { language } = useI18n();
  const copy = memberCopy[language];
  const home = homeCopy[language];
  const community = communityCopy[language];
  const { group, seenGroup } = useMemberGroup();
  const desktop = useIsDesktop();
  const art = useMemberArt("roundtable");
  const actions = useProgrammeResource(portalActions, true);
  const visible =
    actions.result && "value" in actions.result ? actions.result.value : null;
  const translate = translateGuide(language);
  const {
    sessions,
    invitations,
    now,
    loading,
    failed,
    retry,
    teamUnavailable,
    retryTeam,
  } = useMemberAgenda();
  useScheduleScroll(!loading);
  const { next, later, pending, reflections } = getAgenda(
    sessions,
    invitations,
    now,
  );
  const waiting =
    visible?.surveys.filter((s) => Date.parse(s.deadline) > now) ?? [];
  const first = waiting[0];
  const firstLook =
    group &&
    group.rankingStatus === "pending" &&
    group.id !== seenGroup &&
    reflections.length === 0;
  const featured = next ?? pending[0];
  const incomplete = failed && (sessions.length > 0 || invitations.length > 0);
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
      <header
        className="home-hero relative isolate"
        aria-busy={loading}
        data-featured={featured && !loading ? "" : undefined}
      >
        {art && featured && (
          <img
            {...art}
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
                now={now}
              />
            ) : (
              <div className="flex w-full items-start gap-3 md:items-center md:gap-5">
                <CalendarDays className="home-symbol" aria-hidden />
                <div className="min-w-0 flex-1">
                  <h1 className="home-title">
                    {incomplete
                      ? copy.agenda
                      : failed
                        ? home.unavailable
                        : home.empty}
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
                </div>
                {desktop && !failed && !hasHistory && (
                  <ScheduleLink
                    to="/programme"
                    className="inline-flex min-h-11 items-center gap-1 font-semibold text-cuw-blue hover:underline"
                  >
                    {copy.viewSchedule}
                    <ChevronRight size={17} aria-hidden />
                  </ScheduleLink>
                )}
              </div>
            )}
            {failed && !loading && (
              <div className="home-retry mt-3 flex flex-wrap items-center gap-3">
                {incomplete && (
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
          {!!visible?.approvals && (
            <ScheduleLink to="/updates" className="home-row">
              <ClipboardCheck className="home-symbol" aria-hidden />
              <span className="flex-1 font-semibold">
                {translate(
                  "ตรวจคำขอส่งต่อข้อมูล",
                  "Review referral requests",
                  "查看转介请求",
                )}{" "}
                ({visible.approvals})
              </span>
              <ChevronRight size={18} aria-hidden />
            </ScheduleLink>
          )}
          {first && (
            <ScheduleLink
              to={
                waiting.length === 1
                  ? "/office/surveys?id=" + encodeURIComponent(first.id)
                  : "/office/surveys"
              }
              className="home-row home-feedback"
            >
              <BookOpenCheck className="home-symbol" aria-hidden />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {translate("ตอบแบบสำรวจ", "Complete survey", "填写问卷")}{" "}
                  {waiting.length > 1
                    ? "(" + waiting.length + ")"
                    : "· " + first.title}
                </span>
                <span className="block text-sm text-cuw-secondary">
                  {waiting.length > 1 ? first.title + " · " : ""}
                  {translate("ปิดรับ", "Due", "截止")}{" "}
                  {new Date(first.deadline).toLocaleString(
                    memberLocale[language],
                    {
                      timeZone: "Asia/Bangkok",
                      day: "numeric",
                      month: "short",
                      hour: "2-digit",
                      minute: "2-digit",
                      hourCycle: "h23",
                    },
                  )}{" "}
                  {translate("เวลาไทย", "Thai time", "泰国时间")}
                </span>
              </span>
              <ChevronRight size={18} aria-hidden />
            </ScheduleLink>
          )}
          {portal && actions.result && "error" in actions.result && !failed && (
            <Button variant="outline" onClick={actions.retry}>
              {translate(
                "โหลดรายการของฉันอีกครั้ง",
                "Reload my actions",
                "重新加载我的任务",
              )}
            </Button>
          )}
          {teamUnavailable && (
            <div
              className="flex flex-wrap items-center gap-2 py-2 text-[15px]"
              role="alert"
            >
              {scheduleCopy[language].teamUnavailable}
              <Button
                variant="outline"
                className="min-h-11"
                onClick={retryTeam}
              >
                {copy.retry}
              </Button>
            </div>
          )}
          {!loading && reflections.length > 0 && (
            <Reflections items={reflections} showTimeZone={!featured} />
          )}
          {desktop && group && <Team group={group} />}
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
        {(loading ||
          (featured &&
            (portal
              ? desktop || pending.length > 1
              : !capabilities.connected || desktop)) ||
          hasHistory ||
          upcoming.length > 0) && (
          <div className="home-schedule">
            {loading ? (
              <LoadingPreview kind="schedule" label={copy.loading} />
            ) : (
              <>
                <div className="home-section-title">
                  <h2>{upcoming.length ? home.upcoming : copy.programme}</h2>
                  {desktop && (
                    <Link
                      to="/programme"
                      className="inline-flex min-h-11 items-center gap-1 text-[15px] font-semibold text-cuw-blue hover:underline"
                    >
                      {copy.viewSchedule}
                      <ChevronRight size={17} aria-hidden />
                    </Link>
                  )}
                </div>
                <div className="home-next-list">
                  {(capabilities.connected || portal) &&
                    !upcoming.length &&
                    !hasHistory && (
                      <p className="py-3 text-cuw-secondary">
                        {session.profile?.cohortLabel}
                      </p>
                    )}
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
                      {!capabilities.connected && (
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
                      )}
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
          <div className="home-shortcuts">
            {visible?.scores && (
              <ScheduleLink to="/office/scores">
                <Trophy aria-hidden size={20} />
                {translate("คะแนนของฉัน", "My scores", "我的成绩")}
              </ScheduleLink>
            )}
            {visible?.documents && (
              <ScheduleLink to="/programme/documents">
                <FolderOpen aria-hidden size={20} />
                {community.documents}
              </ScheduleLink>
            )}
            {(portal ? visible?.card : !capabilities.connected || desktop) && (
              <ScheduleLink to="/account/card">
                <IdCard aria-hidden size={20} />
                {community.memberCard}
              </ScheduleLink>
            )}
            {desktop && (
              <ScheduleLink to="/members">
                <ContactRound aria-hidden size={20} />
                {community.members}
              </ScheduleLink>
            )}
            {desktop &&
              !capabilities.connected &&
              (upcoming.length > 0 || !hasHistory) && (
                <ScheduleLink to="/programme?learning=1">
                  <GraduationCap aria-hidden size={20} />
                  {programmeCopy[language].learning}
                </ScheduleLink>
              )}
            {!capabilities.connected && (!portal || visible?.hasSurveys) && (
              <ScheduleLink
                to={officeMode ? "/office/surveys" : "/programme/documents"}
              >
                <FolderOpen aria-hidden size={20} />
                {officeMode
                  ? { th: "แบบสำรวจ", en: "Surveys", zh: "问卷" }[language]
                  : community.documents}
              </ScheduleLink>
            )}
            <ScheduleLink to="/programme/attendance">
              <ClipboardCheck aria-hidden size={20} />
              {community.attendance}
            </ScheduleLink>
            <ScheduleLink to="/support">
              <CircleHelp aria-hidden size={20} />
              {memberCopy[language].openHelpCenter}
            </ScheduleLink>
          </div>
        </div>
      </section>
    </div>
  );
}
