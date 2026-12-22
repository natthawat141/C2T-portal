import { useMemberGroup, visibleRooms } from "@/state/useMemberGroup";
import { useEffect, useState } from "react";
import { enabled, useAlerts } from "./useAlerts";
import { sqliteMode, chatApi, type ChatThread } from "@/api/portal";

const refreshInterval = 4_000;

export type MessageAlerts = {
  threads: ChatThread[];
  status: "loading" | "ready" | "failed";
  retry: () => void;
};

export function useChatUnread(pathname: string) {
  const [allRooms, setRooms] = useState<ChatThread[]>([]);
  const rooms = visibleRooms(allRooms, useMemberGroup().group);
  const { prefs } = useAlerts();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<MessageAlerts["status"]>("loading");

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
          setStatus("ready");
        }
      } catch {
        // Keep the last known messages and badge while retrying.
        if (!active.signal.aborted) setStatus("failed");
      } finally {
        if (
          !sqliteMode &&
          !active.signal.aborted &&
          document.visibilityState === "visible"
        ) {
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
  }, [pathname, attempt]);

  return {
    unreadCount: rooms.reduce(
      (sum, room) => sum + (room.muted ? 0 : room.unread),
      0,
    ),
    alerts: {
      threads: rooms.filter((room) => room.unread > 0 && enabled(room, prefs)),
      status,
      retry: () => setAttempt((n) => n + 1),
    },
    concierge: rooms.find((room) => room.kind === "concierge"),
  };
}
