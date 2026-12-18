export interface ProgrammeSession {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  speaker?: string;
  documentIds: string[];
  reflectionClosesAt?: string;
  reflectionStatus?: "pending" | "draft" | "submitted";
}

export interface ProgrammeDocument {
  id: string;
  title: string;
  description: string;
  fileName: string;
  mimeType: string;
  publishedAt: string;
  sessionId?: string;
}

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
  status: "draft" | "submitted";
}

export interface ChatThread {
  id: string;
  title: string;
  description: string;
  kind: "concierge" | "cohort" | "subgroup" | "direct" | "announcement";
  pinned: boolean;
  readOnly: boolean;
  unread: number;
  muted: boolean;
  lastMessage?: { text: string; createdAt: string };
  participant?: ChatMember;
  /** Private direct-chat alias for this viewer. The original title stays intact. */
  nickname?: string;
  /** Present only in user-created groups. Includes this member. */
  participants?: ChatMember[];
}

export interface ChatMember {
  id: string;
  displayName: string;
  avatarUrl?: string;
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
  hiddenIds?: string[];
  recalledIds?: string[];
  items: ChatMessage[];
  nextCursor: string | null;
}

export interface SendChatMessageInput {
  clientMessageId: string;
  text?: string;
  stickerId?: string;
  attachmentId?: string;
  replyToId?: string;
}

export const CHAT_POLL_INTERVAL_MS = 3000;
export const CHAT_ATTACHMENT_LIMIT_BYTES = 10 * 1024 * 1024;

interface ApiProblem {
  type?: string;
  title?: string;
  detail?: string;
  code?: string;
}

export class PortalApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, problem?: ApiProblem) {
    super(problem?.detail ?? problem?.title ?? `Request failed (${status})`);
    this.name = "PortalApiError";
    this.status = status;
    this.code = problem?.code;
  }
}

const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
const base = (configuredBase || "/api/v1").replace(/\/+$/, "");
export const isLocalDemo =
  import.meta.env.DEV &&
  !configuredBase &&
  import.meta.env.VITE_ENABLE_MOCK_API !== "false";
let inMemoryDemoId: string | undefined;

function getDemoClientId(): string {
  const key = "cuw.portal.demo-client-id";
  try {
    const stored = window.sessionStorage.getItem(key);
    if (stored) return stored;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return (inMemoryDemoId ??= crypto.randomUUID());
  }
}

async function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  if (isLocalDemo) {
    headers.set("X-CUW-Demo-Client", getDemoClientId());
  }
  const response = await fetch(`${base}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    if (
      response.status === 401 &&
      typeof window !== "undefined" &&
      !options.signal?.aborted
    )
      window.dispatchEvent(new Event("c2t-session-expired"));
    let problem: ApiProblem | undefined;
    if (response.headers.get("Content-Type")?.includes("json")) {
      problem = (await response.json().catch(() => undefined)) as
        ApiProblem | undefined;
    }
    throw new PortalApiError(response.status, problem);
  }

  return response;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  const response = await request(path, { ...options, headers });
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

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
    return apiRequest<ProgrammeSession[]>("/programme/sessions", { signal });
  },

  getSession(id: string, signal?: AbortSignal) {
    return apiRequest<ProgrammeSession>(
      `/programme/sessions/${encodeURIComponent(id)}`,
      { signal },
    );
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
    return apiRequest<ProgrammeDocument[]>("/programme/documents", { signal });
  },

  async downloadDocument(id: string, signal?: AbortSignal): Promise<Blob> {
    const response = await request(
      `/programme/documents/${encodeURIComponent(id)}/download`,
      { signal },
    );
    return response.blob();
  },
};

export const chatApi = {
  listThreads(signal?: AbortSignal) {
    return apiRequest<ChatThread[]>("/chat/threads", { signal });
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
    });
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

  async markRead(threadId: string): Promise<void> {
    await request(`/chat/threads/${encodeURIComponent(threadId)}/read`, {
      method: "PUT",
    });
  },
};
