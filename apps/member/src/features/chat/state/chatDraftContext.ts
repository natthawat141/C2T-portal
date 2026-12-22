import { createContext, useLayoutEffect, useState } from "react";
import { recoverChat, saveChat } from "./recovery";

export function useComposerState(scope: string) {
  const [restored] = useState(() => recoverChat(scope));
  const [drafts, setDrafts] = useState(restored.drafts);
  const [outbox, setOutbox] = useState(restored.outbox);
  useLayoutEffect(() => {
    saveChat(scope, { drafts, outbox });
  }, [scope, drafts, outbox]);
  return { drafts, setDrafts, outbox, setOutbox };
}

export const ChatDraftContext = createContext<ReturnType<
  typeof useComposerState
> | null>(null);
