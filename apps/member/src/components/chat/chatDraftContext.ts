import { createContext, useState } from "react";
import type { ChatDraft, OutgoingMessage } from "./chatDraft";

export function useComposerState() {
  const [drafts, setDrafts] = useState<Record<string, ChatDraft>>({});
  const [outbox, setOutbox] = useState<Record<string, OutgoingMessage[]>>({});
  return { drafts, setDrafts, outbox, setOutbox };
}

// Returning to a class or Home must not discard an unsent draft or a failed send.
// This provider lives only for the signed-in member, with no writes to storage.
export const ChatDraftContext = createContext<ReturnType<
  typeof useComposerState
> | null>(null);
