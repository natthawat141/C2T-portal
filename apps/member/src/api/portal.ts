import type { CallbackTopic, Language } from "@c2t/types";
import { capabilities } from "./capabilities";
import {
  apiRequest as defaultRequest,
  PortalApiError,
  request,
} from "@c2t/api-client";
import {
  officeMode,
  officeRequest,
  downloadOfficeMaterial,
} from "./officeSession";
export const apiRequest: typeof defaultRequest = officeMode
  ? officeRequest
  : defaultRequest;
export { isLocalDemo, PortalApiError, sqliteMode } from "@c2t/api-client";
import { previewMessages, previewThreads } from "./chatPreview";
import {
  previewSession,
  previewSchedule,
  programmePublished,
} from "./memberPreview";
import type {
  ProgrammeSession,
  ProgrammeDocument,
  ChatThread,
  ChatMember,
} from "../shared/models";
export type {
  ProgrammeSession,
  ProgrammeDocument,
  ChatThread,
  ChatMember,
} from "../shared/models";

export interface Feedback {
  rating: number;
  comment: string;
  contactRequested: boolean;
}

export interface PreClassQuestion {
  question: string;
  anonymous: boolean;
  consent: boolean;
}

export interface ProgrammeReflection {
  improvement?: string;
  questions?: string;
  rating?: number | null;
  learning: string;
  support: string;
  contactRequested: boolean;
  contactLanguage?: Language;
  callbackTopic?: CallbackTopic;
  status: "draft" | "submitted";
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
}

export interface ChatReply {
  id: string;
  senderName: string;
  text: string;
  stickerId?: string;
  deletedAt?: string;
}

export interface ChatMessage {
  notice?: string | null;
  id: string;
  clientMessageId?: string;
  authorId?: string;
  sender: "member" | "participant" | "team" | "system";
  senderName: string;
  text: string;
  createdAt: string;
  stickerId?: string;
  attachment?: ChatAttachment;
  replyTo?: ChatReply;
  reactions?: { emoji: string; count: number; reacted: boolean }[];
  editedAt?: string;
  deletedAt?: string;
}

export interface ChatMessagePage {
  firstUnreadId?: string;
  hiddenIds?: string[];
  recalledIds?: string[];
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface SendChatMessageInput {
  language?: "en" | "zh" | "th";
  clientMessageId: string;
  text?: string;
  stickerId?: string;
  attachmentId?: string;
  replyToId?: string;
}

export const CHAT_POLL_INTERVAL_MS = 3000;
export const CHAT_ATTACHMENT_LIMIT_BYTES = 10 * 1024 * 1024;

function messagePath(threadId: string) {
  return `/chat/threads/${encodeURIComponent(threadId)}/messages`;
}

function attachmentPath(threadId: string) {
  return `/chat/threads/${encodeURIComponent(threadId)}/attachments`;
}

function jsonRequest(method: "POST" | "PUT" | "PATCH", body: unknown) {
  return {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  };
}

export const programmeApi = {
  listSessions(signal?: AbortSignal) {
    return apiRequest<ProgrammeSession[]>("/programme/sessions", {
      signal,
    }).then((rows) => previewSchedule(rows).map(previewSession));
  },

  getSession(id: string, signal?: AbortSignal) {
    if (!programmePublished) return Promise.reject(new PortalApiError(404));
    return apiRequest<ProgrammeSession>(
      `/programme/sessions/${encodeURIComponent(id)}`,
      { signal },
    ).then(previewSession);
  },

  getQuestion(id: string, signal?: AbortSignal) {
    return apiRequest<PreClassQuestion | null>(
      `/programme/sessions/${encodeURIComponent(id)}/question`,
      { signal },
    );
  },
  saveQuestion(id: string, input: PreClassQuestion) {
    return apiRequest<PreClassQuestion>(
      `/programme/sessions/${encodeURIComponent(id)}/question`,
      jsonRequest("PUT", input),
    );
  },
  getFeedback(id: string, signal?: AbortSignal) {
    return apiRequest<Feedback | null>(
      `/programme/sessions/${encodeURIComponent(id)}/feedback`,
      { signal },
    );
  },
  saveFeedback(id: string, input: Feedback) {
    return apiRequest<Feedback>(
      `/programme/sessions/${encodeURIComponent(id)}/feedback`,
      jsonRequest("PUT", input),
    );
  },

  getReflection(id: string, signal?: AbortSignal) {
    return apiRequest<ProgrammeReflection | null>(
      `/programme/sessions/${encodeURIComponent(id)}/reflection`,
      { signal },
    );
  },

  saveReflection(id: string, input: ProgrammeReflection) {
    return apiRequest<ProgrammeReflection>(
      `/programme/sessions/${encodeURIComponent(id)}/reflection`,
      jsonRequest("PUT", input),
    );
  },

  listDocuments(signal?: AbortSignal) {
    if (capabilities.connected) return Promise.resolve<ProgrammeDocument[]>([]);
    return apiRequest<ProgrammeDocument[]>("/programme/documents", {
      signal,
    }).then(previewSchedule);
  },

  async downloadDocument(id: string, signal?: AbortSignal): Promise<Blob> {
    if (officeMode) return downloadOfficeMaterial(id, signal);
    if (!programmePublished) throw new PortalApiError(404);
    const response = await request(
      `/programme/documents/${encodeURIComponent(id)}/download`,
      { signal },
    );
    return response.blob();
  },
};

export const chatApi = {
  listThreads(signal?: AbortSignal) {
    return apiRequest<ChatThread[]>("/chat/threads", { signal }).then(
      previewThreads,
    );
  },

  listMembers(signal?: AbortSignal) {
    return apiRequest<ChatMember[]>("/chat/members", { signal });
  },

  createDirect(memberId: string) {
    return apiRequest<ChatThread>(
      "/chat/threads/direct",
      jsonRequest("POST", { memberId }),
    );
  },

  createGroup(title: string, memberIds: string[]) {
    return apiRequest<ChatThread>(
      "/chat/threads/group",
      jsonRequest("POST", { title, memberIds }),
    );
  },

  listMessages(threadId: string, cursor?: string, signal?: AbortSignal) {
    const query = cursor ? `?${new URLSearchParams({ cursor })}` : "";
    return apiRequest<ChatMessagePage>(`${messagePath(threadId)}${query}`, {
      signal,
    }).then(previewMessages);
  },

  async sendMessage(
    threadId: string,
    input: SendChatMessageInput,
  ): Promise<ChatMessage> {
    return apiRequest<ChatMessage>(
      messagePath(threadId),
      jsonRequest("POST", input),
    );
  },

  editMessage(threadId: string, messageId: string, text: string) {
    return apiRequest<ChatMessage>(
      `${messagePath(threadId)}/${encodeURIComponent(messageId)}`,
      jsonRequest("PATCH", { text }),
    );
  },

  hideMessage(threadId: string, messageId: string) {
    return apiRequest<void>(
      `${messagePath(threadId)}/${encodeURIComponent(messageId)}?scope=me`,
      { method: "DELETE" },
    );
  },

  deleteMessage(threadId: string, messageId: string) {
    return apiRequest<ChatMessage>(
      `${messagePath(threadId)}/${encodeURIComponent(messageId)}`,
      {
        method: "DELETE",
      },
    );
  },

  setReaction(
    threadId: string,
    messageId: string,
    emoji: string,
    active: boolean,
  ) {
    return apiRequest<ChatMessage>(
      `${messagePath(threadId)}/${encodeURIComponent(messageId)}/reaction`,
      jsonRequest("PUT", { emoji, active }),
    );
  },

  setPinned(threadId: string, pinned: boolean) {
    return apiRequest<ChatThread>(
      `/chat/threads/${encodeURIComponent(threadId)}/pin`,
      jsonRequest("PUT", { pinned }),
    );
  },

  setNickname(threadId: string, nickname: string) {
    return apiRequest<ChatThread>(
      `/chat/threads/${encodeURIComponent(threadId)}/nickname`,
      jsonRequest("PUT", { nickname }),
    );
  },

  setMuted(threadId: string, muted: boolean) {
    return apiRequest<ChatThread>(
      `/chat/threads/${encodeURIComponent(threadId)}/mute`,
      jsonRequest("PUT", { muted }),
    );
  },

  uploadAttachment(threadId: string, file: File) {
    return apiRequest<ChatAttachment>(attachmentPath(threadId), {
      method: "POST",
      headers: {
        "Content-Type": file.type || "application/octet-stream",
        "X-CUW-File-Name": encodeURIComponent(file.name),
      },
      body: file,
    });
  },

  async downloadAttachment(
    threadId: string,
    attachmentId: string,
    signal?: AbortSignal,
  ): Promise<Blob> {
    const response = await request(
      `${attachmentPath(threadId)}/${encodeURIComponent(attachmentId)}`,
      { signal },
    );
    return response.blob();
  },

  async markRead(threadId: string, through: string): Promise<void> {
    await request(
      `/chat/threads/${encodeURIComponent(threadId)}/read?${new URLSearchParams({ through })}`,
      {
        method: "PUT",
      },
    );
  },
};
