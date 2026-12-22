import { apiRequest } from "@/api/portal";

export type SupportCategory = "programme" | "account" | "membership" | "other";

export interface SupportInput {
  language?: string;
  category: SupportCategory;
  subject: string;
  description: string;
}

export interface SupportRequest extends SupportInput {
  id: string;
  reference: string;
  status: "received" | "in_progress" | "resolved";
  createdAt: string;
  senderName?: string;
  answer?: string | null;
  messages?: { id: string; author: string; text: string; createdAt: string }[];
}

interface SupportList {
  items: SupportRequest[];
  canManage: boolean;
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
  followUp(id: string, text: string) {
    return apiRequest<SupportRequest>(
      `${path}/${encodeURIComponent(id)}/messages`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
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
