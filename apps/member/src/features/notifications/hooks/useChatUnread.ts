import { useMemberGroup, visibleRooms } from "@/state/useMemberGroup";
import { useCallback, useEffect, useState } from "react";
import { enabled, useAlerts } from "./useAlerts";
import { officeMode, subscribeOfficeNotices } from "@/api/officeSession";
import { chatApi, PortalApiError, type ChatThread } from "@/api/portal";

const refreshInterval = 4_000;

export type MessageAlerts = {
  threads: ChatThread[];
  noticeUnread?: boolean;
  status: "loading" | "ready" | "failed";
  retry: () => void;
};

export function useChatUnread(pathname: string) {
  const [allRooms, setRooms] = useState<ChatThread[]>([]);
  const [noticeUnread, setNoticeUnread] = useState(false);
  useEffect(() => {
    if (officeMode) return subscribeOfficeNotices(setNoticeUnread);
  }, []);
  const { group } = useMemberGroup();
  const rooms = officeMode ? allRooms : visibleRooms(allRooms, group);
  const { prefs } = useAlerts();
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState<MessageAlerts["status"]>("loading");

  const showInbox = useCallback((threads: ChatThread[]) => {
    setRooms(threads);
    setStatus("ready");
  }, []);

  useEffect(() => {
    // The active workspace already owns an inbox refresh. Share its exact
    // read, mute and delivery updates with the tab bar instead of polling twice.
    if (/^\/chats(\/|$)/.test(pathname)) return;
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
      } catch (error) {
        // A temporary network error can keep the last count. A revoked session cannot.
        if (!active.signal.aborted) {
          if (
            error instanceof PortalApiError &&
            [401, 403, 404].includes(error.status)
          )
            setRooms([]);
          setStatus("failed");
        }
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
  }, [pathname, attempt]);

  return {
    showInbox,
    unreadCount: rooms.reduce(
      (sum, room) => sum + (room.muted ? 0 : room.unread),
      0,
    ),
    alerts: {
      noticeUnread,
      threads: rooms.filter((room) => room.unread > 0 && enabled(room, prefs)),
      status,
      retry: () => setAttempt((n) => n + 1),
    },
    concierge: rooms.find((room) => room.kind === "concierge"),
  };
}
