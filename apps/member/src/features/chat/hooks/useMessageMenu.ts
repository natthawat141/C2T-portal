import { useEffect, useRef, useState, type PointerEvent } from "react";

const holdTime = 480;
const moveTolerance = 10;

export function useMessageMenu(enabled: boolean) {
  const [open, setOpen] = useState(false);
  const keyboard = useRef(false);
  const hold = useRef<{
    x: number;
    y: number;
    timer: ReturnType<typeof setTimeout>;
  } | null>(null);

  function cancel() {
    if (hold.current) clearTimeout(hold.current.timer);
    hold.current = null;
  }

  useEffect(() => cancel, [enabled]);

  function begin(event: PointerEvent<HTMLElement>) {
    cancel();
    if (
      event.pointerType === "mouse" ||
      !event.isPrimary ||
      !event.currentTarget.contains(event.target as Node) ||
      (event.target as Element).closest("a")
    )
      return;
    // Avoid a compatibility mousedown moving focus out of the open menu on release.
    event.preventDefault();
    keyboard.current = false;
    hold.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        hold.current = null;
        setOpen(true);
      }, holdTime),
    };
  }

  function release(event: PointerEvent<HTMLElement>) {
    if (!hold.current) return;
    cancel();
    if ((event.target as Element).closest("button,a")) return;
    // A first tap while typing dismisses the keyboard.
    if (document.activeElement?.matches("textarea,input")) {
      (document.activeElement as HTMLElement).blur();
      return;
    }
    setOpen(true);
  }

  function move(event: PointerEvent<HTMLElement>) {
    if (
      hold.current &&
      Math.hypot(
        event.clientX - hold.current.x,
        event.clientY - hold.current.y,
      ) > moveTolerance
    )
      cancel();
  }

  return {
    open: enabled && open,
    setOpen,
    keyboard,
    trigger: {
      onPointerDown: () => {
        keyboard.current = false;
      },
      onKeyDown: () => {
        keyboard.current = true;
      },
    },
    handlers: enabled
      ? {
          onPointerDown: begin,
          onPointerMove: move,
          onPointerUp: release,
          // A held attachment opens actions. Only a short tap opens the file.
          onClickCapture: (event: React.MouseEvent<HTMLElement>) => {
            if (open && event.currentTarget.contains(event.target as Node)) {
              event.preventDefault();
              event.stopPropagation();
            }
          },
          onPointerLeave: cancel,
          onPointerCancel: cancel,
          onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
            if (
              !event.currentTarget.contains(event.target as Node) ||
              (event.target as Element).closest("a") ||
              window.getSelection()?.toString()
            )
              return;
            event.preventDefault();
            keyboard.current = false;
            cancel();
            setOpen(true);
          },
        }
      : {},
  };
}
