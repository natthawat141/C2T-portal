import type { PhotoSelection } from "@/components/common/photoCrop";
import { useAppearance } from "@/appearance/useAppearance";
import { Link as MobileLink } from "konsta/react";
import { useContext } from "react";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { isStaffRoom, careRoomReference } from "../lib/careRoom";
import { previewText } from "../lib/previewText";
import { ChatDraftContext } from "../state/chatDraftContext";
import { useMemberGroup, visibleRooms } from "@/state/useMemberGroup";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleHelp,
  MessageCirclePlus,
  MessagesSquare,
  SquarePen,
  Search,
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router";
import {
  chatApi,
  CHAT_ATTACHMENT_LIMIT_BYTES,
  type ChatAttachment,
  type ChatMessage,
  type ChatThread,
  type SendChatMessageInput,
} from "@/api/portal";
import { useMemberArt } from "@/appearance/useMemberArt";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AppButton } from "@/shared/ui/AppButton";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { ConversationPreview } from "../components/ConversationPreview";
import { InboxRow } from "../components/InboxRow";
import {
  filters,
  listConversations,
  type InboxFilter,
} from "@/shared/inboxModel";
import { ChatPreferences } from "../components/ChatPreferences";
import { ChatAvatar } from "../components/ChatAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";

import { useI18n } from "@/i18n";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import { cn } from "@/lib/utils";
import {
  chatPath,
  emptyDraft,
  getQuoteText,
  type ChatDraft,
  type OutgoingMessage,
} from "../state/chatDraft";
import { ChatThreadPanel } from "../components/ChatThreadPanel";
import { NewConversationDialog } from "../components/NewConversationDialog";
import { useChatRefresh } from "../hooks/useChatRefresh";

type InboxState =
  { status: "loading" | "error" } | { status: "ready"; threads: ChatThread[] };

interface MemberChatWorkspaceProps {
  onUnreadCountChange?: (count: number) => void;
}

const pendingInbox: InboxState = { status: "loading" };

function useVisualViewportHeight(active: boolean) {
  const [height, setHeight] = useState("100dvh");

  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    const sync = () =>
      setHeight(viewport.scale === 1 ? `${viewport.height}px` : "100dvh");
    sync();
    viewport.addEventListener("resize", sync);
    return () => viewport.removeEventListener("resize", sync);
  }, [active]);

  return height;
}

function ChatInbox({
  inbox,
  selectedThreadId,
  drafts,
  outbox,
  retry,
  onOpenConversation,
  onUpdate,
}: {
  inbox: InboxState;
  selectedThreadId?: string;
  drafts: Record<string, ChatDraft>;
  outbox: Record<string, OutgoingMessage[]>;
  retry: () => void;
  onOpenConversation: (thread: ChatThread) => void;
  onUpdate: (thread: ChatThread) => void;
}) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const modern = useAppearance() === "modern";
  const [newOpen, setNewOpen] = useState(false);
  const composeRef = useRef<HTMLButtonElement>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const term = query.trim();
  const threads = inbox.status === "ready" ? inbox.threads : [];
  const staff = threads.some(isStaffRoom);
  const canStart = threads.length > 0 && !staff;
  const visibleFilters = staff
    ? filters.filter((item) => item === "all" || item === "unread")
    : filters;
  const [optionsId, setOptionsId] = useState<string>();
  const options = threads.find((room) => room.id === optionsId);
  const listed = listConversations(
    threads,
    (thread) =>
      roomTitle(thread, language) + " " + careRoomReference(thread, language),
    filter,
    term,
    drafts,
  );

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-white"
      aria-label={t.chat.listTitle}
    >
      <div className="inbox-controls @container shrink-0 border-b border-cuw-line px-4 pt-[max(0.5rem,env(safe-area-inset-top))] sm:px-5">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
          <h1 className="text-[clamp(26px,1.75rem,34px)] font-semibold tracking-tight text-cuw-navy">
            {t.chat.mobileTitle}
          </h1>
          <div className="flex shrink-0 items-center gap-[4px]">
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-[44px] rounded-full text-cuw-blue"
            >
              <ScheduleLink
                to="/support"
                title={copy.helpCenter}
                aria-label={copy.helpCenter}
              >
                <CircleHelp className="size-[23px]" aria-hidden="true" />
              </ScheduleLink>
            </Button>
            {canStart && modern && (
              <MobileLink
                component="button"
                linkProps={{ type: "button" }}
                iconOnly
                aria-label={copy.newMessage}
                title={copy.newMessage}
                aria-haspopup="dialog"
                ref={composeRef}
                onClick={() => setNewOpen(true)}
                className="inbox-compose size-11 rounded-full"
              >
                <MessageCirclePlus size={25} aria-hidden="true" />
              </MobileLink>
            )}
            {canStart && !modern && (
              <Button
                type="button"
                variant="ghost"
                aria-label={copy.newMessage}
                title={copy.newMessage}
                ref={composeRef}
                onClick={() => setNewOpen(true)}
                className="inbox-compose min-h-[44px] rounded-full bg-cuw-blue-soft px-[12px] text-[15px] font-semibold text-cuw-blue shadow-none hover:bg-cuw-blue hover:text-white motion-safe:active:scale-95"
              >
                <SquarePen className="size-[19px]" aria-hidden="true" />{" "}
                {copy.compose}
              </Button>
            )}
          </div>
        </div>
        <div className="relative">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-cuw-secondary"
            strokeWidth={1.8}
          />
          <Input
            type="search"
            dir="auto"
            aria-label={t.chat.searchThreadsPlaceholder}
            placeholder={
              { th: "ค้นหาแชต", en: "Search chats", zh: "搜索会话" }[language]
            }
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className="h-11 rounded-full border-transparent bg-[#f0f3f8] pl-11 text-base"
          />
        </div>
        <div
          role="group"
          aria-label={copy.filterLabel}
          className="inbox-filters mt-1 -mx-1 flex flex-wrap items-center"
        >
          {visibleFilters.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={copy[item]}
              title={copy[item]}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
              className={cn(
                "relative flex min-h-[48px] min-w-[44px] flex-auto cursor-pointer items-center justify-center gap-1 px-1 text-[15px] font-medium whitespace-nowrap @max-[18rem]:basis-[32%] @max-[18rem]:text-[16px] transition-colors before:absolute before:inset-x-[20%] before:bottom-0 before:h-0.5 before:rounded-t-full focus-visible:-outline-offset-2 max-[370px]:text-[14px]",
                filter === item
                  ? "font-semibold text-cuw-blue before:bg-cuw-blue"
                  : "text-cuw-secondary hover:before:bg-cuw-blue-soft",
              )}
            >
              {item === "announcements" ? copy.newsShort : copy[item]}
            </button>
          ))}
        </div>
      </div>

      <div
        data-member-scroll=""
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"
      >
        {inbox.status === "loading" && (
          <LoadingPreview kind="chats" label={copy.loadingInbox} />
        )}
        {inbox.status === "error" && (
          <div
            role="alert"
            className="space-y-3 px-5 pt-6 text-base text-cuw-secondary"
          >
            <p>{copy.inboxError}</p>
            <Button variant="outline" onClick={retry}>
              {copy.retry}
            </Button>
          </div>
        )}
        {inbox.status === "ready" && !listed.length && (
          <p role="status" className="px-5 pt-6 text-base text-cuw-secondary">
            {!threads.length
              ? copy.emptyInbox
              : filter === "unread" && !term
                ? copy.unreadEmpty
                : t.chat.emptyThreadsTitle}
          </p>
        )}
        <ul>
          {listed.map((thread) => (
            <InboxRow
              key={thread.id}
              thread={thread}
              onOptions={() => setOptionsId(thread.id)}
              onUpdate={onUpdate}
            >
              <ThreadLink
                thread={thread}
                pending={outbox[thread.id]
                  ?.filter((entry) => entry.state !== "sent")
                  .at(-1)}
                draft={drafts[thread.id]}
                selected={thread.id === selectedThreadId}
              />
            </InboxRow>
          ))}
        </ul>
      </div>
      {canStart && (
        <NewConversationDialog
          open={newOpen}
          onOpenChange={setNewOpen}
          returnFocusRef={composeRef}
          onOpenConversation={(thread) => {
            setNewOpen(false);
            onOpenConversation(thread);
          }}
        />
      )}
      {options && (
        <ResponsiveOverlay
          open
          onOpenChange={(open) => {
            if (!open) setOptionsId(undefined);
          }}
          title={copy.options}
          description={copy.personal}
        >
          <div className="flex min-w-0 items-center gap-3">
            <ChatAvatar thread={options} className="size-12" />
            <div className="min-w-0 [overflow-wrap:anywhere]">
              <strong className="text-lg font-semibold text-cuw-navy">
                {roomTitle(options, language)}
              </strong>
              {options.nickname && (
                <p className="text-base text-cuw-secondary">{options.title}</p>
              )}
            </div>
          </div>
          <ChatPreferences thread={options} onUpdate={onUpdate} />
          <AppButton
            label={copy.done}
            onPress={() => setOptionsId(undefined)}
          />
        </ResponsiveOverlay>
      )}
    </section>
  );
}

function ThreadLink({
  thread,
  draft,
  pending,
  selected,
}: {
  thread: ChatThread;
  draft?: ChatDraft;
  pending?: OutgoingMessage;
  selected: boolean;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const latest = thread.lastMessage;

  const draftPreview =
    !selected &&
    draft &&
    (draft.text.trim() ||
      draft.attachment?.file.name ||
      (draft.stickerId && copy.quoteSticker));
  const preview = latest
    ? previewText(latest.text, language) || copy.deleted
    : thread.participants?.map((p) => p.displayName).join(", ") ||
      previewText(thread.description ?? "", language) ||
      copy.kinds[thread.kind];

  return (
    <Link
      to={chatPath(thread.id)}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "inbox-room relative flex min-h-[78px] py-2 items-center gap-3 px-4 max-[359px]:gap-2.5 max-[359px]:px-3 transition-colors focus-visible:-outline-offset-2 sm:px-5",
        selected
          ? "bg-cuw-blue-soft"
          : thread.pinned
            ? "bg-[var(--pinned-bg,#f7f9fc)]"
            : "",
      )}
    >
      <ConversationPreview thread={thread} inbox>
        {pending ? (
          <>
            <span
              className={cn(
                "font-semibold",
                pending.state === "failed"
                  ? "text-cuw-red-text"
                  : "text-cuw-secondary",
              )}
            >
              {pending.state === "failed" ? copy.failedLabel : copy.sending}{" "}
              ·{" "}
            </span>
            {getQuoteText(pending.message, copy)}
          </>
        ) : draftPreview ? (
          <>
            <span className="font-semibold text-cuw-red-text">
              {copy.draft} ·{" "}
            </span>
            {draftPreview}
          </>
        ) : (
          preview
        )}
      </ConversationPreview>
    </Link>
  );
}

function ChatOpening({
  concierge,
  staff,
}: {
  concierge?: ChatThread;
  staff: boolean;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const art = useMemberArt("bridge");
  return (
    <section className="relative hidden min-w-0 items-center justify-center overflow-hidden bg-cuw-surface p-8 lg:flex">
      {art && (
        <>
          <img
            alt=""
            {...art}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] w-full object-cover object-right opacity-40"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f8fafc] via-[#f8fafc]/95 to-[#f8fafc]/35"
          />
        </>
      )}
      <div className="relative max-w-sm text-center">
        {!art && (
          <MessagesSquare
            aria-hidden
            size={56}
            className="mx-auto mb-5 text-cuw-blue"
          />
        )}
        <h2 className="text-2xl font-semibold tracking-tight text-cuw-navy">
          {staff
            ? {
                th: "เลือกห้องเพื่อคุยกับสมาชิก",
                en: "Select a member to reply",
                zh: "选择会员进行回复",
              }[language]
            : copy.openingTitle}
        </h2>
        {staff ? (
          <Button asChild variant="outline" size="lg" className="mt-5">
            <ScheduleLink to="/support">{copy.helpCenter}</ScheduleLink>
          </Button>
        ) : (
          <p className="mx-auto mt-3 max-w-[28ch] text-sm leading-6 text-cuw-secondary">
            {copy.openingBody}
          </p>
        )}
        {concierge && (
          <Button asChild variant="outline" size="lg" className="mt-5">
            <Link to={chatPath(concierge.id)}>
              {copy.talkToTeam}{" "}
              <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
            </Link>
          </Button>
        )}
      </div>
    </section>
  );
}

export function MemberChatWorkspace({
  onUnreadCountChange,
}: MemberChatWorkspaceProps) {
  const { threadId } = useParams<{ threadId: string }>();
  const navigate = useNavigate();

  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const [inbox, setInbox] = useState<InboxState>(pendingInbox);
  const [inboxRequest, setInboxRequest] = useState(0);
  const composer = useContext(ChatDraftContext);
  if (!composer) throw new Error("Missing chat draft provider");
  const { drafts, setDrafts, outbox, setOutbox } = composer;
  const inboxEpoch = useRef(0);
  const pendingRead = useRef(new Set<string>());
  const pendingSend = useRef(new Set<string>());
  const focusedHeight = useVisualViewportHeight(Boolean(threadId));
  const membership = useMemberGroup();
  const threads =
    inbox.status === "ready"
      ? visibleRooms(inbox.threads, membership.group)
      : [];
  const concierge = threads.find(
    (thread) => thread.kind === "concierge" && !thread.readOnly,
  );
  // Opening or resizing the inbox never implies a choice to read a conversation.
  const staff = threads.some(isStaffRoom);

  const activeThread = threadId
    ? threads.find((thread) => thread.id === threadId)
    : undefined;
  const unreadCount = threads.reduce(
    (count, thread) => count + (thread.muted ? 0 : thread.unread),
    0,
  );

  const loadInbox = useCallback(async (signal: AbortSignal) => {
    const version = inboxEpoch.current;
    try {
      const loaded = await chatApi.listThreads(signal);
      if (!signal.aborted && version === inboxEpoch.current)
        setInbox({ status: "ready", threads: loaded });
    } catch {
      if (!signal.aborted)
        setInbox((previous) =>
          previous.status === "ready" ? previous : { status: "error" },
        );
    }
  }, []);
  useChatRefresh(loadInbox, inboxRequest);

  useEffect(() => {
    onUnreadCountChange?.(unreadCount);
  }, [onUnreadCountChange, unreadCount]);

  const markThreadRead = useCallback((id: string, through: string) => {
    if (pendingRead.current.has(id)) return;
    pendingRead.current.add(id);
    void chatApi
      .markRead(id, through)
      .then(
        () => {
          inboxEpoch.current += 1;
          setInbox((current) =>
            current.status === "ready"
              ? {
                  status: "ready",
                  threads: current.threads.map((thread) =>
                    thread.id === id && thread.lastMessage?.id === through
                      ? { ...thread, unread: 0, firstUnreadId: undefined }
                      : thread,
                  ),
                }
              : current,
          );
        },
        () => undefined,
      )
      .finally(() => pendingRead.current.delete(id));
  }, []);

  function updateThread(updated: ChatThread) {
    inboxEpoch.current += 1;
    setInbox((current) =>
      current.status === "ready"
        ? {
            status: "ready",
            threads: current.threads.some((thread) => thread.id === updated.id)
              ? current.threads.map((thread) =>
                  thread.id === updated.id ? updated : thread,
                )
              : [updated, ...current.threads],
          }
        : { status: "ready", threads: [updated] },
    );
  }

  function changeDraft(id: string, patch: Partial<ChatDraft>) {
    setDrafts((current) => ({
      ...current,
      [id]: { ...(current[id] ?? emptyDraft), ...patch },
    }));
  }

  function attachFile(id: string, file: File, photoSelection?: PhotoSelection) {
    const key = crypto.randomUUID();
    const state =
      file.size === 0
        ? "emptyFile"
        : file.size > CHAT_ATTACHMENT_LIMIT_BYTES
          ? "oversizedFile"
          : !/\.(?:png|jpe?g|gif|webp|pdf|txt)$/i.test(file.name)
            ? "unsupportedFile"
            : "uploading";
    changeDraft(id, { attachment: { key, file, state, photoSelection } });
    if (state !== "uploading") return;

    function settle(uploaded?: ChatAttachment) {
      setDrafts((current) => {
        const room = current[id];
        if (room?.attachment?.key !== key) return current;
        return {
          ...current,
          [id]: {
            ...room,
            attachment: {
              key,
              file,
              photoSelection,
              uploaded,
              state: uploaded ? "ready" : "failed",
            },
          },
        };
      });
    }
    void chatApi.uploadAttachment(id, file).then(
      (uploaded) => settle(uploaded),
      () => settle(),
    );
  }

  function dispatchMessage(id: string, outgoing: OutgoingMessage) {
    const { key } = outgoing;
    if (pendingSend.current.has(key)) return;
    pendingSend.current.add(key);

    function store(entry: OutgoingMessage) {
      setOutbox((current) => {
        const room = current[id] ?? [];
        // A poll may already have confirmed a request whose response was lost.
        if (entry.state !== "sending" && !room.some((item) => item.key === key))
          return current;
        return {
          ...current,
          [id]: room.some((item) => item.key === key)
            ? room.map((item) => (item.key === key ? entry : item))
            : [...room, entry],
        };
      });
    }

    store({ ...outgoing, state: "sending" });
    void chatApi
      .sendMessage(id, outgoing.input)
      .then(
        (sent) => {
          store({
            ...outgoing,
            message: { ...sent, clientMessageId: sent.clientMessageId ?? key },
            state: "sent",
          });
          inboxEpoch.current += 1;
          setInbox((current) =>
            current.status === "ready"
              ? {
                  status: "ready",
                  threads: current.threads.map((thread) => {
                    if (
                      thread.id !== id ||
                      (thread.lastMessage &&
                        Date.parse(thread.lastMessage.createdAt) >
                          Date.parse(sent.createdAt))
                    )
                      return thread;
                    return {
                      ...thread,
                      lastMessage: {
                        id: sent.id,
                        text: getQuoteText(sent, copy),
                        createdAt: sent.createdAt,
                      },
                    };
                  }),
                }
              : current,
          );
        },
        () => store({ ...outgoing, state: "failed" }),
      )
      .finally(() => pendingSend.current.delete(key));
  }

  function sendMessage(id: string) {
    const draft = drafts[id] ?? emptyDraft;
    const attachment = draft.attachment?.uploaded;
    const reply = draft.reply;
    const text = draft.text.trim();
    if (!text && !draft.stickerId && !attachment) return;
    const key = crypto.randomUUID();
    const input: SendChatMessageInput = {
      clientMessageId: key,
      text: text || undefined,
      stickerId: draft.stickerId,
      attachmentId: attachment?.id,
      replyToId: reply?.id,
    };
    const message: ChatMessage = {
      id: key,
      clientMessageId: key,
      sender: "member",
      senderName: "",
      text,
      stickerId: draft.stickerId,
      attachment,
      replyTo: reply && {
        id: reply.id,
        senderName: reply.senderName || copy.speakerSelf,
        text: getQuoteText(reply, copy),
      },
      createdAt: new Date().toISOString(),
    };
    setDrafts((current) => ({ ...current, [id]: emptyDraft }));
    dispatchMessage(id, { key, message, input, state: "sending" });
  }

  function openConversation(conversation: ChatThread) {
    updateThread(conversation);
    navigate(chatPath(conversation.id));
  }

  function retryInbox() {
    setInbox(pendingInbox);
    setInboxRequest((current) => current + 1);
  }

  return (
    <div
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden",
        threadId && "max-lg:h-[var(--cuw-chat-height)] max-lg:flex-none",
      )}
      style={{ "--cuw-chat-height": focusedHeight } as CSSProperties}
    >
      {threadId && <h1 className="sr-only lg:hidden">{t.chat.pageTitle}</h1>}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white lg:grid lg:grid-cols-[clamp(22.5rem,31%,28rem)_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)]">
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col lg:border-r lg:border-cuw-line",
            threadId && "max-lg:hidden",
          )}
        >
          <ChatInbox
            inbox={inbox.status === "ready" ? { ...inbox, threads } : inbox}
            selectedThreadId={activeThread?.id}
            drafts={drafts}
            outbox={outbox}
            retry={retryInbox}
            onOpenConversation={openConversation}
            onUpdate={updateThread}
          />
        </div>
        {activeThread ? (
          <ChatThreadPanel
            key={activeThread.id}
            thread={activeThread}
            conciergeId={staff ? undefined : concierge?.id}
            draft={drafts[activeThread.id] ?? emptyDraft}
            outgoing={outbox[activeThread.id] ?? []}
            onDraft={(patch) => changeDraft(activeThread.id, patch)}
            onAttachment={(file, selection) =>
              attachFile(activeThread.id, file, selection)
            }
            onRead={markThreadRead}
            onSend={() => sendMessage(activeThread.id)}
            onRetry={(message) => dispatchMessage(activeThread.id, message)}
            onRemoveOutgoing={(keys) => {
              setOutbox((current) => {
                const room = current[activeThread.id];
                if (!room?.some((entry) => keys.has(entry.key))) return current;
                return {
                  ...current,
                  [activeThread.id]: room.filter(
                    (entry) => !keys.has(entry.key),
                  ),
                };
              });
            }}
            onUpdate={updateThread}
            onMetadata={() => setInboxRequest((current) => current + 1)}
          />
        ) : threadId ? (
          <section className="min-h-0 min-w-0 flex-1 bg-white p-5 sm:p-6">
            <Button asChild variant="link" className="-ml-3 mb-3">
              <Link to="/chats">
                <ArrowLeft aria-hidden="true" data-icon="inline-start" />{" "}
                {t.chat.backToInbox}
              </Link>
            </Button>
            {!membership.result || inbox.status === "loading" ? (
              <p
                role="status"
                className="flex items-center gap-2 text-sm text-cuw-secondary"
              >
                <Spinner aria-hidden="true" /> {copy.loadingMessages}
              </p>
            ) : (
              <div className="space-y-3">
                <p role="alert" className="text-sm text-cuw-secondary">
                  {inbox.status === "error"
                    ? copy.inboxError
                    : copy.unavailableRoom}
                </p>
                {inbox.status === "error" && (
                  <Button variant="outline" onClick={retryInbox}>
                    {copy.retry}
                  </Button>
                )}
              </div>
            )}
          </section>
        ) : (
          <ChatOpening
            concierge={staff ? undefined : concierge}
            staff={staff}
          />
        )}
      </div>
    </div>
  );
}
