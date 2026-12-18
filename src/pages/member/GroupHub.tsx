import { Link } from "react-router";
import {
  CalendarCheck,
  CalendarPlus,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  Headphones,
  MessageCircle,
  Trophy,
  UsersRound,
} from "lucide-react";
import groupArt from "@/assets/art/c2t-roundtable.webp";
import { PersonAvatar } from "@/components/chat/ChatAvatar";
import { communityApi, type MemberGroup } from "@/api/community";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { NetworkNav, MemberList } from "./CommunityContent";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

const groupCopy = {
  en: {
    pending: "Your group has not been assigned yet.",
    points: "Group points",
    history: "Rankings & score history",
    empty: "No points recorded yet.",
    chat: "Group chat",
    events: "Group activities",
    create: "Create group activity",
    required: "Required activities",
    networking: "Networking events",
    care: "Chat with the member team",
    attendance: "Attendance",
    opening: "Opening balance",
    rank: "Cohort rank",
  },
  th: {
    pending: "ทีมหลักสูตรจะแจ้งเมื่อจัดกลุ่มเสร็จ",
    points: "คะแนนสะสมกลุ่ม",
    history: "อันดับและประวัติคะแนน",
    empty: "ยังไม่มีรายการคะแนน",
    chat: "แชตกลุ่ม",
    events: "กิจกรรมของกลุ่ม",
    create: "สร้างกิจกรรมกลุ่ม",
    required: "กิจกรรมที่ต้องเข้าร่วม",
    networking: "กิจกรรมสร้างเครือข่าย",
    care: "แชตกับทีมดูแลสมาชิก",
    attendance: "การเข้าเรียน",
    opening: "ยอดยกมา",
    rank: "อันดับในรุ่น",
  },
  zh: {
    pending: "尚未分组，分组后我们会通知您。",
    points: "小组积分",
    history: "排名和积分记录",
    empty: "暂无积分记录",
    chat: "群聊",
    events: "小组活动",
    create: "创建小组活动",
    required: "必参加活动",
    networking: "交流活动",
    care: "联系会员团队",
    attendance: "出勤",
    opening: "初始积分",
    rank: "本期排名",
  },
};
function Standings({ group }: { group: MemberGroup }) {
  const { language } = useI18n();
  const labels = groupCopy[language];
  const index = group.leaderboard.findIndex((row) => row.title === group.title);
  if (index < 0)
    return <p className="py-4 text-cuw-secondary">{labels.empty}</p>;
  return (
    <details className="group py-1">
      <summary className="flex cursor-pointer list-none items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-cuw-blue [&::-webkit-details-marker]:hidden">
        <Trophy size={22} aria-hidden className="shrink-0 text-[#96601f]" />
        <span className="min-w-0 flex-1">
          <span className="block font-medium text-cuw-blue">
            {labels.history}
          </span>
          <span className="mt-1 flex flex-wrap gap-x-2 min-[360px]:gap-x-4 gap-y-1 text-sm text-cuw-secondary tabular-nums">
            <span>
              {labels.points}{" "}
              <strong className="text-base text-cuw-navy">
                {group.leaderboard[index].score}
              </strong>
            </span>
            <span>
              {labels.rank}{" "}
              <strong className="text-base text-cuw-navy">
                {index + 1} / {group.leaderboard.length}
              </strong>
            </span>
          </span>
        </span>
        <ChevronDown
          aria-hidden
          size={19}
          className="shrink-0 text-cuw-blue group-open:rotate-180"
        />
      </summary>
      <ol
        aria-label={labels.rank}
        className="border-y border-cuw-line py-2 tabular-nums"
      >
        {group.leaderboard.map((item, i) => (
          <li
            key={item.title}
            className="flex justify-between gap-3 px-3 py-2 [overflow-wrap:anywhere] aria-[current=true]:bg-cuw-blue-soft aria-[current=true]:font-semibold"
            aria-current={index === i ? "true" : undefined}
          >
            <span>
              {i + 1}. {item.title}
            </span>
            <span>{item.score}</span>
          </li>
        ))}
      </ol>
      <ul aria-label={labels.points} className="px-3 py-2 tabular-nums">
        {group.history.map((row, i) => (
          <li key={i} className="flex justify-between py-1">
            {labels[row.reason]}
            <span>
              {row.delta > 0 ? "+" : ""}
              {row.delta}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

function Overview({ group }: { group: MemberGroup }) {
  const { language } = useI18n();
  const labels = groupCopy[language];
  const links = [
    { to: "/events?category=group", icon: CalendarCheck, label: labels.events },
    { to: "/events?create=group", icon: CalendarPlus, label: labels.create },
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
      <section className="relative isolate flex min-h-44 flex-col items-start justify-center overflow-hidden border-b border-cuw-line px-5 py-5 sm:min-h-52 sm:px-8">
        <img
          src={groupArt}
          alt=""
          className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-[86%] object-cover object-[right_76%] sm:w-3/4"
        />
        <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-white from-25% via-white/85 via-40% to-transparent to-70%" />
        <h2 className="max-w-[62%] text-[clamp(1.7rem,5vw,2.25rem)] font-semibold text-cuw-navy [overflow-wrap:anywhere]">
          {group.title}
        </h2>
        <p className="text-cuw-secondary">
          {memberCopy[language].cohort} {group.cohortLabel}
        </p>
        <Link
          to={"/chats/" + encodeURIComponent(group.chatThreadId)}
          className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-5 py-2 font-semibold text-white hover:bg-cuw-blue"
        >
          <MessageCircle size={20} aria-hidden />
          {labels.chat}
        </Link>
      </section>
      <div className="px-4 sm:px-6 lg:grid lg:grid-cols-2 lg:gap-10 lg:pt-4">
        <div className="divide-y divide-cuw-line border-b border-cuw-line lg:border-b-0">
          <details className="group">
            <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 py-2 font-medium text-cuw-blue focus-visible:outline-2 focus-visible:outline-cuw-blue [&::-webkit-details-marker]:hidden">
              <UsersRound size={22} aria-hidden className="shrink-0" />
              {communityCopy[language].members} ({group.members.length})
              <span className="ml-auto flex -space-x-2 group-open:invisible">
                {group.members.slice(0, 3).map((person) => (
                  <PersonAvatar
                    key={person.id}
                    name={person.displayName}
                    src={person.avatarUrl}
                    className="size-8 text-xs ring-2 ring-white"
                  />
                ))}
              </span>
              <ChevronDown
                size={19}
                aria-hidden
                className="shrink-0 group-open:rotate-180"
              />
            </summary>
            <MemberList items={group.members} />
          </details>
          <Standings group={group} />
        </div>
        <div className="divide-y divide-cuw-line">
          {links.map(({ to, icon: Icon, label }) => (
            <Link
              className="flex min-h-16 items-center gap-3 font-medium text-cuw-blue hover:bg-cuw-surface"
              key={to}
              to={to}
            >
              <Icon className="shrink-0" size={22} aria-hidden />
              {label}
              <ChevronRight
                className="ms-auto shrink-0"
                size={19}
                aria-hidden
              />
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}

export function GroupPage() {
  const { language } = useI18n();
  const resource = useProgrammeResource(communityApi.getGroup);
  return (
    <>
      <NetworkNav title={communityCopy[language].group} />
      <div className="mx-auto w-full max-w-5xl pb-6 text-cuw-navy [&>p]:px-4">
        <ResourceBody resource={resource}>
          {(group) =>
            group ? (
              <Overview group={group} />
            ) : (
              <p className="py-6">{groupCopy[language].pending}</p>
            )
          }
        </ResourceBody>
      </div>
    </>
  );
}
