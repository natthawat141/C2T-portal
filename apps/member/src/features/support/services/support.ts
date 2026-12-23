import { apiRequest } from "@/api/portal";

export type SupportCategory = "programme" | "account" | "membership" | "other";

export interface SupportInput {
  language?: string;
  clientRequestId?: string;
  category: SupportCategory;
  subject: string;
  description: string;
}

export interface SupportRequest extends Omit<SupportInput, "clientRequestId"> {
  clientRequestId?: string | null;
  id: string;
  reference: string;
  status: "received" | "in_progress" | "resolved";
  createdAt: string;
  senderName?: string;
  answer?: string | null;
  messages?: {
    id: string;
    clientMessageId?: string | null;
    author: string;
    text: string;
    createdAt: string;
  }[];
}

interface SupportList {
  items: SupportRequest[];
  canManage: boolean;
  serviceLanguage?: string;
  rmRoomId?: string;
}
const path = "/support/requests";

export const supportApi = {
  list(signal?: AbortSignal) {
    return apiRequest<SupportList>(path, { signal });
  },
  create(input: SupportInput) {
    return apiRequest<SupportRequest>(path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
  },
  followUp(id: string, text: string, clientMessageId: string) {
    return apiRequest<SupportRequest>(
      `${path}/${encodeURIComponent(id)}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, clientMessageId }),
      },
    );
  },
  setStatus(id: string, status: SupportRequest["status"]) {
    return apiRequest<SupportRequest>(`${path}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
  },
};
