import { useLayoutEffect, useRef, useState, type RefObject } from "react";
import type { ChatThread } from "@/api/portal";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";
import { getQuoteText, type ChatEntry } from "../state/chatDraft";

export function useChatSearch(
  messages: ChatEntry[],
  thread: ChatThread,
  scrollArea: RefObject<HTMLDivElement | null>,
) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const [active, setActive] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const bookmark = useRef<{
    row?: Element;
    offset: number;
    top: number;
  } | null>(null);

  const term = query.trim().toLowerCase();
  const matches = new Set<string>();
  if (term) {
    for (const { key, message } of messages) {
      if (
        !message.deletedAt &&
        [
          getQuoteText(message, copy),
          message.senderName,
          message.sender === "participant" ? thread.nickname : undefined,
          message.attachment?.name,
          message.stickerId,
        ].some((value) => value?.toLowerCase().includes(term))
      )
        matches.add(key);
    }
  }
  const keys = [...matches];
  const current = selected && matches.has(selected) ? selected : keys.at(-1);
  const index = current ? keys.indexOf(current) : -1;

  function open() {
    const area = scrollArea.current;
    if (area) {
      // Older pages may be prepended during search. Anchor to the visible row.
      const top = area.getBoundingClientRect().top;
      const row = Array.from(area.querySelectorAll("ol > li")).find(
        (item) => item.getBoundingClientRect().bottom > top,
      );
      bookmark.current = {
        row,
        offset: row ? row.getBoundingClientRect().top - top : 0,
        top: area.scrollTop,
      };
    }
    setActive(true);
  }

  function change(value: string) {
    setQuery(value);
    setSelected(undefined);
  }

  function close() {
    change("");
    setActive(false);
  }

  function step(delta: number) {
    if (keys.length)
      setSelected(keys[(index + delta + keys.length) % keys.length]);
  }

  useLayoutEffect(() => {
    if (active) input.current?.focus({ preventScroll: true });
  }, [active]);

  useLayoutEffect(() => {
    const area = scrollArea.current;
    const saved = bookmark.current;
    if (!area || !saved) return;
    if (!active || !term) {
      if (saved.row?.isConnected) {
        area.scrollTop +=
          saved.row.getBoundingClientRect().top -
          area.getBoundingClientRect().top -
          saved.offset;
      } else area.scrollTop = saved.top;
      if (!active) {
        bookmark.current = null;
        trigger.current?.focus({ preventScroll: true });
      }
      return;
    }
    if (!current) return;
    const selectedRow = area.querySelector("[data-current-match]");
    if (!selectedRow) return;
    function center() {
      if (!area || !selectedRow) return;
      const rect = selectedRow.getBoundingClientRect();
      area.scrollTop +=
        rect.top -
        area.getBoundingClientRect().top -
        Math.max(0, (area.clientHeight - rect.height) / 2);
    }
    center();
    const resize = new ResizeObserver(center);
    resize.observe(area);
    return () => resize.disconnect();
  }, [active, current, term, scrollArea]);

  return {
    active,
    trigger,
    input,
    open,
    close,
    query,
    change,
    term,
    matches,
    current,
    index,
    step,
  };
}
