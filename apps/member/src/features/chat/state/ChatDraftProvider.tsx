import type { ReactNode } from "react";
import { ChatDraftContext, useComposerState } from "./chatDraftContext";
export function ChatDraftProvider({
  children,
  scope,
}: {
  children: ReactNode;
  scope: string;
}) {
  const value = useComposerState(scope);
  return (
    <ChatDraftContext.Provider value={value}>
      {children}
    </ChatDraftContext.Provider>
  );
}
