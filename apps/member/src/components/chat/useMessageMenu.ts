import { useEffect, useRef, useState, type PointerEvent } from "react";

const holdTime = 480;
const moveTolerance = 10;

export function useMessageMenu(enabled: boolean) {
  const [open, setOpen] = useState(false);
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
      (event.target as HTMLElement).closest("button,a")
    )
      return;
    hold.current = {
      x: event.clientX,
      y: event.clientY,
      timer: setTimeout(() => {
        hold.current = null;
        setOpen(true);
      }, holdTime),
    };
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
    handlers: enabled
      ? {
          onPointerDown: begin,
          onPointerMove: move,
          onPointerUp: cancel,
          onPointerLeave: cancel,
          onPointerCancel: cancel,
          onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
            if (
              (event.target as HTMLElement).closest("button,a") ||
              window.getSelection()?.toString()
            )
              return;
            event.preventDefault();
            cancel();
            setOpen(true);
          },
        }
      : {},
  };
}
