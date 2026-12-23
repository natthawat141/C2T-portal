import { careNotice } from "@c2t/types";
import { capabilities } from "@/api/capabilities";
import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  CornerUpLeft,
  Download,
  Ellipsis,
  FileText,
  Pencil,
  Trash2,
  Undo2,
  Languages,
} from "lucide-react";
import { toast } from "sonner";
import { useMessageMenu } from "../hooks/useMessageMenu";
import { ChatAvatar } from "./ChatAvatar";
import { PersonAvatar } from "@/components/common/PersonAvatar";
import {
  chatApi,
  type ChatAttachment,
  type ChatMessage,
  type ChatThread,
} from "@/api/portal";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Spinner } from "@/components/ui/spinner";
import { stickers } from "@/assets/stickers";
import { useI18n } from "@/i18n";
import { chatTranslation, memberChatCopy } from "@/i18n/memberChat";
import { cn } from "@/lib/utils";
import {
  fileDetail,
  getQuoteText,
  type ChatEntry,
  type OutgoingMessage,
} from "../state/chatDraft";

const clipboard = {
  th: {
    label: "คัดลอกข้อความ",
    success: "คัดลอกแล้ว",
    error: "คัดลอกข้อความไม่สำเร็จ",
  },
  en: {
    label: "Copy text",
    success: "Text copied",
    error: "Could not copy this message.",
  },
  zh: { label: "复制消息", success: "已复制", error: "无法复制此消息。" },
};

const reactions = ["👍", "❤️", "😂", "🙌", "🎉", "👏"];

interface ChatMessageRowProps {
  thread: ChatThread;
  startGroup: boolean;
  endGroup: boolean;
  entry: ChatEntry;
  match?: string;
  currentMatch?: boolean;
  readOnly: boolean;
  working: boolean;
  onReply: (message: ChatMessage) => void;
  onReact: (message: ChatMessage, emoji: string) => void;
  onEdit: (message: ChatMessage) => void;
  onDelete: (message: ChatMessage, local: boolean) => void;
  onRetry: (entry: OutgoingMessage) => void;
  onDiscard: (entry: OutgoingMessage) => void;
  onRestore?: (entry: OutgoingMessage) => void;
}

function highlight(text: string, term?: string) {
  if (!term) return text;
  const literal = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return text
    .split(new RegExp("(" + literal + ")", "giu"))
    .map((part, i) => (i % 2 ? <mark key={i}>{part}</mark> : part));
}

export function ChatMessageRow({
  thread,
  startGroup,
  endGroup,
  entry,
  match,
  currentMatch,
  readOnly,
  working,
  onReply,
  onReact,
  onEdit,
  onDelete,
  onRetry,
  onDiscard,
  onRestore,
}: ChatMessageRowProps) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const { message, state } = entry;
  const [translatedText, setTranslatedText] = useState<string>();
  const translated = translatedText === message.text;
  const translation = chatTranslation(message.text, language);
  const canTranslate = message.text && translation !== message.text;
  const mine = message.sender === "member";
  const canAct = state === "sent" && !readOnly && !message.deletedAt;
  const menu = useMessageMenu(canAct && !working);
  const focusComposer = useRef(false);
  const isGroup = thread.kind === "subgroup" || thread.kind === "cohort";
  const body = translated && translation ? translation : message.text;

  async function copyText() {
    try {
      await navigator.clipboard.writeText(body);
      toast.success(clipboard[language].success);
    } catch {
      toast.error(clipboard[language].error);
    }
  }

  const timestamp = new Date(message.createdAt);
  const time = new Intl.DateTimeFormat(language, {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(timestamp);
  const dateTime = new Intl.DateTimeFormat(language, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(timestamp);
  const sticker = stickers.find((item) => item.id === message.stickerId);
  const groupedReactions =
    message.reactions?.filter((item) => item.count > 0) ?? [];

  if (message.sender === "system" && thread.kind !== "announcement") {
    return (
      <li
        data-current-match={currentMatch || undefined}
        dir="auto"
        className="mt-4 text-center text-sm leading-5 text-cuw-secondary"
      >
        {highlight(
          careNotice(
            message.notice,
            message.senderName,
            language,
            message.text,
          ),
          match,
        )}
      </li>
    );
  }

  return (
    <li
      data-current-match={currentMatch || undefined}
      className={cn(
        "chat-message flex items-start gap-1 sm:gap-2",
        mine && "flex-row-reverse",
        startGroup ? "mt-4" : "mt-1",
      )}
    >
      {!mine && (
        <div
          className={cn(
            "mr-1 size-9 shrink-0 sm:size-10",
            !isGroup && "max-sm:hidden",
          )}
        >
          {startGroup &&
            (isGroup ? (
              <PersonAvatar
                name={message.senderName}
                className="size-full text-sm"
              />
            ) : (
              <ChatAvatar thread={thread} className="size-full text-sm" />
            ))}
        </div>
      )}
      <div
        className={cn(
          "min-w-0 max-w-[min(81%,62ch)]",
          isGroup && !mine && "max-w-[min(74%,calc(100%_-_88px),62ch)]",
          mine && "text-right",
        )}
      >
        {startGroup && !mine && isGroup && (
          <div
            dir="auto"
            className="mb-1 ml-1 text-sm font-semibold text-cuw-blue [overflow-wrap:anywhere]"
          >
            {highlight(message.senderName, match)}
          </div>
        )}
        <div
          className={cn(
            "chat-bubble-wrap relative w-fit max-w-full",
            mine && "ml-auto",
          )}
        >
          <div
            dir="auto"
            {...menu.handlers}
            className={cn(
              "message-bubble w-fit min-w-0 max-w-full rounded-[22px] px-4 py-2.5 text-start text-base leading-[1.52] text-cuw-navy shadow-[0_1px_2px_#172c480a]",
              mine ? "bg-cuw-blue text-white" : "bg-white",
              state === "failed" &&
                "bg-cuw-surface text-cuw-navy ring-1 ring-inset ring-cuw-red-text/40",
              canAct &&
                "[-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none",
              menu.open && "ring-2 ring-cuw-blue/35",
              startGroup && (mine ? "rounded-tr-[9px]" : "rounded-tl-[9px]"),
              message.deletedAt && "italic",
              sticker &&
                !message.text &&
                !message.replyTo &&
                !message.attachment &&
                "bg-transparent px-0 py-0 shadow-none",
            )}
          >
            {message.deletedAt ? (
              mine ? (
                copy.recalledSelf
              ) : (
                copy.deleted
              )
            ) : (
              <>
                {message.replyTo && (
                  <blockquote className="mb-2 truncate rounded-md border-l-2 border-cuw-blue bg-cuw-surface px-2.5 py-1.5 text-sm text-cuw-secondary">
                    <p
                      dir="auto"
                      className="truncate font-semibold text-cuw-blue"
                    >
                      {message.replyTo.senderName}
                    </p>
                    <p dir="auto" className="truncate">
                      {getQuoteText(message.replyTo, copy)}
                    </p>
                  </blockquote>
                )}
                {message.stickerId &&
                  (sticker ? (
                    <img
                      src={sticker.src}
                      alt={sticker.label}
                      draggable={false}
                      className={cn(
                        "size-28 max-w-full object-contain sm:size-32",
                        !message.text && !message.replyTo && !message.attachment
                          ? "mix-blend-multiply"
                          : "rounded-xl",
                      )}
                    />
                  ) : (
                    <p>{copy.stickerUnavailable}</p>
                  ))}
                {message.attachment && (
                  <ChatMessageAttachment
                    threadId={thread.id}
                    attachment={message.attachment}
                    match={match}
                    available={state === "sent"}
                  />
                )}
                {message.text && (
                  <p
                    dir="auto"
                    className={cn(
                      "whitespace-pre-wrap [overflow-wrap:anywhere]",
                      (message.stickerId || message.attachment) && "mt-2",
                    )}
                  >
                    {highlight(body, match)}
                  </p>
                )}
              </>
            )}
          </div>

          {canAct && (
            <DropdownMenu
              modal={false}
              open={menu.open}
              onOpenChange={menu.setOpen}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={working}
                  {...menu.trigger}
                  aria-label={copy.actions}
                  title={copy.actions}
                  className={cn(
                    "message-actions absolute top-0 h-full max-h-[40dvh] min-h-11 w-11 rounded-xl text-cuw-secondary hover:bg-transparent aria-expanded:bg-transparent",
                    mine ? "right-full" : "left-full",
                  )}
                >
                  <Ellipsis
                    aria-hidden="true"
                    fill="currentColor"
                    className="size-5"
                  />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align={mine ? "start" : "end"}
                sideOffset={8}
                collisionPadding={10}
                onCloseAutoFocus={(e) => {
                  if (focusComposer.current || !menu.keyboard.current)
                    e.preventDefault();
                  focusComposer.current = false;
                }}
                className="w-[min(19rem,calc(100vw-1.5rem))] min-w-[17rem] rounded-2xl p-1.5 shadow-lg [&>[role=menuitem]]:min-h-11 [&>[role=menuitem]]:text-base"
              >
                <p className="sr-only">{copy.selected}</p>
                <p dir="auto" className="sr-only">
                  {getQuoteText(message, copy)}
                </p>
                {capabilities.memberChat && (
                  <>
                    <div
                      className="flex items-center gap-0.5 px-1 py-1"
                      aria-label={copy.react}
                    >
                      {reactions.map((emoji) => (
                        <DropdownMenuItem
                          key={emoji}
                          aria-label={`${copy.react} ${emoji}`}
                          className={cn(
                            "min-h-11 flex-1 justify-center px-1 text-xl motion-safe:transition-transform motion-safe:active:scale-95",
                            groupedReactions.some(
                              (item) => item.emoji === emoji && item.reacted,
                            ) && "bg-cuw-blue-soft",
                          )}
                          onSelect={() => {
                            menu.setOpen(false);
                            onReact(message, emoji);
                          }}
                        >
                          {emoji}
                        </DropdownMenuItem>
                      ))}
                    </div>
                    <DropdownMenuSeparator />
                  </>
                )}
                <DropdownMenuItem
                  onSelect={() => {
                    focusComposer.current = true;
                    onReply(message);
                  }}
                >
                  <CornerUpLeft aria-hidden="true" />
                  {copy.reply}
                </DropdownMenuItem>
                {body && navigator.clipboard && (
                  <DropdownMenuItem onSelect={() => void copyText()}>
                    <Copy aria-hidden="true" />
                    {clipboard[language].label}
                  </DropdownMenuItem>
                )}
                {!mine && canTranslate && (
                  <DropdownMenuItem
                    onSelect={() =>
                      setTranslatedText(translated ? undefined : message.text)
                    }
                  >
                    <Languages aria-hidden="true" />
                    {translated
                      ? translation
                        ? copy.original
                        : copy.close
                      : copy.translate}
                  </DropdownMenuItem>
                )}
                {capabilities.memberChat && mine && (
                  <>
                    <DropdownMenuItem
                      onSelect={() => {
                        focusComposer.current = true;
                        onEdit(message);
                      }}
                    >
                      <Pencil aria-hidden="true" />
                      {copy.edit}
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      variant="destructive"
                      aria-label={copy.delete}
                      onSelect={() => onDelete(message, false)}
                    >
                      <Undo2 aria-hidden="true" />
                      <span>
                        {copy.delete}
                        <span className="block text-xs text-cuw-secondary">
                          {copy.recallHint}
                        </span>
                      </span>
                    </DropdownMenuItem>
                  </>
                )}
                {capabilities.memberChat && (
                  <DropdownMenuItem
                    variant="destructive"
                    aria-label={copy.hide}
                    onSelect={() => onDelete(message, true)}
                  >
                    <Trash2 aria-hidden="true" />
                    <span>
                      {copy.hide}
                      <span className="block text-xs text-cuw-secondary">
                        {copy.hideHint}
                      </span>
                    </span>
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
        {groupedReactions.length > 0 && !message.deletedAt && (
          <div
            className={cn("mt-1.5 flex flex-wrap gap-1", mine && "justify-end")}
          >
            {groupedReactions.map(({ emoji, count, reacted }) => (
              <button
                key={emoji}
                type="button"
                disabled={!capabilities.memberChat || !canAct || working}
                aria-pressed={reacted}
                aria-label={`${copy.react} ${emoji}, ${count}`}
                className={cn(
                  "min-h-11 rounded-full border px-2.5 text-sm tabular-nums text-cuw-navy motion-safe:transition-transform motion-safe:active:scale-95",
                  reacted
                    ? "border-cuw-blue/35 bg-cuw-blue-soft"
                    : "border-cuw-line bg-white",
                )}
                onClick={() => onReact(message, emoji)}
              >
                {emoji} {count}
              </button>
            ))}
          </div>
        )}

        {(endGroup ||
          message.editedAt ||
          (!mine && canTranslate && translation)) && (
          <div
            className={cn(
              "flex flex-wrap items-center gap-2.5 px-1 text-[13px] text-cuw-secondary",
              (mine || !translation) && "mt-1",
              mine && "justify-end",
            )}
          >
            {!message.deletedAt && !mine && canTranslate && translation && (
              <button
                type="button"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-cuw-blue hover:underline"
                onClick={() =>
                  setTranslatedText(translated ? undefined : message.text)
                }
              >
                <Languages aria-hidden="true" className="size-4" />
                {translated ? copy.original : copy.translate}
              </button>
            )}
            {message.editedAt && !message.deletedAt && (
              <span>{copy.edited}</span>
            )}
            {(endGroup || message.editedAt) && (
              <time title={dateTime} dateTime={message.createdAt}>
                {time}
              </time>
            )}
            {mine &&
              !message.deletedAt &&
              (state === "sent" ? (
                <Check
                  aria-label={t.chat.sentStatus}
                  className="size-4 text-cuw-blue"
                />
              ) : (
                <span
                  role="status"
                  className={cn(state === "failed" && "text-cuw-red-text")}
                >
                  {state === "failed" ? copy.sendFailed : copy.sending}
                </span>
              ))}
          </div>
        )}
        {translated && !translation && !message.deletedAt && !mine && (
          <p role="status" className="text-sm text-cuw-secondary">
            {copy.translationMissing}
          </p>
        )}
        {entry.state === "failed" && (
          <div className="mt-1 flex flex-wrap items-center justify-end gap-1">
            {onRestore &&
              !entry.input.attachmentId &&
              !entry.input.replyToId && (
                <Button
                  type="button"
                  variant="ghost"
                  className="min-h-11 text-cuw-blue"
                  onClick={() => onRestore(entry)}
                >
                  {copy.restore}
                </Button>
              )}
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={() => onRetry(entry)}
            >
              {copy.sendAgain}
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  className="size-11 text-cuw-secondary"
                  aria-label={copy.discardFailed}
                >
                  <Trash2 size={17} aria-hidden />
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{copy.discardFailed}</DialogTitle>
                  <DialogDescription>{copy.discardBody}</DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <DialogClose asChild>
                    <Button variant="outline" type="button">
                      {copy.cancel}
                    </Button>
                  </DialogClose>
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => onDiscard(entry)}
                  >
                    {copy.discardFailed}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        )}
      </div>
    </li>
  );
}

export function ChatMessageAttachment({
  threadId,
  attachment,
  available,
  showPreview = true,
  match,
}: {
  threadId: string;
  attachment: ChatAttachment;
  available: boolean;
  showPreview?: boolean;
  match?: string;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const [preview, setPreview] = useState<string>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);
  const isImage = attachment.mimeType.startsWith("image/");

  useEffect(() => {
    if (!available || !isImage || !showPreview) return;
    const controller = new AbortController();
    let uri: string | undefined;
    void chatApi
      .downloadAttachment(threadId, attachment.id, controller.signal)
      .then(
        (blob) => {
          if (controller.signal.aborted) return;
          uri = URL.createObjectURL(blob);
          setPreview(uri);
        },
        () => {
          if (!controller.signal.aborted) setError(true);
        },
      );
    return () => {
      controller.abort();
      if (uri) URL.revokeObjectURL(uri);
    };
  }, [attachment.id, available, isImage, showPreview, threadId]);

  async function download() {
    setPending(true);
    setError(false);
    try {
      const uri =
        preview ??
        URL.createObjectURL(
          await chatApi.downloadAttachment(threadId, attachment.id),
        );
      const link = document.createElement("a");
      link.href = uri;
      link.download = attachment.name;
      document.body.append(link);
      link.click();
      link.remove();
      if (!preview) window.setTimeout(() => URL.revokeObjectURL(uri), 1000);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="min-w-0">
      {preview && (
        <Dialog>
          <DialogTrigger asChild>
            <button
              type="button"
              className="mb-1.5 block max-w-full cursor-zoom-in rounded-lg"
            >
              <img
                src={preview}
                alt={attachment.name}
                className="max-h-64 max-w-full rounded-lg object-contain"
              />
            </button>
          </DialogTrigger>
          <DialogContent className="max-h-[90dvh] overflow-auto sm:max-w-[min(90vw,62rem)]">
            <DialogTitle className="truncate pr-10">
              {attachment.name}
            </DialogTitle>
            <DialogDescription>
              {fileDetail(attachment, language)}
            </DialogDescription>
            <img
              src={preview}
              alt={attachment.name}
              className="mx-auto max-h-[65dvh] max-w-full rounded-lg object-contain"
            />
            <Button
              type="button"
              variant="outline"
              disabled={pending}
              onClick={() => void download()}
            >
              <Download aria-hidden="true" />
              {copy.download}
            </Button>
          </DialogContent>
        </Dialog>
      )}
      <Button
        type="button"
        variant="ghost"
        disabled={!available || pending}
        title={attachment.name}
        aria-label={`${copy.download} ${attachment.name}`}
        onClick={() => void download()}
        className="h-auto max-w-full min-w-0 justify-start rounded-lg bg-cuw-surface px-2 py-2 text-left text-cuw-blue"
      >
        <FileText aria-hidden="true" className="shrink-0" />
        <span className="min-w-0">
          <span className="block truncate">
            {highlight(attachment.name, match)}
          </span>
          <span className="block text-xs font-normal text-cuw-secondary">
            {fileDetail(attachment, language)}
          </span>
        </span>
        {pending ? (
          <Spinner aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
      </Button>
      {error && (
        <p
          role="alert"
          className="mt-1 rounded bg-white px-1 text-sm text-cuw-red-text"
        >
          {copy.attachmentError}
        </p>
      )}
    </div>
  );
}
