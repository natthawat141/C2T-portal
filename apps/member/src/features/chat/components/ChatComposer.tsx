import { capabilities } from "@/api/capabilities";
import {
  useEffect,
  useState,
  useId,
  useRef,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import {
  SendHorizontal,
  Check,
  ChevronRight,
  Crop,
  FileText,
  Film,
  Image as ImageIcon,
  Paperclip,
  Sticker,
  X,
} from "lucide-react";
import { CHAT_ATTACHMENT_LIMIT_BYTES, type ChatMessage } from "@/api/portal";
import { PhotoCropDialog } from "@/components/common/PhotoCropDialog";
import {
  chatPhoto,
  cropTypes,
  type PhotoSelection,
} from "@/components/common/photoCrop";
import { stickers } from "@/assets/stickers";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";
import { ComposerPicker } from "./ComposerPicker";
import { fileDetail, getQuoteText, type ChatDraft } from "../state/chatDraft";

export interface ChatEdit {
  message: ChatMessage;
  text: string;
}

interface ChatComposerProps {
  limits?: { characters: number; attachment: string; note: string };
  draft: ChatDraft;
  editing: ChatEdit | null;
  savingEdit: boolean;
  onDraftText: (text: string) => void;
  onSetSticker: (stickerId?: string) => void;
  onPickAttachment: (file: File, selection?: PhotoSelection) => void;
  onRemoveAttachment: () => void;
  onRetryAttachment: () => void;
  onCancelReply: () => void;
  onChangeEdit: (text: string) => void;
  onCancelEdit: () => void;
  onSend: () => void;
}

export function ChatComposer({
  limits,
  draft,
  editing,
  savingEdit,
  onDraftText,
  onSetSticker,
  onPickAttachment,
  onRemoveAttachment,
  onRetryAttachment,
  onCancelReply,
  onChangeEdit,
  onCancelEdit,
  onSend,
}: ChatComposerProps) {
  const { language, t } = useI18n();
  const copy = memberChatCopy[language];
  const composing = useRef(false);
  const queued = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const attachmentButton = useRef<HTMLButtonElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const statusId = useId();
  const editId = editing?.message.id;
  const replyId = draft.reply?.id;
  const text = editing ? editing.text : draft.text;
  const trimmed = text.trim();
  const messageLimit = limits?.characters ?? 4000;
  const tooLong = Array.from(trimmed).length > messageLimit;
  const activeSticker = stickers.find((item) => item.id === draft.stickerId);
  const attachment = draft.attachment;
  const [selection, setSelection] = useState<PhotoSelection>();
  const uploadPending = attachment && attachment.state !== "ready";
  const hasContent = editing
    ? Boolean(trimmed)
    : Boolean(trimmed || draft.stickerId || attachment?.uploaded);
  const disabled =
    !!selection ||
    !hasContent ||
    tooLong ||
    (editing ? savingEdit : Boolean(uploadPending));

  useEffect(() => {
    queued.current = false;
  }, [draft, editing, savingEdit]);

  useEffect(() => {
    if (editId || replyId) editor.current?.focus();
  }, [editId, replyId]);

  function submit(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (disabled || composing.current || queued.current) return;
    queued.current = true;
    onSend();
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Escape" && editing) {
      event.preventDefault();
      onCancelEdit();
      return;
    }
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      composing.current
    )
      return;
    event.preventDefault();
    submit();
  }

  return (
    <form
      onSubmit={submit}
      className="chat-composer shrink-0 border-t border-cuw-line bg-white px-2.5 pt-2.5 max-[359px]:px-1 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-3"
    >
      {editing ? (
        <ComposerContext
          title={copy.editing}
          detail={editing.message.text}
          dismiss={copy.cancel}
          onDismiss={onCancelEdit}
        />
      ) : (
        <>
          {draft.reply && (
            <ComposerContext
              title={`${copy.replying} ${draft.reply.senderName || copy.speakerSelf}`}
              detail={getQuoteText(draft.reply, copy)}
              dismiss={copy.cancel}
              onDismiss={onCancelReply}
            />
          )}
          {(attachment || activeSticker) && (
            <div className="mb-2 flex flex-wrap items-center gap-2">
              {activeSticker && (
                <div className="flex items-center gap-1 rounded-xl border border-cuw-line bg-cuw-surface pl-2">
                  <img
                    src={activeSticker.src}
                    alt={activeSticker.label}
                    className="size-[min(12dvh,6rem)] rounded-xl object-contain"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-11 rounded-full"
                    aria-label={copy.removeSticker}
                    onClick={() => onSetSticker(undefined)}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              )}
              {attachment && (
                <div className="flex min-w-0 max-w-full items-center gap-2 rounded-xl border border-cuw-line bg-cuw-surface pl-2.5 text-sm text-cuw-navy">
                  {attachment.uploaded?.mimeType.startsWith("image/") ? (
                    <DraftPhoto key={attachment.key} file={attachment.file} />
                  ) : attachment.state === "uploading" ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <FileText aria-hidden="true" className="size-4 shrink-0" />
                  )}
                  <div className="min-w-0 py-1.5">
                    <p className="truncate" title={attachment.file.name}>
                      {attachment.file.name}
                    </p>
                    {attachment.uploaded && (
                      <p className="text-xs text-cuw-secondary">
                        {fileDetail(attachment.uploaded, language)}
                      </p>
                    )}
                    {attachment.state !== "ready" && (
                      <p
                        className={
                          attachment.state === "uploading"
                            ? "text-xs text-cuw-secondary"
                            : "text-sm text-cuw-red-text"
                        }
                        role="status"
                      >
                        {attachment.state === "failed"
                          ? copy.uploadError
                          : copy[attachment.state]}
                      </p>
                    )}
                  </div>
                  {attachment.photoSelection &&
                    attachment.state === "ready" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-11 rounded-full text-cuw-blue"
                        aria-label={t.photo.crop}
                        title={t.photo.crop}
                        onClick={() => setSelection(attachment.photoSelection)}
                      >
                        <Crop className="size-5" aria-hidden />
                      </Button>
                    )}
                  {attachment.state !== "ready" &&
                    attachment.state !== "uploading" && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="min-h-11 shrink-0 text-cuw-blue"
                        onClick={
                          attachment.state === "failed"
                            ? onRetryAttachment
                            : () => attachmentButton.current?.click()
                        }
                      >
                        {attachment.state === "failed"
                          ? copy.tryUpload
                          : copy.changeFile}
                      </Button>
                    )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    className="size-11 rounded-full"
                    aria-label={copy.removeAttachment}
                    onClick={onRemoveAttachment}
                  >
                    <X aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
      <div className="mx-auto flex max-w-[70rem] items-end gap-2 max-[359px]:gap-1 sm:gap-3">
        {capabilities.richChat && !editing && (
          <div className="shrink-0 pb-0.5">
            {selection && (
              <PhotoCropDialog
                selection={selection}
                onCancel={() => setSelection(undefined)}
                onApply={async (crop) => {
                  const file = await chatPhoto(crop);
                  if (!fileInput.current) return;
                  onPickAttachment(file, crop.selection);
                  setSelection(undefined);
                }}
              />
            )}
            <input
              ref={fileInput}
              hidden
              type="file"
              accept={
                limits?.attachment ?? ".png,.jpg,.jpeg,.gif,.webp,.pdf,.txt"
              }
              onChange={(event) => {
                const file = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (!file) return;
                if (
                  cropTypes.includes(file.type) &&
                  file.size > 0 &&
                  file.size <= CHAT_ATTACHMENT_LIMIT_BYTES &&
                  /\.(png|jpe?g|webp)$/i.test(file.name)
                ) {
                  setSelection({ source: file });
                } else onPickAttachment(file);
              }}
            />
            <ComposerPicker
              title={copy.attachment}
              description={limits?.note ?? copy.limit}
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  ref={attachmentButton}
                  title={copy.attachment}
                  aria-label={copy.attachment}
                  className="size-11 rounded-full bg-cuw-blue-soft text-cuw-blue motion-safe:active:scale-95"
                >
                  <Paperclip
                    aria-hidden="true"
                    strokeWidth={1.85}
                    className="size-6"
                  />
                </Button>
              }
            >
              {(close) => (
                <div className="grid gap-1">
                  {[
                    {
                      icon: ImageIcon,
                      name: copy.photos,
                      formats: limits
                        ? "PNG · JPEG · WebP"
                        : "PNG · JPEG · GIF · WebP",
                      accept: limits
                        ? "image/png,image/jpeg,image/webp"
                        : "image/png,image/jpeg,image/gif,image/webp",
                    },
                    ...(limits
                      ? [
                          {
                            icon: Film,
                            name: copy.videos,
                            formats: "MP4 · MOV · WebM",
                            accept:
                              "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm",
                          },
                        ]
                      : []),
                    {
                      icon: FileText,
                      name: copy.files,
                      formats: limits
                        ? "PDF · DOCX · XLSX · PPTX"
                        : "PDF · TXT",
                      accept: limits
                        ? ".pdf,.docx,.xlsx,.pptx"
                        : "application/pdf,text/plain,.pdf,.txt",
                    },
                  ].map(({ icon: Icon, name, formats, accept }) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => {
                        if (!fileInput.current) return;
                        fileInput.current.accept = accept;
                        fileInput.current.click();
                        close();
                      }}
                      className="flex min-h-[72px] w-full items-center gap-3 rounded-xl py-2 text-start text-base font-medium text-cuw-navy active:bg-cuw-surface lg:px-2 lg:hover:bg-cuw-surface"
                    >
                      <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-cuw-blue-soft text-cuw-blue">
                        <Icon className="size-6" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        {name}
                        <span className="block text-sm font-normal text-cuw-secondary">
                          {formats}
                        </span>
                      </span>
                      <ChevronRight
                        size={18}
                        className="shrink-0 text-cuw-secondary"
                        aria-hidden
                      />
                    </button>
                  ))}
                </div>
              )}
            </ComposerPicker>
          </div>
        )}
        <div className="chat-input-row flex min-w-0 flex-1 items-end rounded-[24px] border border-transparent bg-[#f0f4f9] pr-0.5 focus-within:border-cuw-blue focus-within:bg-white focus-within:ring-1 focus-within:ring-cuw-blue">
          <Textarea
            ref={editor}
            rows={1}
            dir="auto"
            enterKeyHint="send"
            aria-label={editing ? copy.editing : t.chat.composerPlaceholder}
            aria-describedby={tooLong ? statusId : undefined}
            aria-invalid={tooLong || undefined}
            placeholder={t.chat.composerPlaceholder}
            value={text}
            maxLength={messageLimit * 2}
            className="max-h-[min(8rem,30dvh)] min-h-[46px] min-w-0 flex-1 overflow-y-auto rounded-[24px] border-0 bg-transparent py-2.5 pr-1 pl-4 text-base leading-[26px] max-[359px]:pl-2.5 focus:bg-transparent focus:outline-none"
            onChange={(event) =>
              (editing ? onChangeEdit : onDraftText)(event.currentTarget.value)
            }
            onKeyDown={handleKey}
            onCompositionStart={() => {
              composing.current = true;
            }}
            onCompositionEnd={() => {
              composing.current = false;
            }}
          />
          {capabilities.richChat && !editing && (
            <ComposerPicker
              title={copy.stickers}
              description="ChinThai Essentials"
              trigger={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  title={copy.addSticker}
                  aria-label={copy.addSticker}
                  className="mb-px size-11 rounded-full text-cuw-blue hover:bg-cuw-blue-soft motion-safe:active:scale-95"
                >
                  <Sticker
                    aria-hidden="true"
                    strokeWidth={1.85}
                    className="size-6"
                  />
                </Button>
              }
            >
              {(close) => (
                <div className="grid grid-cols-4 gap-1.5 min-[560px]:max-lg:grid-cols-6">
                  {stickers.map((sticker) => (
                    <button
                      type="button"
                      key={sticker.id}
                      aria-label={sticker.label}
                      title={sticker.label}
                      aria-pressed={activeSticker?.id === sticker.id}
                      className="mx-auto aspect-square w-full min-w-0 max-w-24 overflow-hidden rounded-xl border border-transparent hover:bg-cuw-surface active:bg-cuw-blue-soft aria-pressed:border-cuw-blue motion-safe:transition-transform motion-safe:active:scale-95"
                      onClick={() => {
                        onSetSticker(sticker.id);
                        close();
                      }}
                    >
                      <img
                        src={sticker.src}
                        alt=""
                        className="size-full object-contain"
                      />
                    </button>
                  ))}
                </div>
              )}
            </ComposerPicker>
          )}
        </div>
        <Button
          type="submit"
          variant="ghost"
          disabled={disabled}
          aria-label={editing ? copy.saveEdit : t.chat.sendButton}
          onPointerDown={(e) => {
            if (document.activeElement === editor.current) e.preventDefault();
          }}
          className="size-12 rounded-full bg-cuw-blue px-0 text-base font-semibold text-white hover:bg-cuw-navy hover:text-white motion-safe:transition-transform motion-safe:enabled:active:scale-90 disabled:bg-cuw-blue-soft disabled:text-cuw-secondary disabled:opacity-100 sm:w-auto sm:min-w-12 sm:px-5"
        >
          {savingEdit ? (
            <Spinner aria-hidden="true" />
          ) : editing ? (
            <Check aria-hidden="true" className="size-6" />
          ) : (
            <SendHorizontal aria-hidden="true" className="size-[22px]" />
          )}
          <span className="hidden sm:inline">
            {editing ? copy.saveEdit : copy.send}
          </span>
        </Button>
      </div>
      {tooLong && (
        <p
          id={statusId}
          role="alert"
          className="mt-1.5 text-xs text-cuw-red-text"
        >
          {limits ? trimmed.length + " / " + messageLimit : copy.messageTooLong}
        </p>
      )}
    </form>
  );
}

function ComposerContext({
  title,
  detail,
  dismiss,
  onDismiss,
}: {
  title: string;
  detail: string;
  dismiss: string;
  onDismiss: () => void;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-l-2 border-cuw-blue bg-cuw-surface py-1.5 pr-1 pl-3">
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-cuw-blue">{title}</p>
        <p dir="auto" className="truncate text-sm leading-5 text-cuw-secondary">
          {detail}
        </p>
      </div>
      <Button
        type="button"
        aria-label={dismiss}
        onClick={onDismiss}
        variant="ghost"
        size="icon-sm"
        className="size-11 rounded-full"
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  );
}

function DraftPhoto({ file }: { file: File }) {
  const photo = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (photo.current) photo.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <img
      ref={photo}
      alt={file.name}
      className="my-1.5 size-16 shrink-0 rounded-lg object-contain"
    />
  );
}
