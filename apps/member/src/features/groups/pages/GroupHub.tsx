import { useMemberArt } from "@/appearance/useMemberArt";
import { sqliteMode } from "@/api/portal";
import { PublishedGroupChat } from "../components/PublishedGroupChat";
import { useMemberGroup } from "@/state/useMemberGroup";
import { MemberAction } from "@/components/common/MemberAction";
import { MemberPanel } from "@/components/common/MemberPanel";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useEffect, useRef, useState, type ReactNode } from "react";

import {
  CalendarPlus,
  Crown,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Headphones,
  History,
  MessageCircle,
  Trophy,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { PersonAvatar } from "@/components/common/PersonAvatar";
import { communityApi, type MemberGroup } from "@/api/community";
import { useI18n } from "@/i18n";
import { communityCopy, formatCommunityDate } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { officeMode } from "@/api/officeSession";
import { getStandings } from "@/shared/standings";
import { MemberList } from "@/features/network/public";
import { ResourceBody } from "@/components/common/ResourceBody";
import {
  SessionDate,
  SessionMeta,
  appointmentPath,
  byStartTime,
  useAgendaTime,
} from "@/features/schedule/public";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { useScheduleScroll } from "@/components/layout/ScheduleScroll";
import "./GroupHub.css";

const groupCopy = {
  en: {
    pending: "Your group has not been assigned yet.",
    points: (n: number) => (n === 1 ? "point" : "points"),
    history: "Score history",
    standing: (rank: number, tied: boolean, total: number) =>
      `Your group · ${tied ? "Tied " : ""}#${rank} of ${total}`,
    leading: (n: number) => `Ahead by ${n} ${n === 1 ? "point" : "points"}`,
    behind: (n: number, r: number) =>
      `${n} ${n === 1 ? "point" : "points"} to tie #${r}`,
    chat: "Group chat",
    events: "Group activities",
    create: "Create group activity",
    required: "Required activities",
    networking: "Networking events",
    care: "Chat with the member team",
    attendance: "Attendance",
    opening: "Opening balance",
    rank: "Cohort rank",
    updated: "Updated",
    teammates: "Teammates",
    next: "Next group activity",
    none: "No upcoming group activities.",
    all: "View all",
    others: "Other activities and help",
    more: (count: number) => `View all ${count} groups`,
    less: "Show less",
    current: "Happening now",
  },
  th: {
    pending: "ทีมหลักสูตรจะแจ้งเมื่อจัดกลุ่มเสร็จ",
    points: () => "คะแนน",
    history: "ประวัติคะแนน",
    standing: (rank: number, tied: boolean, total: number) =>
      `ทีมเราอันดับ ${rank}${tied ? " ร่วม" : ""} จาก ${total} กลุ่ม`,
    leading: (n: number) => `นำอยู่ ${n} คะแนน`,
    behind: (n: number, r: number) => `อีก ${n} คะแนนจะเสมออันดับ ${r}`,
    chat: "แชตกลุ่ม",
    events: "กิจกรรมของกลุ่ม",
    create: "สร้างกิจกรรมกลุ่ม",
    required: "กิจกรรมที่ต้องเข้าร่วม",
    networking: "กิจกรรมสร้างเครือข่าย",
    care: "แชตกับทีมดูแลสมาชิก",
    attendance: "การเข้าเรียน",
    opening: "ยอดยกมา",
    rank: "อันดับในรุ่น",
    updated: "อัปเดต",
    teammates: "เพื่อนร่วมกลุ่ม",
    next: "กิจกรรมกลุ่มถัดไป",
    none: "ยังไม่มีกิจกรรมกลุ่มที่กำลังจะมาถึง",
    all: "ดูทั้งหมด",
    others: "กิจกรรมอื่นและความช่วยเหลือ",
    more: (count: number) => `ดูอันดับทั้ง ${count} กลุ่ม`,
    less: "แสดงน้อยลง",
    current: "กำลังจัดอยู่",
  },
  zh: {
    pending: "尚未分组，分组后我们会通知您。",
    points: () => "分",
    history: "积分记录",
    standing: (rank: number, tied: boolean, total: number) =>
      `我的小组${tied ? "并列" : ""}第${rank}名（共${total}组）`,
    leading: (n: number) => `领先${n}分`,
    behind: (n: number, r: number) => `再得${n}分即可追平第${r}名`,
    chat: "群聊",
    events: "小组活动",
    create: "创建小组活动",
    required: "必参加活动",
    networking: "交流活动",
    care: "联系会员团队",
    attendance: "出勤",
    opening: "初始积分",
    rank: "本期排名",
    updated: "更新于",
    teammates: "其他组员",
    next: "下一场小组活动",
    none: "暂无即将举行的小组活动。",
    all: "查看全部",
    others: "其他活动和帮助",
    more: (count: number) => `查看全部 ${count} 组`,
    less: "收起",
    current: "正在进行",
  },
};

function Disclosure({
  icon: Icon,
  label,
  preview,
  children,
}: {
  icon: LucideIcon;
  label: string;
  preview?: ReactNode;
  children: ReactNode;
}) {
  const desktop = useIsDesktop();
  if (!desktop)
    return (
      <MemberPanel
        className="team-drawer-row"
        title={label}
        leading={<Icon aria-hidden size={20} />}
        preview={preview}
      >
        {children}
      </MemberPanel>
    );
  return (
    <details className="group border-t border-cuw-line px-4 sm:px-6">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 py-2 font-medium text-cuw-blue focus-visible:outline-2 focus-visible:outline-cuw-blue [&::-webkit-details-marker]:hidden">
        <Icon size={21} aria-hidden className="shrink-0" />
        <span className="me-auto">{label}</span>
        {preview}
        <ChevronDown
          size={19}
          aria-hidden
          className="shrink-0 group-open:rotate-180"
        />
      </summary>
      {children}
    </details>
  );
}

function Standings({ group }: { group: MemberGroup }) {
  const { language } = useI18n();
  const labels = groupCopy[language];
  const { rows, rank, gap, tied, targetRank } = getStandings(group);
  const [expanded, setExpanded] = useState(false);
  const board = useRef<HTMLElement>(null);
  function toggleStandings() {
    if (
      expanded &&
      board.current &&
      board.current.getBoundingClientRect().top < 0
    ) {
      board.current.scrollIntoView({ block: "start" });
    }
    setExpanded(!expanded);
  }
  // Reserve three distinct podium positions only when everyone fits.
  const podium =
    rows.length >= 3 &&
    rows
      .slice(0, 3)
      .every(
        (row) =>
          !row.tied &&
          [...row.title].length <= 10 &&
          String(row.score).length <= 5,
      );
  const visible =
    expanded || rows.length <= 4
      ? rows
      : rows.filter((row, index) => index < 3 || row.own);
  return (
    <section
      ref={board}
      className="team-board min-w-0 scroll-mt-16 tabular-nums lg:scroll-mt-20"
    >
      <div className="team-rank-title flex flex-wrap items-center justify-between gap-x-2 px-4 pt-4 sm:px-6">
        <h3 className="flex items-center gap-2 text-lg font-semibold">
          <Trophy aria-hidden size={21} className="text-[#946221]" />
          {labels.rank}
        </h3>
        {group.rankingUpdatedAt && (
          <time
            dateTime={group.rankingUpdatedAt}
            className="text-sm text-cuw-secondary"
          >
            {labels.updated}{" "}
            {formatCommunityDate(group.rankingUpdatedAt, language, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        )}
      </div>
      <>
        {rank !== null && (
          <p className="flex flex-wrap items-baseline gap-x-2 px-4 pt-1 text-[15px] text-cuw-secondary sm:px-6 sm:text-base">
            <strong className="font-semibold text-cuw-blue">
              {labels.standing(rank, tied, rows.length)}
            </strong>
            {gap !== null && gap > 0 && (
              <span>
                {targetRank
                  ? labels.behind(gap, targetRank)
                  : labels.leading(gap)}
              </span>
            )}
          </p>
        )}
        <ol
          id="group-rankings"
          role="list"
          aria-label={labels.rank}
          className="team-standings"
          data-podium={podium}
        >
          {visible.map((row, i) => (
            <li
              key={row.groupId ?? row.title + "-" + i}
              aria-current={row.own || undefined}
              value={row.rank}
              className={podium && i < 3 ? "team-podium" : "team-rank-row"}
            >
              {podium && i === 0 && (
                <Crown className="team-crown" size={22} aria-hidden />
              )}
              <span className="team-rank">
                {podium && i < 3
                  ? { en: "Rank ", th: "อันดับ ", zh: "第 " }[language]
                  : ""}
                {row.rank}
                {podium && i < 3 && language === "zh" && " 名"}
              </span>
              <span className="team-name">
                {row.title}
                {row.own && (
                  <span className="sr-only">
                    {" "}
                    · {communityCopy[language].group}
                  </span>
                )}
              </span>
              <span className="team-score">
                <strong>{row.score}</strong> {labels.points(row.score)}
              </span>
            </li>
          ))}
        </ol>
        {rows.length > 4 && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls="group-rankings"
            className="mx-auto flex min-h-11 items-center gap-1 text-base font-medium text-cuw-blue"
            onClick={toggleStandings}
          >
            {expanded ? labels.less : labels.more(rows.length)}
            <ChevronDown
              size={17}
              aria-hidden
              className={expanded ? "rotate-180" : ""}
            />
          </button>
        )}
      </>
      {group.history.length > 0 && (
        <Disclosure icon={History} label={labels.history}>
          <ul aria-label={labels.history} className="team-history pb-3">
            {group.history.map((row, i) => (
              <li
                key={i}
                className="flex items-center justify-between gap-3 py-2 text-cuw-secondary"
              >
                <div>
                  <p>{row.title ?? labels[row.reason]}</p>
                  {row.occurredAt && (
                    <time className="text-[15px]" dateTime={row.occurredAt}>
                      {formatCommunityDate(row.occurredAt, language)}
                    </time>
                  )}
                </div>
                <span className="rounded-full bg-cuw-blue-soft px-3 py-1 font-semibold text-cuw-navy tabular-nums">
                  {row.delta > 0 ? "+" : ""}
                  {row.delta}
                </span>
              </li>
            ))}
          </ul>
        </Disclosure>
      )}
    </section>
  );
}

function Activities({ ranked }: { ranked: boolean }) {
  const { language } = useI18n();
  const labels = groupCopy[language];
  const events = useProgrammeResource(communityApi.listEvents);
  const items =
    events.result && "value" in events.result ? events.result.value : [];
  const now = useAgendaTime(items);
  const next = items
    .filter(
      (e) =>
        e.category === "group" &&
        Date.parse(e.endsAt) > now &&
        (e.rsvp !== "not_going" || e.required),
    )
    .sort(byStartTime)[0];
  const t = programmeCopy[language];
  const current = next && Date.parse(next.startsAt) <= now;
  return (
    <section className="team-activities px-4 py-2 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h3 className="text-lg font-semibold">
          {current ? labels.events : labels.next}
        </h3>
        <ScheduleLink
          to="/events?category=group"
          aria-label={labels.events}
          className="inline-flex min-h-11 items-center gap-1 font-medium text-cuw-blue"
        >
          {labels.all}
          <ChevronRight aria-hidden size={17} />
        </ScheduleLink>
      </div>
      <ResourceBody resource={events}>
        {() =>
          next ? (
            <ScheduleLink
              to={appointmentPath(next)}
              className="team-event flex items-center gap-3 py-2 hover:text-cuw-blue"
            >
              <SessionDate session={next} />
              <div className="min-w-0 flex-1 text-[15px] text-cuw-secondary [overflow-wrap:anywhere]">
                <h4 className="text-[17px] font-semibold text-cuw-navy">
                  {next.title}
                </h4>
                <SessionMeta session={next} />
                <p className="font-medium text-cuw-blue">
                  {[
                    next.required && t.required,
                    current
                      ? labels.current
                      : next.rsvp === "going"
                        ? communityCopy[language].going
                        : next.rsvp === "not_going"
                          ? communityCopy[language].notGoing
                          : t.pending,
                    ranked &&
                      next.points != null &&
                      next.points + " " + labels.points(next.points),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <ChevronRight
                aria-hidden
                size={19}
                className="shrink-0 text-cuw-blue"
              />
            </ScheduleLink>
          ) : (
            <p className="py-2 text-cuw-secondary">{labels.none}</p>
          )
        }
      </ResourceBody>
      {!officeMode && (
        <MemberAction secondary to="/events?create=group">
          <CalendarPlus aria-hidden size={20} />
          {labels.create}
        </MemberAction>
      )}
    </section>
  );
}

function Overview({ group }: { group: MemberGroup }) {
  const { language } = useI18n();
  const labels = groupCopy[language];
  const ranked =
    group.rankingStatus === "published" && group.leaderboard.length > 0;
  const art = useMemberArt("garden");
  const longName = [...group.title].length > 10;
  const links = sqliteMode
    ? [
        {
          to: "/programme",
          icon: ClipboardList,
          label: memberCopy[language].schedule,
        },
        {
          to: "/support",
          icon: Headphones,
          label: memberCopy[language].openHelpCenter,
        },
      ]
    : [
        {
          to: "/events?category=programme",
          icon: ClipboardList,
          label: labels.required,
        },
        {
          to: "/events?category=networking",
          icon: UsersRound,
          label: labels.networking,
        },
        { to: "/chats/rm-concierge", icon: Headphones, label: labels.care },
      ];
  return (
    <>
      <section className="team-cover isolate relative overflow-hidden lg:rounded-3xl lg:mx-6 lg:mt-5">
        {art && (
          <img
            {...art}
            alt=""
            className="absolute inset-0 -z-20 size-full object-cover object-[center_61%]"
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 pb-4 pt-[clamp(4rem,18vw,8rem)] text-white sm:px-6">
          {!art && (
            <span className="team-mark" aria-hidden>
              <UsersRound size={26} />
            </span>
          )}
          <div className="min-w-0 flex-1 basis-32">
            <h2
              className={
                longName ? "text-xl font-semibold" : "text-2xl font-semibold"
              }
            >
              {group.title}
            </h2>
            <p className="mt-0.5 text-[15px] text-white/90">
              {memberCopy[language].cohort} {group.cohortLabel}
              {group.memberCount != null &&
                ` · ${group.memberCount} ${language === "th" ? "คน" : language === "zh" ? "人" : "members"}`}
            </p>
          </div>
          {!!group.chatThreadId && (
            <MemberAction
              appointment
              to={"/chats/" + encodeURIComponent(group.chatThreadId)}
            >
              <MessageCircle aria-hidden size={19} />
              {labels.chat}
            </MemberAction>
          )}
        </div>
      </section>
      {sqliteMode && !ranked && (
        <PublishedGroupChat key={group.id} groupId={group.id} />
      )}
      {ranked ? (
        group.members.length > 0 && (
          <Disclosure
            icon={UsersRound}
            label={labels.teammates + " (" + group.members.length + ")"}
            preview={
              <span
                aria-hidden
                className="flex -space-x-2 group-open:hidden max-[360px]:hidden"
              >
                {group.members.slice(0, 3).map((person) => (
                  <PersonAvatar
                    key={person.id}
                    name={person.displayName}
                    src={person.avatarUrl}
                    className="size-8 text-xs ring-2 ring-white"
                  />
                ))}
              </span>
            }
          >
            <MemberList items={group.members} />
          </Disclosure>
        )
      ) : (
        <section className="border-t border-cuw-line px-4 py-3 sm:px-6">
          <h3 className="mb-1 text-lg font-semibold">{labels.teammates}</h3>
          {group.members.length > 0 ? (
            <MemberList items={group.members} />
          ) : (
            <p className="text-cuw-secondary py-3">
              {sqliteMode
                ? {
                    th: "ยังไม่มีเพื่อนร่วมกลุ่มที่เปิดให้ดูโปรไฟล์",
                    en: "No teammates have a visible profile yet.",
                    zh: "暂无公开个人资料的组员。",
                  }[language]
                : {
                    en: "Your teammates will appear here once added.",
                    th: "รายชื่อเพื่อนจะปรากฏเมื่อมีคนเข้ากลุ่ม",
                    zh: "有成员加入后，可在此查看组员。",
                  }[language]}
            </p>
          )}
        </section>
      )}
      <div
        className={
          ranked
            ? "team-content divide-y divide-cuw-line lg:grid lg:grid-cols-[1.15fr_1fr] lg:divide-x lg:divide-y-0"
            : "team-content"
        }
      >
        {ranked && <Standings group={group} />}
        <div className="min-w-0">
          {sqliteMode && ranked && (
            <PublishedGroupChat key={group.id} groupId={group.id} />
          )}
          {!sqliteMode && <Activities ranked={ranked} />}
          <Disclosure label={labels.others} icon={ClipboardList}>
            {links.map(({ to, icon: Icon, label }) => (
              <ScheduleLink
                className="flex min-h-13 items-center gap-3 py-2 text-cuw-blue hover:underline"
                key={to}
                to={to}
              >
                <Icon aria-hidden size={20} />
                {label}
                <ChevronRight aria-hidden size={18} className="ms-auto" />
              </ScheduleLink>
            ))}
          </Disclosure>
        </div>
      </div>
    </>
  );
}

export function GroupPage() {
  const { language } = useI18n();
  const resource = useMemberGroup();
  const { group, markSeen } = resource;
  useEffect(() => {
    if (group) markSeen(group.id);
  }, [group, markSeen]);
  useScheduleScroll(!!resource.result);
  return (
    <>
      <div className="team-hub mx-auto w-full max-w-5xl pb-6 text-cuw-navy [&>p]:px-4">
        <ResourceBody resource={resource}>
          {(group) =>
            group ? (
              <Overview group={group} />
            ) : (
              <div className="px-5 py-8">
                <h1 className="text-xl font-semibold">
                  {groupCopy[language].pending}
                </h1>
                <div className="mt-5 flex flex-wrap gap-3">
                  <MemberAction to="/home">
                    {memberCopy[language].home}
                  </MemberAction>
                  <MemberAction
                    secondary
                    to={sqliteMode ? "/support" : "/chats/rm-concierge"}
                  >
                    {sqliteMode
                      ? memberCopy[language].openHelpCenter
                      : groupCopy[language].care}
                  </MemberAction>
                </div>
              </div>
            )
          }
        </ResourceBody>
      </div>
    </>
  );
}
