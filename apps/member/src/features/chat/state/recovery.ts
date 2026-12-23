import { z } from "zod";
import type { ChatDraft, OutgoingMessage } from "./chatDraft";

// Recover the sender's input in this tab only. Do not copy received messages,
// quoted text, access credentials, original photos or file bytes to storage.
const storageKey = "c2t.chat.unsent.v1";
const identifier = z.string().min(1).max(256);
const snapshot = z.object({
  scope: z.string(),
  drafts: z.record(
    identifier,
    z.object({
      text: z.string(),
      stickerId: identifier.optional(),
    }),
  ),
  pending: z.array(
    z.object({
      room: identifier,
      createdAt: z.iso.datetime(),
      input: z.object({
        clientMessageId: identifier,
        text: z.string().optional(),
        stickerId: identifier.optional(),
        replyToId: identifier.optional(),
        attachmentId: identifier.optional(),
      }),
      attachment: z
        .object({
          id: identifier,
          name: z.string(),
          mimeType: z.string(),
          size: z.number(),
        })
        .optional(),
    }),
  ),
});

const scopedKey = (scope: string) => storageKey + "." + scope;

export function clearChatRecovery() {
  try {
    for (const key of Object.keys(sessionStorage)) {
      if (key === storageKey || key.startsWith(storageKey + "."))
        sessionStorage.removeItem(key);
    }
  } catch {
    /* Storage may be disabled. */
  }
}

type Contents = {
  drafts: Record<string, ChatDraft>;
  outbox: Record<string, OutgoingMessage[]>;
};

export function recoverChat(scope: string): Contents {
  const empty: Contents = { drafts: {}, outbox: {} };
  if (!scope) return empty;
  try {
    const value =
      sessionStorage.getItem(scopedKey(scope)) ??
      sessionStorage.getItem(storageKey);
    if (!value) return empty;
    const saved = snapshot.parse(JSON.parse(value));
    if (saved.scope !== scope) return empty;
    const outbox: Contents["outbox"] = Object.create(null);
    for (const { room, createdAt, input, attachment } of saved.pending) {
      const key = input.clientMessageId;
      // A request interrupted by navigation may already have succeeded.
      // Reconcile with history first. Only a deliberate retry resends it.
      (outbox[room] ??= []).push({
        state: "failed",
        key,
        input,
        message: {
          id: key,
          clientMessageId: key,
          sender: "member",
          senderName: "",
          text: input.text ?? "",
          stickerId: input.stickerId,
          attachment,
          createdAt,
        },
      });
    }
    return { drafts: saved.drafts, outbox };
  } catch {
    return empty;
  }
}

export function saveChat(scope: string, { drafts, outbox }: Contents) {
  if (!scope) return;
  const text = Object.fromEntries(
    Object.entries(drafts)
      .filter(([, draft]) => draft.text || draft.stickerId)
      .map(([room, { text, stickerId }]) => [room, { text, stickerId }]),
  );
  const pending = Object.entries(outbox).flatMap(([room, list]) =>
    list
      .filter((entry) => entry.state !== "sent")
      .map(({ input, message }) => ({
        room,
        createdAt: message.createdAt,
        input,
        attachment: message.attachment,
      })),
  );
  const key = scopedKey(scope);
  try {
    // The older single-key format may still hold another enrollment's draft.
    const legacy = sessionStorage.getItem(storageKey);
    if (legacy) {
      try {
        if (JSON.parse(legacy)?.scope === scope)
          sessionStorage.removeItem(storageKey);
      } catch {
        sessionStorage.removeItem(storageKey);
      }
    }
    if (!pending.length && !Object.keys(text).length)
      sessionStorage.removeItem(key);
    else
      sessionStorage.setItem(
        key,
        JSON.stringify({ scope, drafts: text, pending }),
      );
  } catch {
    // An exhausted quota must not clear drafts from other enrollments.
    try {
      sessionStorage.removeItem(key);
    } catch {
      /* Storage may be disabled. */
    }
  }
}
