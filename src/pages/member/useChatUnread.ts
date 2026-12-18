import { useEffect, useState } from "react";
import { enabled, useAlerts } from "./notifications";
import { chatApi, type ChatThread } from "@/api/portal";

const refreshInterval = 4_000;

export function useChatUnread(pathname: string) {
  const [rooms, setRooms] = useState<ChatThread[]>([]);
  const { prefs } = useAlerts();

  useEffect(() => {
    let controller: AbortController | undefined;
    let timer: number | undefined;

    function stop() {
      window.clearTimeout(timer);
      controller?.abort();
    }

    async function refresh() {
      const active = new AbortController();
      controller = active;

      try {
        const threads = await chatApi.listThreads(active.signal);
        if (!active.signal.aborted) {
          setRooms(threads);
        }
      } catch {
        // The previous count remains usable until the next successful refresh.
      } finally {
        if (!active.signal.aborted && document.visibilityState === "visible") {
          timer = window.setTimeout(() => void refresh(), refreshInterval);
        }
      }
    }

    function syncVisibility() {
      stop();
      if (document.visibilityState === "visible") void refresh();
    }

    syncVisibility();
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", syncVisibility);
    };
  }, [pathname]);

  return {
    unreadCount: rooms.reduce(
      (sum, room) => sum + (room.muted ? 0 : room.unread),
      0,
    ),
    hasAlerts: rooms.some((room) => room.unread > 0 && enabled(room, prefs)),
    concierge: rooms.find((room) => room.kind === "concierge"),
  };
}
