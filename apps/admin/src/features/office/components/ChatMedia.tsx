import {
  ActionIcon,
  FileButton,
  Group,
  Loader,
  Modal,
  Popover,
  Text,
  Textarea,
  UnstyledButton,
} from "@mantine/core";
import {
  Check,
  Download,
  FileText,
  Film,
  ImagePlus,
  Paperclip,
  Play,
  Send,
  Sticker,
  X,
} from "lucide-react";
import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { stickers } from "@c2t/brand/stickers";
import {
  chatAccept,
  chatFileType,
  type OfficeAttachment,
} from "@c2t/types/office";
import {
  watchOfficePreview,
  saveOfficeFile,
  uploadOfficeMedia,
} from "@c2t/api-client/office";
import { toast } from "sonner";
import { useOffice } from "../lib/context";
import { Button, IconButton } from "./Controls";
import "./chat-media.css";

export type ChatParts = {
  text: string;
  file?: { uploadId: string };
  stickerId?: string;
};
const fileSize = (size: number) =>
  size < 1048576
    ? Math.max(1, Math.round(size / 1024)) + " KB"
    : (size / 1048576).toFixed(1) + " MB";
const getSticker = (id?: string) => stickers.find((item) => item.id === id);
const formats =
  "JPG, PNG, WebP, PDF, Word, Excel หรือ PowerPoint ไม่เกิน 20 MB · MP4, MOV หรือ WebM ไม่เกิน 50 MB";

function LocalPreview({ file }: { file: File }) {
  const [src, set] = useState("");
  const mime = chatFileType(file.name, file.size);
  useEffect(() => {
    if (!mime?.startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    set(url);
    return () => URL.revokeObjectURL(url);
  }, [file, mime]);
  return (
    <>
      {src ? (
        <img alt="ตัวอย่างรูปก่อนส่ง" src={src} />
      ) : mime?.startsWith("video/") ? (
        <Film size={24} />
      ) : (
        <FileText size={24} />
      )}
      <div>
        <Text size="sm" fw={500} truncate>
          {file.name}
        </Text>
        <Text size="xs" c="dimmed">
          {fileSize(file.size)}
        </Text>
      </div>
    </>
  );
}

type ComposerProps = {
  label: string;
  placeholder: string;
  value: string;
  onChange: (text: string) => void;
  onSend: (parts: ChatParts) => Promise<boolean>;
  onChoose?: () => void;
  disabled?: boolean;
  hasContext?: boolean;
  maxLength?: number;
  inputRef?: RefObject<HTMLTextAreaElement | null>;
  children?: ReactNode;
};

export function ChatComposer({
  label,
  placeholder,
  value,
  onChange,
  onSend,
  onChoose,
  disabled,
  hasContext,
  maxLength = 3000,
  inputRef,
  children,
}: ComposerProps) {
  const {
    d: { context },
    busy,
  } = useOffice();
  const local = useRef<HTMLTextAreaElement>(null);
  const input = inputRef ?? local;
  const [file, attach] = useState<File>();
  const [stickerId, select] = useState<string>();
  const [opened, open] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, fail] = useState("");
  const reset = useRef<() => void>(null);
  const resetPhoto = useRef<() => void>(null);
  const upload = useRef<
    { file: File; uploadId: string; at: number } | undefined
  >(undefined);
  const active = useRef<AbortController | null>(null);
  const locked = busy || sending;
  const sticker = getSticker(stickerId);
  const allowed =
    !locked && !disabled && !!(value.trim() || file || sticker || hasContext);
  useEffect(() => () => active.current?.abort(), []);
  const choose = (next?: File | null, id?: string) => {
    if (locked) return;
    reset.current?.();
    resetPhoto.current?.();
    if (next && !chatFileType(next.name, next.size)) {
      fail("ตรวจไฟล์อีกครั้ง · " + formats);
      return;
    }
    upload.current = undefined;
    fail("");
    open(false);
    select(id);
    attach(next ?? undefined);
    if (next || id) onChoose?.();
  };
  async function send() {
    if (!allowed || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setSending(true);
    fail("");
    try {
      if (
        file &&
        (upload.current?.file !== file ||
          Date.now() - upload.current.at > 3500000)
      ) {
        const { uploadId } = await uploadOfficeMedia(
          context,
          file,
          "chat",
          controller.signal,
        );
        if (controller.signal.aborted) return;
        upload.current = { file, uploadId, at: Date.now() };
      }
      const parts: ChatParts = {
        text: value.trim(),
        stickerId,
        file:
          file && upload.current
            ? { uploadId: upload.current.uploadId }
            : undefined,
      };
      const sent = await onSend(parts);
      if (controller.signal.aborted) return;
      if (!sent) {
        fail("ยังส่งไม่สำเร็จ ร่างยังอยู่ในช่องข้อความ");
        return;
      }
      upload.current = undefined;
      attach(undefined);
      select(undefined);
      if (!matchMedia("(pointer: coarse)").matches) input.current?.focus();
    } catch {
      if (!controller.signal.aborted)
        fail("ส่งไม่สำเร็จ ตรวจไฟล์หรือการเชื่อมต่อแล้วลองอีกครั้ง");
    } finally {
      active.current = null;
      if (!controller.signal.aborted) setSending(false);
    }
  }
  return (
    <div
      className="chat-composer"
      onDragOver={(event) => {
        if (event.dataTransfer.types.includes("Files")) event.preventDefault();
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return;
        event.preventDefault();
        if (event.dataTransfer.files.length > 1) {
          fail("แนบได้ครั้งละ 1 ไฟล์");
          return;
        }
        choose(event.dataTransfer.files[0]);
      }}
    >
      {error && (
        <Text px="xs" py={4} size="xs" role="alert" c="red">
          {error}
        </Text>
      )}
      {(file || sticker) && (
        <div className="chat-selection">
          {file ? (
            <LocalPreview
              key={file.name + "-" + file.lastModified}
              file={file}
            />
          ) : (
            sticker && <img src={sticker.src} alt={sticker.label} />
          )}
          <IconButton
            icon={X}
            title={file ? "เอาไฟล์ออก" : "นำสติกเกอร์ออก"}
            disabled={locked}
            onClick={() => choose()}
          />
        </div>
      )}
      <Textarea
        variant="unstyled"
        ref={input}
        aria-label={label}
        placeholder={placeholder}
        autosize
        minRows={1}
        maxRows={5}
        value={value}
        readOnly={locked}
        maxLength={maxLength}
        onChange={(event) => {
          fail("");
          onChange(event.currentTarget.value);
        }}
        onPaste={(event) => {
          const files = event.clipboardData.files;
          if (files.length) {
            event.preventDefault();
            if (files.length > 1) fail("แนบได้ครั้งละ 1 ไฟล์");
            else choose(files[0]);
          }
        }}
        onKeyDown={(event) => {
          if (
            event.key === "Enter" &&
            !event.shiftKey &&
            !event.nativeEvent.isComposing &&
            !event.repeat &&
            context.role !== "M" &&
            !matchMedia("(pointer: coarse)").matches
          ) {
            event.preventDefault();
            void send();
          }
        }}
      />
      <div className="chat-toolbar">
        <FileButton
          accept={chatAccept}
          resetRef={reset}
          inputProps={{ "aria-label": "เลือกไฟล์แนบ" }}
          onChange={(f) => {
            if (f) choose(f);
          }}
        >
          {(props) => (
            <IconButton
              {...props}
              icon={Paperclip}
              title="แนบไฟล์"
              disabled={locked}
            />
          )}
        </FileButton>
        <FileButton
          resetRef={resetPhoto}
          accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
          inputProps={{ "aria-label": "เลือกรูปหรือวิดีโอ" }}
          onChange={(f) => {
            if (f) choose(f);
          }}
        >
          {(props) => (
            <IconButton
              {...props}
              icon={ImagePlus}
              title="ส่งรูปหรือวิดีโอ"
              disabled={locked}
            />
          )}
        </FileButton>
        <Popover
          width="min(310px, calc(100vw - 24px))"
          position="top"
          shadow="md"
          opened={opened}
          onChange={open}
          returnFocus
          trapFocus
          withinPortal
        >
          <Popover.Target>
            <ActionIcon
              aria-label="เลือกสติกเกอร์"
              title="เลือกสติกเกอร์"
              className="iconbtn"
              disabled={locked}
              onClick={() => open(!opened)}
            >
              <Sticker size={18} />
            </ActionIcon>
          </Popover.Target>
          <Popover.Dropdown p="xs" aria-label="สติกเกอร์ C2T">
            <div className="chat-stickers">
              {stickers.map((s) => (
                <UnstyledButton
                  type="button"
                  key={s.id}
                  aria-label={s.label}
                  title={s.label}
                  aria-pressed={stickerId === s.id}
                  onClick={() => choose(null, s.id)}
                >
                  <img src={s.src} alt="" />
                  {s.id === stickerId && <Check size={12} />}
                </UnstyledButton>
              ))}
            </div>
          </Popover.Dropdown>
        </Popover>
        {children}
        <ActionIcon
          className="chat-submit"
          variant="filled"
          color="dark"
          radius="xl"
          disabled={!allowed}
          aria-label={sending ? "กำลังส่ง" : error ? "ลองส่งอีกครั้ง" : "ส่ง"}
          title="ส่ง"
          loading={sending}
          onClick={() => void send()}
        >
          <Send size={17} />
        </ActionIcon>
      </div>
    </div>
  );
}

export function ChatMedia({
  file,
  stickerId,
}: {
  file?: OfficeAttachment;
  stickerId?: string;
}) {
  const sticker = getSticker(stickerId);
  if (sticker)
    return (
      <img
        className="chat-sticker"
        src={sticker.src}
        alt={"สติกเกอร์ " + sticker.label}
      />
    );
  if (!file) return null;
  return <MessageFile key={file.id} file={file} />;
}

function MessageFile({ file }: { file: OfficeAttachment }) {
  const {
    d: { context },
  } = useOffice();
  const { cohort, grant, id: actor } = context;
  const { id, mime, name } = file;
  const image = ["image/jpeg", "image/webp", "image/png"].includes(mime);
  const video = mime.startsWith("video/");
  const anchor = useRef<HTMLDivElement>(null);
  const [opened, open] = useState(false);
  const [src, show] = useState("");
  const [broken, fail] = useState(false);
  const [saving, save] = useState(false);
  const load = image || (video && opened);
  useEffect(() => {
    const target = anchor.current;
    if (!target || !load) return;
    return watchOfficePreview(
      target,
      { cohort, grant },
      { id, mime },
      show,
      () => fail(true),
    );
  }, [actor, cohort, grant, id, mime, load]);
  async function download() {
    if (saving) return;
    save(true);
    try {
      await saveOfficeFile(context, file);
    } catch {
      toast.error("ดาวน์โหลดไม่ได้ กรุณาตรวจสิทธิ์และลองอีกครั้ง");
    } finally {
      save(false);
    }
  }
  const close = () => {
    open(false);
    if (video) show("");
  };
  return (
    <div className="chat-attachment" ref={anchor}>
      {image && !broken ? (
        <UnstyledButton
          type="button"
          aria-label={"ขยายรูป " + name}
          className="chat-image"
          disabled={!src}
          onClick={() => open(true)}
        >
          {src ? (
            <img src={src} alt={name} onError={() => fail(true)} />
          ) : (
            <Loader size="xs" />
          )}
        </UnstyledButton>
      ) : (
        <UnstyledButton
          type="button"
          className="chat-document"
          disabled={saving}
          onClick={() => (video && !broken ? open(true) : void download())}
        >
          {video && !broken ? <Play size={21} /> : <FileText size={21} />}
          <span>
            <b>{name}</b>
            <small>
              {broken ? "เปิดตัวอย่างไม่ได้ · " : video ? "เล่นวิดีโอ · " : ""}
              {fileSize(file.size)}
            </small>
          </span>
          {(!video || broken) && <Download size={16} />}
        </UnstyledButton>
      )}
      {(image || video) && (
        <Modal
          size="lg"
          title={name}
          opened={opened}
          onClose={close}
          closeButtonProps={{ "aria-label": "ปิดตัวอย่าง" }}
          centered
        >
          <div className="chat-viewer">
            {broken ? (
              <Text size="sm">เปิดตัวอย่างไม่ได้ กรุณาดาวน์โหลดไฟล์</Text>
            ) : !src ? (
              <Loader size="sm" />
            ) : video ? (
              <video
                src={src}
                controls
                playsInline
                onError={() => fail(true)}
              />
            ) : (
              <img src={src} alt={name} />
            )}
          </div>
          <Group justify="flex-end" mt="sm">
            <Button
              icon={Download}
              kind="primary"
              disabled={saving}
              onClick={() => void download()}
            >
              ดาวน์โหลด · {fileSize(file.size)}
            </Button>
          </Group>
        </Modal>
      )}
    </div>
  );
}
