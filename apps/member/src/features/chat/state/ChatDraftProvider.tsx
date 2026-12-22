import type { ReactNode } from "react";
import { ChatDraftContext, useComposerState } from "./chatDraftContext";
export function ChatDraftProvider({ children }: { children: ReactNode }) {
  const value = useComposerState();
  return (
    <ChatDraftContext.Provider value={value}>
      {children}
    </ChatDraftContext.Provider>
  );
}
