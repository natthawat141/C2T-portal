import { useOpenDetail } from "./ScheduleScroll";
import { ScheduleBack, ScheduleLink } from "./ScheduleLink";
import { useMemberDetails } from "./useMemberDetails";
import { useState, type ReactNode } from "react";
import { ChevronRight, MessageCircle } from "lucide-react";

import type { DirectoryMember } from "@/api/community";
import skylineArt from "@/assets/art/sino-thai-skyline-hero.png";
import { chatApi } from "@/api/portal";
import { PersonAvatar } from "@/components/chat/ChatAvatar";
import { Spinner } from "@/components/ui/spinner";
import { cn } from "@/lib/utils";
import { useI18n } from "@/i18n";
import { socialCopy } from "@/i18n/social";
import { communityCopy } from "@/i18n/community";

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
      <ScheduleBack
        iconOnly
        fallback="/members"
        label={communityCopy[language].members}
      />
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
  const navigate = useOpenDetail();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const label = { en: "Chat", th: "แชต", zh: "聊天" }[language];
  const chatLabel =
    communityCopy[language].openChat + " · " + member.displayName;
  const actionClass =
    "inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-cuw-control bg-cuw-blue-soft px-3 font-medium text-cuw-blue hover:bg-[#dee8f6] sm:px-4";
  const content = (
    <>
      <MessageCircle
        aria-hidden
        size={19}
        className="hidden min-[380px]:block"
      />
      {label}
    </>
  );
  if (member.chatThreadId)
    return (
      <ScheduleLink
        className={actionClass}
        to={"/chats/" + encodeURIComponent(member.chatThreadId)}
        aria-label={chatLabel}
        title={chatLabel}
      >
        {content}
      </ScheduleLink>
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
          className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-2 py-3 sm:gap-x-5 sm:py-4"
        >
          <ScheduleLink
            to={"/members/" + encodeURIComponent(member.id)}
            className={cn(
              "group flex min-h-12 min-w-0 flex-1 items-center gap-2.5 [overflow-wrap:anywhere] sm:gap-4",
              actions && "basis-44",
            )}
          >
            <PersonAvatar
              name={member.displayName}
              src={member.avatarUrl}
              className="size-11 text-base min-[360px]:size-12 sm:size-14 sm:text-lg"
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
              {(member.position || member.organization) && (
                <p className="text-[15px] leading-relaxed text-cuw-secondary">
                  {[details(member).position, member.organization]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              )}
            </div>
            {!actions && !member.canMessage && (
              <ChevronRight
                aria-hidden
                className="size-5 shrink-0 text-cuw-secondary"
              />
            )}
          </ScheduleLink>
          {actions
            ? actions(member)
            : member.canMessage && <MemberChatAction member={member} />}
        </li>
      ))}
    </ul>
  );
}
