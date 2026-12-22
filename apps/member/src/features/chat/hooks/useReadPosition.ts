import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import type { ChatThread } from "@/api/portal";

function distanceToEnd(area: HTMLElement) {
  return area.scrollHeight - area.scrollTop - area.clientHeight;
}

export function useReadPosition({
  area,
  thread,
  firstUnread,
  latestId,
  paused,
  onRead,
  revision,
}: {
  area: RefObject<HTMLDivElement | null>;
  thread: ChatThread;
  firstUnread?: string;
  latestId?: string;
  paused: boolean;
  onRead: (threadId: string, through: string) => void;
  revision: unknown;
}) {
  const stickToBottom = useRef(true);
  const [showLatest, setShowLatest] = useState(false);
  const prepend = useRef<{ height: number; top: number } | null>(null);
  const lastBoundary = useRef<string | undefined>(undefined);
  const acknowledge = useEffectEvent(() => {
    const el = area.current;
    if (
      !el ||
      paused ||
      !thread.unread ||
      !latestId ||
      document.visibilityState !== "visible" ||
      !el.clientHeight ||
      distanceToEnd(el) > 2 ||
      thread.lastMessage?.id !== latestId
    )
      return;
    onRead(thread.id, latestId);
  });

  const position = useEffectEvent(() => {
    const el = area.current;
    // Search owns a row bookmark. A prepend recorded while it is active
    // must not run a second time after the bookmark has been restored.
    if (paused) {
      prepend.current = null;
      return;
    }
    if (!el) return;
    const previous = prepend.current;
    const boundary = el.querySelector<HTMLElement>("[data-unread-start]");
    if (previous) {
      el.scrollTop = previous.top + el.scrollHeight - previous.height;
      prepend.current = null;
    } else if (stickToBottom.current) {
      // A long backlog must open at the first new item, not skip to its end.
      if (boundary && firstUnread !== lastBoundary.current) {
        el.scrollTop +=
          boundary.getBoundingClientRect().top -
          el.getBoundingClientRect().top -
          12;
      } else {
        el.scrollTop = el.scrollHeight;
      }
    }
    lastBoundary.current = firstUnread;
    stickToBottom.current = distanceToEnd(el) <= 2;
    setShowLatest(!stickToBottom.current);
    acknowledge();
  });
  useLayoutEffect(() => {
    position();
  }, [
    revision,
    paused,
    firstUnread,
    latestId,
    thread.unread,
    thread.lastMessage?.id,
  ]);

  useEffect(() => {
    const el = area.current;
    if (!el || paused) return;
    const check = () => {
      stickToBottom.current = distanceToEnd(el) <= 2;
      setShowLatest(!stickToBottom.current);
      acknowledge();
    };
    const observer = new ResizeObserver(() => {
      if (stickToBottom.current) el.scrollTop = el.scrollHeight;
      check();
    });
    observer.observe(el);
    const log = el.querySelector("ol");
    if (log) observer.observe(log);
    el.addEventListener("scroll", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      el.removeEventListener("scroll", check);
      document.removeEventListener("visibilitychange", check);
      observer.disconnect();
    };
  }, [area, paused]);
  function jumpToLatest() {
    stickToBottom.current = true;
    const el = area.current;
    if (el) el.scrollTop = el.scrollHeight;
  }
  return { prepend, showLatest, jumpToLatest };
}
