import { careRoomReference } from "../lib/careRoom";
import { BellOff, Pin } from "lucide-react";
import type { ChatThread } from "@/api/portal";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import { inboxTime } from "@/shared/inboxModel";
import { cn } from "@/lib/utils";
import { ChatAvatar } from "./ChatAvatar";
import type { ReactNode } from "react";

// Home supplies its own privacy-safe preview. Never derive the body from the
// last message here as this row also appears outside the signed-in inbox.
export function ConversationPreview({
  thread,
  children,
  inbox = false,
  contact = false,
}: {
  thread: ChatThread;
  children: ReactNode;
  inbox?: boolean;
  contact?: boolean;
}) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const latest = !contact && thread.lastMessage;
  const reference = inbox && careRoomReference(thread, language);
  const unread = thread.unread > 0;
  const count = unread && (
    <span
      className={cn(
        "inline-flex h-[21px] min-w-[21px] shrink-0 items-center justify-center rounded-full px-1.5 text-[13px] font-semibold tabular-nums text-white",
        contact && "absolute -right-1.5 -top-1.5 ring-2 ring-white",
        thread.muted ? "bg-cuw-secondary" : "bg-[var(--unread-bg,#2261ca)]",
      )}
    >
      <span className="sr-only">
        {communityCopy[language].unreadMessages.replace(
          "{count}",
          String(thread.unread),
        )}
      </span>
      <span aria-hidden>{thread.unread > 99 ? "99+" : thread.unread}</span>
    </span>
  );
  return (
    <>
      <span className="relative shrink-0">
        <ChatAvatar
          thread={thread}
          className="size-[52px] max-[359px]:size-12"
        />
        {contact && count}
        {inbox && thread.pinned && (
          <span className="absolute -right-0.5 -bottom-0.5 grid size-5 place-items-center rounded-full border-2 border-white bg-cuw-blue text-white">
            <Pin
              aria-label={t.chat.pinnedLabel}
              className="size-3 rotate-45 fill-current"
            />
          </span>
        )}
      </span>
      <span className="flex flex-col flex-1 min-w-0 justify-center gap-0.5">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            dir="auto"
            className={cn(
              "min-w-0 text-[17px] leading-[24px] font-semibold text-cuw-navy",
              contact || (inbox && thread.kind === "concierge")
                ? "line-clamp-2 [overflow-wrap:anywhere]"
                : "truncate",
            )}
          >
            {roomTitle(thread, language)}
          </span>
          {thread.muted && (
            <BellOff
              aria-label={copy.muted}
              className="size-4 shrink-0 text-cuw-secondary"
            />
          )}
          {latest && (
            <time
              dateTime={latest.createdAt}
              className="ml-auto shrink-0 text-[13px] tabular-nums text-cuw-secondary"
            >
              {inboxTime(latest.createdAt, language, copy.yesterday)}
            </time>
          )}
        </span>
        {reference && (
          <span className="text-[14px] font-medium tabular-nums text-cuw-blue">
            {reference}
          </span>
        )}
        <span
          className={cn(
            "flex min-w-0 items-center gap-2",
            inbox && "inbox-preview",
          )}
        >
          <span
            dir="auto"
            className={cn(
              "min-w-0 flex-1 text-[15px] leading-6",
              !contact && "truncate",
              !contact && unread ? "text-cuw-ink" : "text-cuw-secondary",
            )}
          >
            {children}
          </span>
          {!contact && count}
        </span>
      </span>
    </>
  );
}
