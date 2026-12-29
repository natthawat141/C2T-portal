import { useEffect, useEffectEvent } from "react";
import type { PageKey } from "@c2t/types/office";

const liveViews = new Set<PageKey>([
  "work",
  "members",
  "team",
  "chats",
  "tasks",
  "queue",
  "cases",
  "portal",
  "invitations",
  "needs",
  "deals",
  "network",
]);

export function useWorkspacePolling(
  view: PageKey,
  enabled: boolean,
  reload: (quiet: boolean) => Promise<void>,
) {
  const refresh = useEffectEvent(async (lastRead: number) => {
    if (
      !enabled ||
      document.hidden ||
      Date.now() - lastRead < (liveViews.has(view) ? 3800 : 17600)
    )
      return lastRead;
    await reload(true);
    return Date.now();
  });
  useEffect(() => {
    let lastRead = Date.now();
    let reading = false;
    const poll = async () => {
      if (reading) return;
      reading = true;
      try {
        lastRead = await refresh(lastRead);
      } finally {
        reading = false;
      }
    };
    const timer = window.setInterval(poll, 2000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, []);
}
