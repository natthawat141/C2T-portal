import type { PhotoSelection } from "@/components/common/photoCrop";
import type {
  ChatAttachment,
  ChatMessage,
  SendChatMessageInput,
} from "@/api/portal";

export interface DraftAttachment {
  key: string;
  file: File;
  photoSelection?: PhotoSelection;
  state:
    | "uploading"
    | "failed"
    | "ready"
    | "emptyFile"
    | "oversizedFile"
    | "unsupportedFile";
  uploaded?: ChatAttachment;
}

export interface ChatDraft {
  text: string;
  attachment?: DraftAttachment;
  stickerId?: string;
  reply?: ChatMessage;
}

export interface OutgoingMessage {
  key: string;
  message: ChatMessage;
  input: SendChatMessageInput;
  state: "sending" | "failed" | "sent";
}

export type ChatEntry =
  OutgoingMessage | { key: string; message: ChatMessage; state: "sent" };

export const emptyDraft: ChatDraft = { text: "" };

export function getQuoteText(
  message: {
    text: string;
    attachment?: ChatAttachment;
    stickerId?: string;
    deletedAt?: string;
  },
  fallback: {
    quoteDeleted: string;
    quoteSticker: string;
    quoteAttachment: string;
  },
) {
  if (message.deletedAt) return fallback.quoteDeleted;
  return (
    message.text ||
    message.attachment?.name ||
    (message.stickerId ? fallback.quoteSticker : fallback.quoteAttachment)
  );
}

export function chatPath(id: string) {
  return `/chats/${encodeURIComponent(id)}`;
}

export function fileDetail(file: ChatAttachment, language: string) {
  const unit = file.size >= 1024 * 1024 ? "MB" : "KB";
  const size = new Intl.NumberFormat(language, {
    maximumFractionDigits: 1,
  }).format(Math.max(0.1, file.size / (unit === "MB" ? 1024 * 1024 : 1024)));
  return `${file.name.split(".").at(-1)?.toUpperCase()} · ${size} ${unit}`;
}
