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
  BellOff,
  CircleHelp,
  Ellipsis,
  SquarePen,
  Pin,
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
import art from "@/assets/art/c2t-bridge.webp";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { ChatPreferences } from "./ChatPreferences";
import { ChatAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useI18n } from "@/i18n";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import { cn } from "@/lib/utils";
import {
  chatPath,
  emptyDraft,
  getQuoteText,
  type ChatDraft,
  type OutgoingMessage,
} from "./chatDraft";
import { ChatThreadPanel } from "./ChatThreadPanel";
import { NewConversationDialog } from "./NewConversationDialog";
import { useChatRefresh } from "./useChatRefresh";

type InboxState =
  { status: "loading" | "error" } | { status: "ready"; threads: ChatThread[] };

interface MemberChatWorkspaceProps {
  onUnreadCountChange?: (count: number) => void;
}

type InboxFilter = "all" | "unread" | "groups" | "direct" | "announcements";
const filters: InboxFilter[] = [
  "all",
  "unread",
  "groups",
  "direct",
  "announcements",
];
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

function matchFilter(thread: ChatThread, filter: InboxFilter) {
  switch (filter) {
    case "all":
      return true;
    case "unread":
      return thread.unread > 0;
    case "groups":
      return thread.kind === "cohort" || thread.kind === "subgroup";
    case "direct":
      return thread.kind === "direct" || thread.kind === "concierge";
    case "announcements":
      return thread.kind === "announcement";
  }
}

function ChatInbox({
  inbox,
  selectedThreadId,
  drafts,
  retry,
  onNew,
  onUpdate,
}: {
  inbox: InboxState;
  selectedThreadId?: string;
  drafts: Record<string, ChatDraft>;
  retry: () => void;
  onNew: () => void;
  onUpdate: (thread: ChatThread) => void;
}) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<InboxFilter>("all");
  const term = query.trim().toLowerCase();
  const threads = inbox.status === "ready" ? inbox.threads : [];
  const [optionsId, setOptionsId] = useState<string>();
  const options = threads.find((room) => room.id === optionsId);
  const listed = threads
    .filter((thread) => matchFilter(thread, filter))
    .filter((thread) =>
      [
        thread.title,
        ...(thread.participants?.map((member) => member.displayName) ?? []),
        roomTitle(thread, language),
        thread.description,
        thread.lastMessage?.text,
        drafts[thread.id]?.text,
        drafts[thread.id]?.attachment?.file.name,
      ].some((value) => value?.toLowerCase().includes(term)),
    )
    .sort(
      (left, right) =>
        Number(right.pinned) - Number(left.pinned) ||
        (right.lastMessage ? Date.parse(right.lastMessage.createdAt) : 0) -
          (left.lastMessage ? Date.parse(left.lastMessage.createdAt) : 0),
    );

  return (
    <section
      className="flex min-h-0 min-w-0 flex-1 flex-col bg-white"
      aria-label={t.chat.listTitle}
    >
      <div className="shrink-0 border-b border-cuw-line px-4 pt-2 sm:px-5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h1 className="text-[1.625rem] font-semibold tracking-tight text-cuw-navy">
            {t.chat.mobileTitle}
          </h1>
          <div className="flex shrink-0 items-center gap-1.5">
            <Button
              asChild
              variant="ghost"
              size="icon"
              className="size-11 rounded-full text-cuw-blue"
            >
              <Link
                to="/support"
                title={copy.helpCenter}
                aria-label={copy.helpCenter}
              >
                <CircleHelp className="size-[23px]" aria-hidden="true" />
              </Link>
            </Button>
            <Button
              type="button"
              variant="ghost"
              aria-label={copy.newMessage}
              title={copy.newMessage}
              onClick={onNew}
              className="h-11 rounded-xl bg-cuw-blue-soft px-3 text-[15px] font-semibold text-cuw-blue shadow-none hover:bg-[#dfe9f6]"
            >
              <SquarePen className="size-[19px]" aria-hidden="true" />{" "}
              {copy.compose}
            </Button>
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
            placeholder={t.chat.searchThreadsPlaceholder}
            value={query}
            onChange={(event) => setQuery(event.currentTarget.value)}
            className="h-11 rounded-xl border-transparent bg-[#f0f3f8] pl-11 text-base"
          />
        </div>
        <div
          role="group"
          aria-label={copy.filterLabel}
          className="my-1 flex items-center gap-0.5 overflow-x-auto max-[359px]:-mx-1"
        >
          {filters.map((item) => (
            <button
              key={item}
              type="button"
              aria-label={copy[item]}
              title={copy[item]}
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
              className={cn(
                "relative isolate flex min-h-11 min-w-11 shrink-0 grow cursor-pointer items-center justify-center px-1 text-[15px] max-[370px]:text-sm font-medium whitespace-nowrap before:absolute before:inset-x-0 before:inset-y-1 before:-z-10 before:rounded-full focus-visible:-outline-offset-2",
                filter === item
                  ? "text-white before:bg-cuw-blue font-semibold"
                  : "text-cuw-secondary hover:before:bg-cuw-blue-soft",
              )}
            >
              {item === "announcements" ? copy.newsShort : copy[item]}
            </button>
          ))}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4">
        {inbox.status === "loading" && (
          <p
            role="status"
            className="flex items-center gap-2 px-5 pt-6 text-base text-cuw-secondary"
          >
            <Spinner aria-hidden="true" /> {copy.loadingInbox}
          </p>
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
            <li key={thread.id} className="relative">
              <ThreadLink
                thread={thread}
                draft={drafts[thread.id]}
                selected={thread.id === selectedThreadId}
              />
              <button
                type="button"
                className="absolute right-1 bottom-2 grid size-11 cursor-pointer place-items-center rounded-full text-cuw-secondary hover:bg-cuw-blue-soft hover:text-cuw-blue sm:right-2"
                onClick={() => setOptionsId(thread.id)}
                aria-label={copy.options + " · " + roomTitle(thread, language)}
                aria-haspopup="dialog"
              >
                <Ellipsis className="size-[22px]" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      </div>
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
          <Button
            type="button"
            className="min-h-12 rounded-xl text-base"
            onClick={() => setOptionsId(undefined)}
          >
            {copy.done}
          </Button>
        </ResponsiveOverlay>
      )}
    </section>
  );
}

function ThreadLink({
  thread,
  draft,
  selected,
}: {
  thread: ChatThread;
  draft?: ChatDraft;
  selected: boolean;
}) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const latest = thread.lastMessage;
  const timestamp = latest && new Date(latest.createdAt);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const time =
    timestamp &&
    (timestamp.toDateString() === today.toDateString()
      ? timestamp.toLocaleTimeString(language, {
          hour: "2-digit",
          minute: "2-digit",
          hourCycle: "h23",
        })
      : timestamp.toDateString() === yesterday.toDateString()
        ? copy.yesterday
        : timestamp.toLocaleDateString(language, {
            day: "numeric",
            month: "short",
          }));
  const draftPreview =
    !selected &&
    draft &&
    (draft.text.trim() ||
      draft.attachment?.file.name ||
      (draft.stickerId && copy.quoteSticker));
  const preview = latest
    ? latest.text || copy.deleted
    : thread.participants?.map((p) => p.displayName).join(", ") ||
      thread.description ||
      copy.kinds[thread.kind];
  const unread = thread.unread > 0;

  return (
    <Link
      to={chatPath(thread.id)}
      aria-current={selected ? "page" : undefined}
      className={cn(
        "relative flex min-h-[88px] items-center gap-3 px-3 max-[359px]:gap-2.5 transition-colors focus-visible:-outline-offset-2 sm:px-5",
        selected
          ? "bg-cuw-blue-soft shadow-[inset_3px_0_var(--brand-accent)]"
          : "hover:bg-cuw-surface active:bg-cuw-blue-soft",
      )}
    >
      <span className="relative shrink-0">
        <ChatAvatar thread={thread} className="max-[359px]:size-12" />
        {thread.pinned && (
          <span className="absolute -right-0.5 -bottom-0.5 grid size-[22px] place-items-center rounded-full border-2 border-white bg-[#e1ebf7] text-cuw-blue">
            <Pin
              aria-label={t.chat.pinnedLabel}
              className="size-3 rotate-45 fill-current"
            />
          </span>
        )}
      </span>
      <span className="flex min-h-[88px] min-w-0 flex-1 flex-col justify-center gap-1 border-b border-cuw-line/75 py-3">
        <span className="flex min-w-0 items-center gap-1.5">
          <span
            dir="auto"
            className={cn(
              "min-w-0 truncate text-[17px] leading-6 text-cuw-navy",
              unread ? "font-bold" : "font-semibold",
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
              className={cn(
                "ml-auto shrink-0 text-[13px] tabular-nums",
                unread ? "font-semibold text-cuw-blue" : "text-cuw-secondary",
              )}
            >
              {time}
            </time>
          )}
        </span>
        <span className="flex min-w-0 items-center gap-2 pr-9">
          <span
            dir="auto"
            className={cn(
              "min-w-0 flex-1 truncate text-[15px] leading-6",
              unread ? "font-medium text-cuw-ink" : "text-cuw-secondary",
            )}
          >
            {draftPreview ? (
              <>
                <span className="font-semibold text-cuw-red-text">
                  {copy.draft} ·{" "}
                </span>
                {draftPreview}
              </>
            ) : latest?.text === "Sent a sticker" ? (
              copy.quoteSticker
            ) : (
              preview
            )}
          </span>
          {unread && (
            <span
              aria-label={`${thread.unread} ${t.chat.unreadBadge}`}
              className="inline-flex h-[23px] min-w-[23px] shrink-0 items-center justify-center rounded-full bg-cuw-blue px-1.5 text-[13px] font-bold tabular-nums text-white"
            >
              {thread.unread}
            </span>
          )}
        </span>
      </span>
    </Link>
  );
}

function ChatOpening({ concierge }: { concierge?: ChatThread }) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  return (
    <section className="relative hidden min-w-0 items-center justify-center overflow-hidden bg-cuw-surface p-8 lg:flex">
      <img
        alt=""
        src={art}
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] w-full object-cover object-right opacity-40"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#f8fafc] via-[#f8fafc]/95 to-[#f8fafc]/35"
      />
      <div className="relative max-w-sm text-center">
        <h2 className="text-2xl font-semibold tracking-tight text-cuw-navy">
          {copy.openingTitle}
        </h2>
        <p className="mx-auto mt-3 max-w-[28ch] text-sm leading-6 text-cuw-secondary">
          {copy.openingBody}
        </p>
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
  const wide = useMediaQuery("(min-width: 1024px)");
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const [inbox, setInbox] = useState<InboxState>(pendingInbox);
  const [inboxRequest, setInboxRequest] = useState(0);
  const [drafts, setDrafts] = useState<Record<string, ChatDraft>>({});
  const [outbox, setOutbox] = useState<Record<string, OutgoingMessage[]>>({});
  const [newOpen, setNewOpen] = useState(false);
  const inboxEpoch = useRef(0);
  const pendingRead = useRef(new Set<string>());
  const pendingSend = useRef(new Set<string>());
  const focusedHeight = useVisualViewportHeight(Boolean(threadId));
  const threads = inbox.status === "ready" ? inbox.threads : [];
  const concierge = threads.find(
    (thread) => thread.kind === "concierge" && !thread.readOnly,
  );
  const defaultThread = wide ? (concierge ?? threads[0]) : undefined;
  const activeThread = threadId
    ? threads.find((thread) => thread.id === threadId)
    : defaultThread;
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

  const markThreadRead = useCallback((id: string) => {
    if (pendingRead.current.has(id)) return;
    pendingRead.current.add(id);
    void chatApi
      .markRead(id)
      .then(
        () => {
          inboxEpoch.current += 1;
          setInbox((current) =>
            current.status === "ready"
              ? {
                  status: "ready",
                  threads: current.threads.map((thread) =>
                    thread.id === id ? { ...thread, unread: 0 } : thread,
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

  function attachFile(id: string, file: File) {
    const key = crypto.randomUUID();
    const allowed =
      file.size > 0 &&
      file.size <= CHAT_ATTACHMENT_LIMIT_BYTES &&
      /\.(?:png|jpe?g|gif|webp|pdf|txt)$/i.test(file.name);
    changeDraft(id, {
      attachment: { key, file, state: allowed ? "uploading" : "failed" },
    });
    if (!allowed) return;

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
    setNewOpen(false);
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
            inbox={inbox}
            selectedThreadId={activeThread?.id}
            drafts={drafts}
            retry={retryInbox}
            onNew={() => setNewOpen(true)}
            onUpdate={updateThread}
          />
        </div>
        {activeThread ? (
          <ChatThreadPanel
            key={activeThread.id}
            thread={activeThread}
            conciergeId={concierge?.id}
            draft={drafts[activeThread.id] ?? emptyDraft}
            outgoing={outbox[activeThread.id] ?? []}
            onDraft={(patch) => changeDraft(activeThread.id, patch)}
            onAttachment={(file) => attachFile(activeThread.id, file)}
            onRead={markThreadRead}
            onSend={() => sendMessage(activeThread.id)}
            onRetry={(message) => dispatchMessage(activeThread.id, message)}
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
            {inbox.status === "loading" ? (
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
          <ChatOpening concierge={concierge} />
        )}
      </div>
      <NewConversationDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        onOpenConversation={openConversation}
      />
    </div>
  );
}
