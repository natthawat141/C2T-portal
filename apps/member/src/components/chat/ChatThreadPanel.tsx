import type { PhotoSelection } from "@/components/common/photoCrop";
import { useAppearance } from "@/appearance/useAppearance";
import { careRoomReference } from "./careRoom";
import { previewText } from "./previewText";
import { ScheduleBack } from "@/pages/member/ScheduleLink";
import {
  Fragment,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowDown,
  ArrowUp,
  BellOff,
  LockKeyhole,
  Search,
  Ellipsis,
  UsersRound,
  X,
} from "lucide-react";
import { Link } from "react-router";
import {
  PortalApiError,
  type ChatMessagePage,
  chatApi,
  type ChatMessage,
  type ChatThread,
} from "@/api/portal";
import bridge from "@/assets/art/c2t-bridge.webp";
import { ChatAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import {
  chatPath,
  getQuoteText,
  type ChatDraft,
  type ChatEntry,
  type OutgoingMessage,
} from "./chatDraft";
import { ChatComposer, type ChatEdit } from "./ChatComposer";
import { ChatMessageRow } from "./ChatMessageRow";
import { ChatSettings, type SettingsView } from "./ChatSettings";
import { useChatRefresh } from "./useChatRefresh";

interface ChatThreadPanelProps {
  thread: ChatThread;
  conciergeId?: string;
  draft: ChatDraft;
  outgoing: OutgoingMessage[];
  onDraft: (patch: Partial<ChatDraft>) => void;
  onAttachment: (file: File, selection?: PhotoSelection) => void;
  onRead: (id: string) => void;
  onSend: () => void;
  onRetry: (outgoing: OutgoingMessage) => void;
  onUpdate: (thread: ChatThread) => void;
  onMetadata: () => void;
}

type MessageHistory =
  { status: "loading" | "error" } | ({ status: "ready" } & ChatMessagePage);

const pendingHistory: MessageHistory = { status: "loading" };

function mergeById(previous: ChatMessage[], updates: ChatMessage[]) {
  const map = new Map(previous.map((item) => [item.id, item]));
  for (const item of updates) map.set(item.id, item);
  return [...map.values()];
}

function mergeMessages(history: ChatMessage[], outgoing: OutgoingMessage[]) {
  const messages = new Map<string, ChatEntry>();
  for (const message of history) {
    const key = message.clientMessageId ?? message.id;
    messages.set(key, { message, key, state: "sent" });
  }
  for (const entry of outgoing) {
    if (!messages.has(entry.key)) messages.set(entry.key, entry);
  }
  return [...messages.values()].sort(
    (left, right) =>
      Date.parse(left.message.createdAt) - Date.parse(right.message.createdAt),
  );
}

function sameGroup(a?: ChatEntry, b?: ChatEntry) {
  if (!a || !b || a.state !== "sent" || b.state !== "sent") return false;
  const left = a.message;
  const right = b.message;
  return (
    left.sender !== "system" &&
    left.sender === right.sender &&
    (left.sender === "member" ||
      (left.authorId === right.authorId &&
        left.senderName === right.senderName)) &&
    !left.deletedAt &&
    !right.deletedAt &&
    Date.parse(right.createdAt) - Date.parse(left.createdAt) < 5 * 60_000 &&
    new Date(left.createdAt).toDateString() ===
      new Date(right.createdAt).toDateString()
  );
}

function formatDate(
  marker: string,
  language: string,
  labels: { today: string; yesterday: string },
) {
  const previous = new Date();
  previous.setDate(previous.getDate() - 1);
  if (marker === new Date().toDateString()) return labels.today;
  if (marker === previous.toDateString()) return labels.yesterday;
  return new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(
    new Date(marker),
  );
}

export function ChatThreadPanel({
  thread,
  conciergeId,
  draft,
  outgoing,
  onDraft,
  onAttachment,
  onRead,
  onSend,
  onRetry,
  onUpdate,
  onMetadata,
}: ChatThreadPanelProps) {
  const { language, t } = useI18n();
  const modern = useAppearance() === "modern";
  const copy = memberChatCopy[language];
  const [history, setHistory] = useState<MessageHistory>(pendingHistory);
  const [request, setRequest] = useState(0);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [earlierError, setEarlierError] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [settingsOpen, setSettingsOpen] = useState<SettingsView>();
  const [editing, setEditing] = useState<ChatEdit | null>(null);
  const [deleting, setDeleting] = useState<ChatMessage | null>(null);
  const [localDelete, setLocalDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<"failed" | "unavailable">();
  const [actionError, setActionError] = useState(false);
  const [working, setWorking] = useState<ReadonlySet<string>>(new Set());
  const workingRef = useRef(new Set<string>());
  const title = useRef<HTMLHeadingElement>(null);
  const searchInput = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const olderRequest = useRef<AbortController | null>(null);
  const originalScroll = useRef<{ height: number; top: number } | null>(null);
  const stickToBottom = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const historyEpoch = useRef(0);
  // Apply the caller's redactions to older pages and optimistic copies, including quotes.
  const hidden = new Set(history.status === "ready" ? history.hiddenIds : []);
  const recalled = new Set(
    history.status === "ready" ? history.recalledIds : [],
  );
  const messages = mergeMessages(
    history.status === "ready" ? history.items : [],
    history.status === "ready" ? outgoing : [],
  )
    .filter(({ message }) => !hidden.has(message.id))
    .map((entry) => {
      const { message } = entry;
      if (recalled.has(message.id) && !message.deletedAt)
        return {
          ...entry,
          message: {
            ...message,
            text: "",
            deletedAt: message.createdAt,
            attachment: undefined,
            stickerId: undefined,
            replyTo: undefined,
            reactions: undefined,
          },
        };
      const quote = message.replyTo;
      if (quote && (hidden.has(quote.id) || recalled.has(quote.id)))
        return { ...entry, message: { ...message, replyTo: undefined } };
      return entry;
    });
  const items = messages
    .filter((entry) => entry.state === "sent")
    .map((entry) => entry.message);
  const staleReply =
    draft.reply && (hidden.has(draft.reply.id) || recalled.has(draft.reply.id));
  useEffect(() => {
    if (staleReply) onDraft({ reply: undefined });
  }, [staleReply, onDraft]);
  const head = messages[messages.length - 1]?.message;
  const term = search.trim().toLowerCase();
  const visibleMessages = term
    ? messages.filter(
        ({ message }) =>
          !message.deletedAt &&
          [
            getQuoteText(message, copy),
            message.senderName,
            message.sender === "participant" ? thread.nickname : undefined,
            message.attachment?.name,
            message.stickerId,
          ].some((value) => value?.toLowerCase().includes(term)),
      )
    : messages;
  const searchVisible = searchOpen && history.status === "ready";

  const loadLatest = useCallback(
    async (signal: AbortSignal) => {
      const version = historyEpoch.current;
      try {
        const result = await chatApi.listMessages(thread.id, undefined, signal);
        if (signal.aborted || version !== historyEpoch.current) return;
        setHistory((previous) =>
          previous.status === "ready" && previous.items.length
            ? {
                status: "ready",
                ...result,
                items: mergeById(previous.items, result.items),
                nextCursor: previous.nextCursor,
              }
            : { status: "ready", ...result },
        );
      } catch {
        if (!signal.aborted) {
          setHistory((previous) =>
            previous.status === "ready" ? previous : { status: "error" },
          );
        }
      }
    },
    [thread.id],
  );
  useChatRefresh(loadLatest, request);

  useEffect(() => {
    title.current?.focus({ preventScroll: true });
    return () => olderRequest.current?.abort();
  }, [thread.id]);

  useEffect(() => {
    if (searchVisible) searchInput.current?.focus();
  }, [searchVisible]);

  useEffect(() => {
    if (
      history.status === "ready" &&
      thread.unread > 0 &&
      document.visibilityState === "visible" &&
      head &&
      (!thread.lastMessage ||
        Date.parse(head.createdAt) >= Date.parse(thread.lastMessage.createdAt))
    )
      onRead(thread.id);
  }, [
    history.status,
    head,
    onRead,
    thread.id,
    thread.lastMessage,
    thread.unread,
  ]);

  useLayoutEffect(() => {
    const scroller = scrollArea.current;
    if (!scroller) return;
    const original = originalScroll.current;
    if (original) {
      scroller.scrollTop =
        original.top + (scroller.scrollHeight - original.height);
      originalScroll.current = null;
    } else if (!term && stickToBottom.current) {
      scroller.scrollTop = scroller.scrollHeight;
    }
  }, [history, outgoing, term]);

  useLayoutEffect(() => {
    const scroller = scrollArea.current;
    if (!scroller || term) return;
    const resize = new ResizeObserver(() => {
      if (stickToBottom.current) scroller.scrollTop = scroller.scrollHeight;
    });
    resize.observe(scroller);
    const log = scroller.querySelector("ol");
    if (log) resize.observe(log);
    return () => resize.disconnect();
  }, [term]);

  function loadEarlier() {
    if (
      history.status !== "ready" ||
      !history.nextCursor ||
      olderRequest.current
    )
      return;
    const controller = new AbortController();
    olderRequest.current = controller;
    setLoadingEarlier(true);
    setEarlierError(false);
    void chatApi
      .listMessages(thread.id, history.nextCursor, controller.signal)
      .then(
        (result) => {
          if (controller.signal.aborted) return;
          const scroller = scrollArea.current;
          if (scroller)
            originalScroll.current = {
              top: scroller.scrollTop,
              height: scroller.scrollHeight,
            };
          setHistory((current) =>
            current.status === "ready"
              ? {
                  ...current,
                  items: mergeById(result.items, current.items),
                  nextCursor: result.nextCursor,
                }
              : current,
          );
        },
        () => {
          if (!controller.signal.aborted) setEarlierError(true);
        },
      )
      .finally(() => {
        if (olderRequest.current === controller) olderRequest.current = null;
        if (!controller.signal.aborted) setLoadingEarlier(false);
      });
  }

  // Search and the media panel cover the full thread, even when older pages
  // have not been opened yet. Stop on an error so retries stay explicit.
  const fetchEarlier = useEffectEvent(loadEarlier);
  const olderCursor = history.status === "ready" ? history.nextCursor : null;
  const needHistory = Boolean(term) || settingsOpen === "sharedFiles";
  useEffect(() => {
    if (needHistory && olderCursor && !loadingEarlier && !earlierError)
      fetchEarlier();
  }, [needHistory, olderCursor, loadingEarlier, earlierError]);

  function closeSearch() {
    setSearchOpen(false);
    setSearch("");
    searchButton.current?.focus();
  }

  async function applyUpdate(
    messageId: string,
    operation: () => Promise<ChatMessage>,
  ) {
    if (workingRef.current.has(messageId)) return false;
    workingRef.current.add(messageId);
    setWorking(new Set(workingRef.current));
    setActionError(false);
    try {
      const response = await operation();
      historyEpoch.current += 1;
      setHistory((current) =>
        current.status === "ready"
          ? { ...current, items: mergeById(current.items, [response]) }
          : current,
      );
      onMetadata();
      return true;
    } catch {
      return false;
    } finally {
      workingRef.current.delete(messageId);
      setWorking(new Set(workingRef.current));
    }
  }

  async function reactTo(message: ChatMessage, emoji: string) {
    const active =
      message.reactions?.some((item) => item.emoji === emoji && item.reacted) ??
      false;
    const saved = await applyUpdate(message.id, () =>
      chatApi.setReaction(thread.id, message.id, emoji, !active),
    );
    if (!saved) setActionError(true);
  }

  async function submit() {
    if (!editing) {
      stickToBottom.current = true;
      if (term) closeSearch();
      onSend();
      return;
    }
    const { message, text } = editing;
    const saved = await applyUpdate(message.id, () =>
      chatApi.editMessage(thread.id, message.id, text.trim()),
    );
    if (saved) setEditing(null);
    else setActionError(true);
  }

  async function confirmDeletion() {
    if (!deleting) return;
    const { id } = deleting;
    if (workingRef.current.has(id)) return;
    setDeleteError(undefined);
    workingRef.current.add(id);
    setWorking(new Set(workingRef.current));
    try {
      if (localDelete) await chatApi.hideMessage(thread.id, id);
      else await chatApi.deleteMessage(thread.id, id);
      historyEpoch.current++;
      setHistory((current) =>
        current.status !== "ready"
          ? current
          : localDelete
            ? { ...current, hiddenIds: [...(current.hiddenIds ?? []), id] }
            : { ...current, recalledIds: [...(current.recalledIds ?? []), id] },
      );
      onMetadata();
      setRequest((current) => current + 1);
    } catch (error) {
      setDeleteError(
        !localDelete &&
          error instanceof PortalApiError &&
          [403, 404, 409, 410, 422].includes(error.status)
          ? "unavailable"
          : "failed",
      );
      return;
    } finally {
      workingRef.current.delete(id);
      setWorking(new Set(workingRef.current));
    }
    if (draft.reply?.id === deleting.id) onDraft({ reply: undefined });
    if (editing?.message.id === deleting.id) setEditing(null);
    setDeleting(null);
  }

  const name = roomTitle(thread, language);
  const reference = careRoomReference(thread, language);
  const subtitle = thread.nickname
    ? thread.title
    : thread.participants
      ? copy.groupPeople + " · " + thread.participants.length
      : copy.kinds[thread.kind];
  const detail =
    thread.nickname || thread.participants
      ? subtitle
      : previewText(thread.description ?? "", language) || subtitle;

  return (
    <section
      aria-labelledby="chat-thread-title"
      className="chat-room flex min-h-0 min-w-0 flex-1 flex-col bg-[#eff4fa]"
    >
      <header className="flex min-h-16 shrink-0 items-center gap-1 border-b border-cuw-line bg-white px-1.5 py-2 sm:min-h-[72px] sm:gap-3 sm:px-6">
        <div className="lg:hidden">
          <ScheduleBack iconOnly fallback="/chats" label={t.chat.backToInbox} />
        </div>
        <ChatAvatar
          thread={thread}
          className="mr-1.5 size-11 max-[375px]:hidden sm:mr-0 sm:size-12"
        />
        <div className="min-w-0 flex-1">
          <h2
            id="chat-thread-title"
            ref={title}
            tabIndex={-1}
            dir="auto"
            className="line-clamp-2 text-[17px] font-semibold leading-6 text-cuw-navy [overflow-wrap:anywhere] focus:outline-none sm:line-clamp-1 sm:text-lg"
          >
            {name}
          </h2>
          {reference && (
            <p className="text-sm leading-5 text-cuw-blue tabular-nums">
              {reference}
            </p>
          )}
          {subtitle !== name && thread.kind !== "concierge" && (
            <p
              dir="auto"
              className="truncate text-sm leading-5 text-cuw-secondary sm:hidden"
            >
              {subtitle}
            </p>
          )}
          {!reference && detail !== name && (
            <p
              dir="auto"
              className="hidden truncate text-sm leading-5 text-cuw-secondary sm:block"
            >
              {detail}
            </p>
          )}
        </div>
        {thread.muted && (
          <BellOff
            aria-label={copy.muted}
            className="size-4 shrink-0 text-cuw-secondary"
          />
        )}
        {(thread.kind === "cohort" || thread.kind === "subgroup") && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-full text-cuw-blue max-[420px]:hidden"
            aria-label={copy.groupPeople}
            title={copy.groupPeople}
            onClick={() => setSettingsOpen("groupPeople")}
          >
            <UsersRound className="size-[22px]" aria-hidden="true" />
          </Button>
        )}
        {history.status === "ready" && (
          <Button
            ref={searchButton}
            type="button"
            variant="ghost"
            size="icon"
            className="size-11 rounded-full text-cuw-blue"
            title={t.chat.searchInThreadButton}
            aria-label={t.chat.searchInThreadButton}
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          >
            {searchOpen ? (
              <X aria-hidden="true" className="size-[22px]" />
            ) : (
              <Search aria-hidden="true" className="size-[22px]" />
            )}
          </Button>
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-11 rounded-full text-cuw-blue"
          aria-label={copy.settings}
          title={copy.settings}
          onClick={() => setSettingsOpen("settings")}
        >
          <Ellipsis aria-hidden="true" className="size-6" />
        </Button>
      </header>

      {searchVisible && (
        <div className="shrink-0 border-b border-cuw-line bg-white px-4 py-2.5 sm:px-5">
          <Input
            ref={searchInput}
            type="search"
            dir="auto"
            aria-label={copy.searchLoaded}
            placeholder={copy.searchLoaded}
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") closeSearch();
            }}
            className="h-11 rounded-full bg-cuw-surface text-base"
          />
          {term && (
            <p role="status" className="mt-1.5 text-xs text-cuw-secondary">
              {visibleMessages.length} {t.chat.searchResultCount}
            </p>
          )}
        </div>
      )}

      <div className="chat-history relative isolate min-h-0 flex-1 overflow-hidden bg-[#eff4fa]">
        {!modern && (
          <img
            src={bridge}
            alt=""
            className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[60%] w-full object-cover object-bottom opacity-[0.18] mix-blend-multiply sm:object-contain"
          />
        )}
        <div
          ref={scrollArea}
          onScroll={(event) => {
            const scroller = event.currentTarget;
            if (!term) {
              stickToBottom.current =
                scroller.scrollHeight -
                  scroller.scrollTop -
                  scroller.clientHeight <
                72;
              setShowLatest(!stickToBottom.current);
            }
          }}
          role="log"
          aria-label={roomTitle(thread, language)}
          aria-busy={history.status === "loading"}
          className="h-full overflow-y-auto overscroll-contain px-3.5 py-4 sm:px-6 sm:py-5 lg:px-[4%]"
        >
          {history.status === "loading" && (
            <p
              role="status"
              className="flex items-center gap-2 text-sm text-cuw-secondary"
            >
              <Spinner aria-hidden="true" /> {copy.loadingMessages}
            </p>
          )}
          {history.status === "error" && (
            <div role="alert" className="space-y-3 text-sm text-cuw-secondary">
              <p>{copy.messageError}</p>
              <Button
                variant="outline"
                onClick={() => {
                  setHistory(pendingHistory);
                  setRequest((current) => current + 1);
                }}
              >
                {copy.retry}
              </Button>
            </div>
          )}
          {history.status === "ready" && history.nextCursor && (
            <div className="mb-3 flex flex-col items-center gap-2">
              <Button
                variant="outline"
                disabled={loadingEarlier}
                onClick={loadEarlier}
              >
                {loadingEarlier ? (
                  <Spinner aria-hidden="true" />
                ) : (
                  <ArrowUp aria-hidden="true" />
                )}{" "}
                {copy.loadEarlier}
              </Button>
              {earlierError && (
                <p role="alert" className="text-xs text-cuw-red-text">
                  {copy.earlierError}
                </p>
              )}
            </div>
          )}
          {history.status === "ready" &&
            !loadingEarlier &&
            !visibleMessages.length && (
              <div className="mx-auto max-w-sm space-y-3 py-9 text-center text-base text-cuw-secondary">
                {term ? (
                  copy.noResults
                ) : thread.kind === "concierge" && !thread.participant ? (
                  <>
                    <p>{copy.greeting}</p>
                    <Button
                      variant="outline"
                      onClick={() =>
                        onDraft({ text: draft.text || copy.hello })
                      }
                    >
                      {copy.greet}
                    </Button>
                  </>
                ) : (
                  copy.emptyRoom
                )}
              </div>
            )}
          <ol className="mx-auto max-w-[70rem]">
            {visibleMessages.map((entry, index) => {
              const marker = new Date(entry.message.createdAt).toDateString();
              const prior = visibleMessages[index - 1]?.message.createdAt;
              return (
                <Fragment key={entry.key}>
                  {(!prior || new Date(prior).toDateString() !== marker) && (
                    <li className="mt-6 flex items-center justify-center first:mt-0">
                      <span className="rounded-full bg-white/80 px-3.5 py-1 text-[13px] font-semibold text-cuw-secondary">
                        {formatDate(marker, language, copy)}
                      </span>
                    </li>
                  )}
                  <ChatMessageRow
                    thread={thread}
                    startGroup={
                      Boolean(term) ||
                      !sameGroup(visibleMessages[index - 1], entry)
                    }
                    endGroup={
                      Boolean(term) ||
                      !sameGroup(entry, visibleMessages[index + 1])
                    }
                    entry={entry}
                    readOnly={thread.readOnly}
                    working={working.has(entry.message.id)}
                    onReply={(message) => {
                      setEditing(null);
                      onDraft({ reply: message });
                    }}
                    onReact={(message, emoji) => void reactTo(message, emoji)}
                    onEdit={(message) =>
                      setEditing({ message, text: message.text })
                    }
                    onDelete={(message, local) => {
                      setLocalDelete(local);
                      setDeleteError(undefined);
                      setDeleting(message);
                    }}
                    onRetry={onRetry}
                  />
                </Fragment>
              );
            })}
          </ol>
        </div>
        {showLatest && !term && (
          <Button
            variant="outline"
            size="icon"
            className="absolute right-4 bottom-4 size-11 rounded-full shadow-md"
            aria-label={copy.latest}
            title={copy.latest}
            onClick={() => {
              const scroller = scrollArea.current;
              if (scroller) scroller.scrollTop = scroller.scrollHeight;
            }}
          >
            <ArrowDown aria-hidden="true" className="size-5" />
          </Button>
        )}
      </div>

      {actionError && (
        <p
          role="alert"
          className="border-t border-cuw-line bg-white px-4 py-2 text-xs text-cuw-red-text"
        >
          {copy.actionError}
        </p>
      )}
      {thread.readOnly ? (
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-cuw-line bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-5">
          <p className="flex items-center gap-2 text-sm text-cuw-secondary">
            <LockKeyhole aria-hidden="true" className="size-4" />{" "}
            {copy.readOnly}
          </p>
          {conciergeId && conciergeId !== thread.id && (
            <Button asChild variant="link" size="sm">
              <Link to={chatPath(conciergeId)}>{copy.talkToTeam}</Link>
            </Button>
          )}
        </footer>
      ) : (
        history.status === "ready" && (
          <ChatComposer
            draft={draft}
            editing={editing}
            savingEdit={Boolean(editing && working.has(editing.message.id))}
            onDraftText={(text) => onDraft({ text })}
            onSetSticker={(stickerId) => onDraft({ stickerId })}
            onPickAttachment={onAttachment}
            onRemoveAttachment={() => onDraft({ attachment: undefined })}
            onRetryAttachment={() => {
              if (draft.attachment)
                onAttachment(
                  draft.attachment.file,
                  draft.attachment.photoSelection,
                );
            }}
            onCancelReply={() => onDraft({ reply: undefined })}
            onChangeEdit={(text) =>
              setEditing((current) => current && { ...current, text })
            }
            onCancelEdit={() => setEditing(null)}
            onSend={() => void submit()}
          />
        )
      )}

      <ChatSettings
        view={settingsOpen}
        conciergeId={conciergeId}
        onSearch={() => {
          setSettingsOpen(undefined);
          setSearchOpen(true);
        }}
        earlier={history.status === "ready" && Boolean(history.nextCursor)}
        loading={loadingEarlier}
        loadEarlier={loadEarlier}
        earlierError={earlierError}
        thread={thread}
        messages={items}
        onView={setSettingsOpen}
        onUpdate={onUpdate}
      />
      <Dialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open && deleting && !working.has(deleting.id)) setDeleting(null);
        }}
      >
        <DialogContent className="rounded-2xl sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {localDelete ? copy.hideTitle : copy.deleteTitle}
            </DialogTitle>
            {deleting && (
              <p
                dir="auto"
                className="my-2 line-clamp-3 rounded-xl bg-cuw-surface p-3 text-base text-cuw-navy [overflow-wrap:anywhere]"
              >
                {getQuoteText(deleting, copy)}
              </p>
            )}
            <DialogDescription>
              {deleteError === "unavailable"
                ? copy.recallUnavailable
                : localDelete
                  ? copy.hideBody
                  : copy.deleteBody}
            </DialogDescription>
          </DialogHeader>
          {deleteError === "failed" && (
            <p role="alert" className="text-sm text-cuw-red-text">
              {localDelete ? copy.hideError : copy.deleteError}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={Boolean(deleting && working.has(deleting.id))}
              onClick={() => setDeleting(null)}
            >
              {copy.cancel}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={Boolean(deleting && working.has(deleting.id))}
              onClick={() => {
                if (deleteError === "unavailable") {
                  setLocalDelete(true);
                  setDeleteError(undefined);
                } else void confirmDeletion();
              }}
            >
              {deleteError === "unavailable"
                ? copy.hide
                : deleteError
                  ? copy.retry
                  : localDelete
                    ? copy.hideConfirm
                    : copy.recallConfirm}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
