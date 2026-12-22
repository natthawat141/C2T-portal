import {
  useEffect,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from "react";
import { Bell, BellOff, Ellipsis, Pin, PinOff } from "lucide-react";
import { chatApi, type ChatThread } from "@/api/portal";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { memberChatCopy, roomTitle } from "@/i18n/memberChat";
import { cn } from "@/lib/utils";
import "./InboxRow.css";

const labels = {
  th: { pin: "ปักหมุด", unpin: "เลิกปักหมุด", mute: "ปิดเสียง", unmute: "เปิดเสียง" },
  en: { pin: "Pin", unpin: "Unpin", mute: "Mute", unmute: "Unmute" },
  zh: { pin: "置顶", unpin: "取消置顶", mute: "静音", unmute: "取消静音" },
};

const revealWidth = 176;
const swipeThreshold = 40;

interface Drag {
  id: number;
  x: number;
  y: number;
  horizontal: boolean;
}

export function InboxRow({
  thread,
  children,
  onOptions,
  onUpdate,
}: {
  thread: ChatThread;
  children: ReactNode;
  onOptions: (trigger: HTMLElement | null) => void;
  onUpdate: (thread: ChatThread) => void;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const text = labels[language];
  const row = useRef<HTMLLIElement>(null);
  const pointer = useRef<Drag | null>(null);
  const suppressClick = useRef(false);
  const hold = useRef<number | undefined>(undefined);
  function cancelHold() {
    window.clearTimeout(hold.current);
    hold.current = undefined;
  }
  useEffect(() => cancelHold, []);

  function showOptions() {
    cancelHold();
    pointer.current = null;
    setDrag(undefined);
    setOpen(false);
    suppressClick.current = true;
    onOptions(row.current?.querySelector("a") ?? null);
  }
  const [open, setOpen] = useState(false);
  const [drag, setDrag] = useState<number>();
  const [pending, setPending] = useState<"pin" | "mute">();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      if (!row.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", outside, true);
    document.addEventListener("focusin", outside, true);
    document.addEventListener("scroll", outside, true);
    return () => {
      document.removeEventListener("pointerdown", outside, true);
      document.removeEventListener("focusin", outside, true);
      document.removeEventListener("scroll", outside, true);
    };
  }, [open]);

  function begin(event: PointerEvent<HTMLDivElement>) {
    cancelHold();
    if (
      !event.isPrimary ||
      event.button !== 0 ||
      pending ||
      (event.target as Element).closest("button")
    )
      return;
    if (!open && event.pointerType !== "mouse")
      hold.current = window.setTimeout(showOptions, 480);
    suppressClick.current = false;
    pointer.current = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      horizontal: false,
    };
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.horizontal) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < 8) return;
      cancelHold();
      if (Math.abs(dy) >= Math.abs(dx)) {
        pointer.current = null;
        return;
      }
      // Capture only a confirmed horizontal drag so normal taps still target the link.
      start.horizontal = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(start.id);
    }
    setDrag(dx);
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const start = pointer.current;
    if (!start || start.id !== event.pointerId) return;
    if (
      event.type === "lostpointercapture" &&
      event.target !== event.currentTarget
    )
      return;
    cancelHold();
    pointer.current = null;
    setDrag(undefined);
    if (start.horizontal && event.type === "pointerup") {
      const dx = event.clientX - start.x;
      if (Math.abs(dx) >= swipeThreshold) setOpen(dx < 0);
    }
  }

  async function change(action: "pin" | "mute") {
    if (pending) return;
    setPending(action);
    setError(false);
    try {
      const updated =
        action === "pin"
          ? await chatApi.setPinned(thread.id, !thread.pinned)
          : await chatApi.setMuted(thread.id, !thread.muted);
      setOpen(false);
      onUpdate(updated);
    } catch {
      setError(true);
    } finally {
      setPending(undefined);
    }
  }

  const offset = Math.min(
    0,
    Math.max(-revealWidth, (open ? -revealWidth : 0) + (drag ?? 0)),
  );
  const actions = [
    {
      key: "pin",
      label: thread.pinned ? text.unpin : text.pin,
      Icon: thread.pinned ? PinOff : Pin,
      color: "bg-cuw-blue",
    },
    {
      key: "mute",
      label: thread.muted ? text.unmute : text.mute,
      Icon: thread.muted ? Bell : BellOff,
      color: "bg-[#17676d]",
    },
  ] as const;

  return (
    <li
      ref={row}
      onKeyDown={(e) => {
        if (e.key === "Escape") setOpen(false);
        if (
          !pending &&
          (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10"))
        ) {
          e.preventDefault();
          showOptions();
        }
      }}
    >
      <div className="relative overflow-hidden">
        <div
          inert={!open}
          aria-hidden={!open}
          className="absolute inset-y-0 right-0 flex"
          style={{ width: revealWidth }}
        >
          {actions.map(({ key, label, Icon, color }) => (
            <button
              key={key}
              type="button"
              disabled={!!pending}
              onClick={() => void change(key)}
              className={cn(
                "flex flex-1 flex-col items-center justify-center gap-1 text-sm font-semibold text-white active:brightness-90 focus-visible:-outline-offset-4",
                color,
              )}
            >
              {pending === key ? (
                <Spinner aria-hidden="true" />
              ) : (
                <Icon className="size-[19px]" aria-hidden="true" />
              )}
              {label}
            </button>
          ))}
        </div>
        <div
          className={cn(
            "inbox-row relative bg-white select-none [touch-action:pan-y_pinch-zoom]",
            drag === undefined &&
              "motion-safe:transition-transform motion-safe:duration-200",
          )}
          style={{ transform: `translateX(${offset}px)` }}
          onDragStart={(e) => e.preventDefault()}
          onContextMenu={(event) => {
            if (pending || event.ctrlKey || event.metaKey) return;
            event.preventDefault();
            if (!suppressClick.current) showOptions();
          }}
          onPointerDown={begin}
          onPointerMove={move}
          onPointerUp={finish}
          onPointerCancel={finish}
          onLostPointerCapture={finish}
          onClickCapture={(event) => {
            if (
              event.detail &&
              (suppressClick.current || open) &&
              !(event.target as Element).closest("button")
            ) {
              event.preventDefault();
              event.stopPropagation();
              if (!suppressClick.current) setOpen(false);
            }
          }}
        >
          {children}
          <button
            type="button"
            disabled={!!pending}
            className="inbox-options absolute right-1 bottom-1 grid size-11 cursor-pointer place-items-center rounded-full text-cuw-secondary hover:bg-cuw-blue-soft hover:text-cuw-blue sm:right-2"
            onClick={(event) => onOptions(event.currentTarget)}
            aria-label={copy.options + " · " + roomTitle(thread, language)}
            aria-haspopup="dialog"
          >
            <Ellipsis className="size-[19px]" aria-hidden="true" />
          </button>
        </div>
      </div>
      {error && (
        <p role="alert" className="px-4 py-2 text-sm text-cuw-red-text">
          {copy.settingsError}
        </p>
      )}
    </li>
  );
}
