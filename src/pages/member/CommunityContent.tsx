import { useMemberDetails } from "./useMemberDetails";
import { useState, type ReactNode } from "react";
import {
  ArrowLeft,
  BookUser,
  ChevronRight,
  MessageCircle,
  Newspaper,
  UsersRound,
} from "lucide-react";
import { Link, NavLink, useNavigate } from "react-router";
import type { DirectoryMember } from "@/api/community";
import skylineArt from "@/assets/art/sino-thai-skyline-hero.png";
import { chatApi } from "@/api/portal";
import { PersonAvatar } from "@/components/chat/ChatAvatar";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { socialCopy } from "@/i18n/social";
import { communityCopy } from "@/i18n/community";

export function NetworkNav({ title }: { title: string }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  return (
    <header className="border-b border-cuw-line bg-white">
      <h1 className="sr-only">{title}</h1>
      <nav
        aria-label={copy.community}
        className="mx-auto grid max-w-[660px] grid-cols-3 gap-1 px-2 sm:px-5"
      >
        {[
          {
            to: "/feed",
            label: copy.feed,
            icon: Newspaper,
            tone: "bg-[#e8f0fc] text-[#274e88]",
          },
          {
            to: "/members",
            label: copy.members,
            icon: BookUser,
            tone: "bg-[#e4f3f3] text-[#1a696c]",
          },
          {
            to: "/group",
            label: copy.group,
            icon: UsersRound,
            tone: "bg-[#fbefe2] text-[#965926]",
          },
        ].map(({ to, label, icon: Icon, tone }) => (
          <NavLink
            key={to}
            to={to}
            className="group relative flex min-w-0 flex-col items-center justify-center gap-1 py-2 text-center text-[15px] leading-5 font-medium text-cuw-secondary [overflow-wrap:anywhere] hover:text-cuw-blue aria-[current=page]:font-semibold aria-[current=page]:text-cuw-blue aria-[current=page]:after:absolute aria-[current=page]:after:inset-x-[12%] aria-[current=page]:after:bottom-0 aria-[current=page]:after:h-[3px] aria-[current=page]:after:rounded-t-full aria-[current=page]:after:bg-cuw-blue min-[440px]:flex-row min-[440px]:gap-2 min-[440px]:py-3 sm:text-base"
          >
            <span
              className={cn(
                "grid size-9 shrink-0 place-items-center rounded-[13px] motion-safe:transition-colors group-hover:bg-cuw-blue-soft group-aria-[current=page]:bg-cuw-blue group-aria-[current=page]:text-white sm:size-10",
                tone,
              )}
            >
              <Icon aria-hidden size={21} strokeWidth={1.85} />
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}

export function CommunityHeader({ title }: { title: string }) {
  const { language } = useI18n();
  return (
    <header className="relative isolate flex min-h-16 items-center gap-1 overflow-hidden border-b border-cuw-line bg-white px-2 py-2 sm:px-4">
      <img
        src={skylineArt}
        alt=""
        className="pointer-events-none absolute inset-y-0 right-0 -z-20 h-full w-2/3 object-cover object-[68%_62%] opacity-70"
      />
      <div className="pointer-events-none absolute inset-0 -z-10 bg-linear-to-r from-white from-40% via-white/90 via-60% to-transparent" />
      <Link
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-cuw-blue hover:bg-cuw-blue-soft"
        to="/members"
        aria-label={communityCopy[language].members}
      >
        <ArrowLeft size={21} aria-hidden />
      </Link>
      <h1 className="text-xl font-semibold text-cuw-navy">{title}</h1>
    </header>
  );
}

export function CommunityPanel({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className="min-w-0 rounded-cuw-12 border border-cuw-line bg-white p-4 sm:p-6"
    >
      {children}
    </section>
  );
}

function MemberChatAction({ member }: { member: DirectoryMember }) {
  const { language, t } = useI18n();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = communityCopy[language].openChat;
  const chatLabel = label + " · " + member.displayName;
  const actionClass =
    "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-full bg-cuw-blue-soft font-medium text-cuw-blue hover:bg-[#dee8f6] sm:px-4";
  const content = (
    <>
      <MessageCircle aria-hidden size={20} />
      <span className="max-sm:hidden">{label}</span>
    </>
  );
  if (member.chatThreadId)
    return (
      <Link
        className={actionClass}
        to={"/chats/" + encodeURIComponent(member.chatThreadId)}
        aria-label={chatLabel}
        title={chatLabel}
      >
        {content}
      </Link>
    );
  async function openChat() {
    setBusy(true);
    setFailed(false);
    try {
      const thread = await chatApi.createDirect(member.id);
      navigate("/chats/" + encodeURIComponent(thread.id));
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={actionClass}
        aria-label={chatLabel}
        title={chatLabel}
        disabled={busy}
        onClick={openChat}
      >
        {busy ? <Spinner aria-hidden /> : content}
      </button>
      {failed && (
        <p role="alert" className="basis-full text-sm text-cuw-red-text">
          {t.common.requestError}
        </p>
      )}
    </>
  );
}

export function MemberList({
  items,
  actions,
  showCohort = false,
}: {
  items: DirectoryMember[];
  actions?: (member: DirectoryMember) => ReactNode;
  showCohort?: boolean;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const details = useMemberDetails();
  if (items.length === 0) {
    return (
      <p role="status" className="py-6 text-center text-cuw-secondary">
        {copy.noMembers}
      </p>
    );
  }

  return (
    <ul className="divide-y divide-cuw-line">
      {items.map((member) => (
        <li
          key={member.id}
          className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 py-3.5 sm:gap-x-5"
        >
          <Link
            to={"/members/" + encodeURIComponent(member.id)}
            className={cn(
              "group flex min-w-0 flex-1 items-center gap-3 [overflow-wrap:anywhere]",
              actions && "basis-44",
            )}
          >
            <PersonAvatar
              name={member.displayName}
              src={member.avatarUrl}
              className="size-12 text-base sm:size-14 sm:text-lg"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="text-[17px] font-semibold text-cuw-navy group-hover:underline">
                  {member.displayName}
                </span>
                {showCohort && member.cohortLabel && (
                  <span className="text-sm text-cuw-secondary">
                    {socialCopy[language].cohort}{" "}
                    {Number(member.cohortLabel) || member.cohortLabel}
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[15px] leading-[1.45] text-cuw-secondary">
                {[details(member).position, member.organization]
                  .filter(Boolean)
                  .join(" · ")}
              </p>
            </div>
            {!actions && !member.canMessage && (
              <ChevronRight
                aria-hidden
                className="size-5 shrink-0 text-cuw-secondary"
              />
            )}
          </Link>
          {actions
            ? actions(member)
            : member.canMessage && <MemberChatAction member={member} />}
        </li>
      ))}
    </ul>
  );
}
