import {
  ArrowRight,
  BookOpenCheck,
  CalendarDays,
  CalendarRange,
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  ContactRound,
  IdCard,
  FileText,
  MapPin,
  MessageCircle,
  UsersRound,
} from "lucide-react";
import { alertLabels, useAlerts } from "./notifications";
import { programmeCopy } from "@/i18n/programme";
import { Link, useOutletContext } from "react-router";
import {
  programmeApi,
  type ChatThread,
  type ProgrammeDocument,
} from "@/api/portal";
import type { Language } from "@/api/types";
import roundtableArt from "@/assets/art/c2t-roundtable.webp";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { memberCopy, memberLocale } from "@/i18n/member";
import {
  appointmentPath,
  getAgenda,
  useMemberAgenda,
  type Appointment,
} from "./agenda";
import { DownloadDocument, ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";
import "./HomePage.css";

const homeCopy = {
  en: {
    start: "Give feedback",
    resume: "Continue draft",
    chat: "Chat with the team",
    chatHint: "Ask about your next visit or session",
    help: "Help & requests",
    helpHint: "Send a request or check its progress",

    nextClass: "View next session",
    nextEvent: "View next event",
    active: "In progress",
    prepare: "Prepare for this session",
    comingUp: "Schedule & invitations",
    respond: "Respond to invitation",
    empty: "No upcoming appointments",
    noMore: "No further sessions or invitations yet.",
    unavailable: "Schedule unavailable",
  },
  th: {
    start: "ทำแบบประเมิน",
    resume: "ทำต่อจากร่าง",
    chat: "ส่งข้อความถึงทีมดูแล",
    chatHint: "สอบถามเรื่องนัดหมายหรือการเตรียมตัว",
    help: "แจ้งปัญหาและติดตามคำขอ",
    helpHint: "ส่งเรื่องให้ทีมงานหรือตรวจสอบสถานะ",

    nextClass: "ดูรายละเอียดคาบถัดไป",
    nextEvent: "ดูกิจกรรมถัดไป",
    active: "กำลังดำเนินอยู่",
    prepare: "เตรียมตัวก่อนเรียน",
    comingUp: "กำหนดการและคำเชิญ",
    respond: "ตอบรับคำเชิญ",
    empty: "ยังไม่มีนัดหมายถัดไป",
    noMore: "ยังไม่มีคาบเรียนหรือคำเชิญเพิ่มเติม",
    unavailable: "โหลดกำหนดการไม่ได้",
  },
  zh: {
    start: "填写反馈",
    resume: "继续填写",
    chat: "联系服务团队",
    chatHint: "咨询下次活动或课前准备",
    help: "帮助与申请",
    helpHint: "提交申请或查看处理进度",

    nextClass: "查看下一节课",
    nextEvent: "查看下次活动",
    active: "进行中",
    prepare: "课前准备",
    comingUp: "日程和邀请",
    respond: "回复邀请",
    empty: "暂无即将开始的日程",
    noMore: "暂无其他课程或邀请。",
    unavailable: "无法加载日程",
  },
};

function appointmentTime(item: Appointment, language: Language, full = false) {
  const start = new Date(item.startsAt);
  const end = new Date(item.endsAt);
  const spansDays =
    formatCommunityDate(item.startsAt, language) !==
    formatCommunityDate(item.endsAt, language);
  return new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    dateStyle: full ? "full" : spansDays ? "medium" : undefined,
    timeStyle: "short",
    hourCycle: "h23",
  }).formatRange(start, end);
}

function FeaturedAppointment({
  item,
  active,
}: {
  item: Appointment;
  active: boolean;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const home = homeCopy[language];
  const event = "rsvp" in item;
  const details = event
    ? communityCopy[language].viewEvent
    : copy.sessionDetails;
  const next = event ? home.nextEvent : home.nextClass;

  return (
    <>
      <h1 className="home-title font-serif-editorial">{item.title}</h1>
      <div className="mt-5 space-y-2 text-base leading-6 text-cuw-secondary">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <div className="flex items-start gap-2.5 text-cuw-blue">
            <CalendarDays
              className="mt-0.5 size-[18px] shrink-0"
              aria-hidden="true"
            />
            <time dateTime={item.startsAt}>
              {appointmentTime(item, language, true)}
            </time>
          </div>
          {active && (
            <span className="text-sm font-medium text-cuw-green">
              {home.active}
            </span>
          )}
        </div>
        <p className="flex items-start gap-2.5">
          <MapPin
            className="mt-0.5 size-[18px] shrink-0 text-cuw-blue"
            aria-hidden="true"
          />
          <span className="[overflow-wrap:anywhere]">{item.venue}</span>
        </p>
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-2 sm:mt-7 sm:gap-3 [&_a]:max-sm:grow [&_a]:max-sm:px-3 [&_a]:max-sm:text-[15px]">
        <Button
          asChild
          size="lg"
          className="min-h-12 gap-3 rounded-xl text-base"
        >
          <Link to={appointmentPath(item)}>
            {active ? details : next}
            <ArrowRight data-icon="inline-end" aria-hidden="true" />
          </Link>
        </Button>
        <Button
          asChild
          variant="outline"
          className="min-h-12 rounded-xl text-base"
        >
          <Link to="/programme">{copy.viewSchedule}</Link>
        </Button>
      </div>
    </>
  );
}

function ComingUp({ items, now }: { items: Appointment[]; now: number }) {
  const { language } = useI18n();
  const home = homeCopy[language];
  const community = communityCopy[language];
  return (
    <section
      aria-labelledby="home-coming-up"
      className="min-w-0 md:col-start-1 md:row-span-2 md:row-start-1 md:border-e md:border-cuw-line md:pe-9 xl:pe-14"
    >
      <h2 id="home-coming-up" className="text-xl font-semibold text-cuw-navy">
        {home.comingUp}
      </h2>
      <ul className="mt-2 divide-y divide-cuw-line">
        {items.slice(0, 4).map((item) => {
          const href = appointmentPath(item);
          const active = Date.parse(item.startsAt) <= now;
          return (
            <li key={href}>
              <Link
                to={href}
                className="group flex items-center gap-3 rounded-lg py-4 hover:bg-slate-50 sm:gap-4"
              >
                <time
                  dateTime={item.startsAt}
                  className="flex w-[3.75rem] shrink-0 flex-col items-center rounded-xl bg-cuw-blue-soft py-2 text-sm font-medium text-cuw-blue"
                >
                  <span className="text-[1.55rem] font-semibold leading-7 tabular-nums">
                    {formatCommunityDate(item.startsAt, language, {
                      day: "2-digit",
                    })}
                  </span>
                  {formatCommunityDate(item.startsAt, language, {
                    month: "short",
                  })}
                </time>
                <div className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <h3 className="font-semibold text-cuw-navy group-hover:text-cuw-blue group-hover:underline group-hover:underline-offset-4">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-[15px] leading-6 text-cuw-secondary">
                    {appointmentTime(item, language)} · {item.venue}
                  </p>
                  {active && (
                    <p className="mt-1 text-sm text-cuw-green">{home.active}</p>
                  )}
                  {"rsvp" in item && !active && (
                    <p className="mt-1 text-sm font-semibold text-cuw-blue">
                      {item.rsvp === "going" ? community.going : home.respond}
                    </p>
                  )}
                </div>
                <ChevronRight
                  aria-hidden="true"
                  className="size-4 shrink-0 text-cuw-secondary"
                />
              </Link>
            </li>
          );
        })}
      </ul>
      {!items.length && (
        <p className="py-4 text-sm text-cuw-secondary">{home.noMore}</p>
      )}
    </section>
  );
}

function Materials({
  item,
  documents,
  active,
}: {
  item?: Appointment;
  documents: ProgrammeDocument[];
  active: boolean;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const recent = [...documents].sort(
    (a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt),
  );
  const related =
    item && "documentIds" in item
      ? recent.filter(
          (doc) =>
            item.documentIds.includes(doc.id) || doc.sessionId === item.id,
        )
      : [];
  const visible = related.length ? related : recent.slice(0, 1);
  const sessionLabel = active
    ? copy.learningMaterials
    : homeCopy[language].prepare;

  return (
    <section aria-labelledby="home-materials">
      <h2 id="home-materials" className="text-xl font-semibold text-cuw-navy">
        {related.length ? sessionLabel : copy.latestMaterials}
      </h2>
      {visible.map((document) => (
        <div
          key={document.id}
          className="mt-3 flex flex-wrap items-center justify-between gap-x-2"
        >
          <p className="flex items-start gap-2.5 text-sm font-medium text-cuw-navy">
            <FileText
              aria-hidden="true"
              className="size-[18px] shrink-0 text-cuw-blue"
            />
            <span className="[overflow-wrap:anywhere]">{document.title}</span>
          </p>
          <DownloadDocument
            document={document}
            className="min-h-11 px-3 text-sm"
          />
        </div>
      ))}
      {!documents.length && (
        <p className="mt-3 text-sm text-cuw-secondary">{copy.noDocuments}</p>
      )}
      <Button asChild variant="link" className="min-h-11 px-0">
        <Link to="/programme/documents">
          {copy.viewMaterials}
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}

function Services() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const community = communityCopy[language];
  const services = [
    { href: "/programme", label: community.schedule, icon: CalendarDays },
    { href: "/events", label: community.events, icon: CalendarRange },
    {
      href: "/programme?learning=1",
      label: programmeCopy[language].learning,
      icon: BookOpenCheck,
    },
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
    {
      href: "/programme/reflection",
      label: copy.reflection,
      icon: BookOpenCheck,
    },
    { href: "/group", label: community.group, icon: UsersRound },
    { href: "/members", label: community.members, icon: ContactRound },
    { href: "/account/card", label: community.memberCard, icon: IdCard },
  ];
  return (
    <section
      aria-labelledby="member-services-title"
      className="border-t border-cuw-line py-6 sm:py-8"
    >
      <h2
        id="member-services-title"
        className="text-xl font-semibold text-cuw-navy"
      >
        {community.services}
      </h2>
      <ul className="mt-4 grid grid-cols-2 gap-2.5 md:grid-cols-4">
        {services.map(({ href, label, icon: Icon }) => (
          <li key={href}>
            <Link
              to={href}
              className="flex h-full min-h-14 items-center gap-2.5 rounded-xl bg-slate-50 p-3 font-medium text-cuw-blue hover:bg-cuw-blue-soft sm:px-4"
            >
              <Icon aria-hidden="true" className="size-[18px] shrink-0" />
              {label}
              <ChevronRight
                className="ms-auto hidden size-4 shrink-0 sm:block"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function HomePage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const home = homeCopy[language];
  const { concierge } = useOutletContext<{ concierge?: ChatThread }>();
  const { prefs } = useAlerts();
  const documents = useProgrammeResource(programmeApi.listDocuments);
  const { sessions, invitations, now, loading, failed, retry } =
    useMemberAgenda();
  const { next, later } = getAgenda(sessions, invitations, now);
  const submitted = sessions
    .filter((item) => item.reflectionStatus === "submitted")
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt))[0];
  const feedback = sessions
    .filter(
      (session) =>
        (!session.reflectionClosesAt ||
          Date.parse(session.reflectionClosesAt) > now) &&
        (session.reflectionStatus === "pending" ||
          session.reflectionStatus === "draft"),
    )
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt))[0];

  return (
    <div className="bg-white">
      <header className="relative isolate border-b border-cuw-line">
        <img
          src={roundtableArt}
          alt=""
          fetchPriority="high"
          className="home-art pointer-events-none"
        />
        <div className="home-inset relative">
          <div className="home-lead pt-1 pb-6 md:py-10">
            {loading ? (
              <p role="status" className="text-sm text-cuw-secondary">
                {copy.loading}
              </p>
            ) : next ? (
              <FeaturedAppointment
                item={next}
                active={Date.parse(next.startsAt) <= now}
              />
            ) : (
              <>
                <h1 className="home-title font-serif-editorial">
                  {failed ? home.unavailable : home.empty}
                </h1>
                <Link
                  to="/programme"
                  className="mt-4 inline-flex min-h-11 w-fit items-center gap-2 text-cuw-blue hover:underline"
                >
                  {copy.viewSchedule}{" "}
                  <ArrowRight className="size-4" aria-hidden="true" />
                </Link>
              </>
            )}
            {failed && (
              <div className="mt-3 flex items-center gap-2">
                <p role="alert" className="text-sm text-cuw-red-text">
                  {copy.loadError}
                </p>
                <Button type="button" variant="outline" onClick={retry}>
                  {copy.retry}
                </Button>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="home-inset">
        {!feedback && submitted && (
          <Link
            to={
              "/programme/reflection?session=" +
              encodeURIComponent(submitted.id)
            }
            className="mt-4 flex min-h-14 items-center gap-3 border-b border-cuw-line py-3 font-medium text-cuw-blue"
          >
            <ClipboardCheck
              className="size-5 shrink-0 text-cuw-green"
              aria-hidden
            />
            <span>
              {
                {
                  en: "View submitted reflection",
                  th: "ดูแบบประเมินที่ส่งแล้ว",
                  zh: "查看已提交的反馈",
                }[language]
              }{" "}
              · {submitted.title}
            </span>
            <ChevronRight className="ms-auto size-5 shrink-0" aria-hidden />
          </Link>
        )}
        {feedback && (
          <section
            aria-labelledby="home-feedback"
            className="mt-5 grid items-center gap-x-4 gap-y-3 rounded-2xl bg-[#f8f4eb] p-4 sm:grid-cols-[auto_1fr_auto] sm:px-6 sm:py-5"
          >
            <BookOpenCheck
              className="hidden size-7 text-[#886330] sm:block"
              aria-hidden="true"
            />
            <div>
              <h2
                id="home-feedback"
                className="text-lg font-semibold text-cuw-navy"
              >
                {copy.reflection}
              </h2>
              <p className="mt-0.5 text-cuw-secondary">
                {feedback.title} ·{" "}
                {feedback.reflectionClosesAt && alertLabels[language].due + " "}
                {formatCommunityDate(
                  feedback.reflectionClosesAt ?? feedback.startsAt,
                  language,
                  {
                    day: "numeric",
                    month: "short",
                  },
                )}
              </p>
            </div>
            <Button asChild className="min-h-12 rounded-xl text-base">
              <Link
                to={`/programme/reflection?session=${encodeURIComponent(feedback.id)}`}
              >
                {feedback.reflectionStatus === "draft"
                  ? home.resume
                  : home.start}
                <ArrowRight aria-hidden="true" />
              </Link>
            </Button>
          </section>
        )}
        <div className="grid gap-y-5 py-6 md:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] md:grid-rows-[auto_1fr] md:gap-x-9 md:py-9 xl:gap-x-14">
          <div className="min-w-0 border-b border-cuw-line pb-4 md:col-start-2 md:row-start-1 md:border-b-0 md:pb-0">
            <ResourceBody resource={documents}>
              {(items) => (
                <Materials
                  item={next}
                  documents={items}
                  active={!!next && Date.parse(next.startsAt) <= now}
                />
              )}
            </ResourceBody>
          </div>
          {!loading && (!failed || later.length > 0) && (
            <ComingUp items={later} now={now} />
          )}
          <section
            aria-labelledby="member-support-title"
            className="border-t border-cuw-line pt-5 md:col-start-2 md:row-start-2"
          >
            <h2
              id="member-support-title"
              className="text-xl font-semibold text-cuw-navy"
            >
              {copy.support}
            </h2>
            <div className="mt-4 grid gap-3">
              {[
                {
                  url: "/chats/rm-concierge",
                  icon: MessageCircle,
                  title: home.chat,
                  hint:
                    (!prefs.hide && concierge?.lastMessage?.text) ||
                    home.chatHint,
                  room: concierge,
                },
                {
                  url: "/support",
                  icon: CircleHelp,
                  title: home.help,
                  hint: home.helpHint,
                },
              ].map(({ url, icon: Icon, title, hint, room }) => (
                <Link
                  key={url}
                  to={url}
                  className="flex items-center gap-3 rounded-xl border border-cuw-line bg-white p-3 text-cuw-blue transition-colors hover:border-cuw-blue hover:bg-slate-50"
                >
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-cuw-blue-soft">
                    <Icon aria-hidden="true" className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="font-semibold">{title}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-cuw-secondary [overflow-wrap:anywhere]">
                      {hint}
                    </p>
                  </div>
                  {room && (
                    <div className="ms-auto flex shrink-0 flex-col items-end gap-1 text-sm">
                      {room.lastMessage && (
                        <time dateTime={room.lastMessage.createdAt}>
                          {formatCommunityDate(
                            room.lastMessage.createdAt,
                            language,
                            { hour: "2-digit", minute: "2-digit" },
                          )}
                        </time>
                      )}
                      {room.unread > 0 && (
                        <span className="rounded-full bg-cuw-blue px-2 text-white">
                          {room.unread}
                        </span>
                      )}
                    </div>
                  )}
                  <ChevronRight
                    aria-hidden="true"
                    className="ms-auto size-5 shrink-0"
                  />
                </Link>
              ))}
            </div>
          </section>
        </div>
        <Services />
      </div>
    </div>
  );
}
