import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Area = { x: number; y: number; w: number; h: number };
const clamp = (n: number, min: number, max: number) =>
  Math.min(Math.max(min, n), Math.max(min, max));
export function visible(selector: string) {
  // Tour targets are ordered fallbacks. A combined CSS query would instead
  // match the first element in the DOM, often the header instead of the field.
  for (const option of selector.split(",")) {
    const target = Array.from(
      document.querySelectorAll<HTMLElement>(option),
    ).find(
      (el) =>
        el.getClientRects().length &&
        getComputedStyle(el).visibility !== "hidden" &&
        !el.closest('[inert],[aria-hidden="true"]') &&
        !el.matches(":disabled"),
    );
    if (target) return target;
  }
}

export function Spotlight({
  target,
  hit,
  member,
  children,
  onHit,
  onExit,
  onMiss,
  label,
}: {
  target: string;
  hit?: boolean;
  member?: boolean;
  children: (missing: boolean) => ReactNode;
  onHit?: () => void;
  onExit: () => void;
  onMiss?: () => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [waiting, wait] = useState(true);
  const callbacks = useRef({ onHit, onExit, onMiss });
  useLayoutEffect(() => {
    callbacks.current = { onHit, onExit, onMiss };
  });
  const [area, focus] = useState<Area>();
  useLayoutEffect(() => {
    const box = ref.current!;
    let el: HTMLElement | undefined,
      frame = 0,
      last = "",
      started = performance.now(),
      missing = false;
    let focused = false;
    let afterHit = 0;
    const prior = document.activeElement;
    function position() {
      const view = window.visualViewport;
      const vw = view?.width ?? innerWidth,
        vh = view?.height ?? innerHeight;
      const current = visible(target);
      if (current !== el) {
        el = current;
        if (el)
          el.scrollIntoView({
            behavior: "instant",
            block: "nearest",
            inline: "nearest",
          });
        if (!el) started = performance.now();
      }
      const r = el?.getBoundingClientRect();
      const usable =
        r &&
        r.width &&
        r.height &&
        r.bottom > 0 &&
        r.right > 0 &&
        r.left < vw &&
        r.top < vh;
      if (!usable && !missing && performance.now() - started > 1800) {
        missing = true;
        wait(false);
        callbacks.current.onMiss?.();
      }
      if (usable && missing) {
        missing = false;
      }
      const a = usable
        ? {
            x: Math.max(3, Math.round(r.left) - 3),
            y: Math.max(3, Math.round(r.top) - 3),
            w: Math.min(vw - 6, Math.round(r.width) + 6),
            h: Math.min(vh - 6, Math.round(r.height) + 6),
          }
        : undefined;
      const key = JSON.stringify([
        a,
        vw,
        vh,
        box.offsetHeight,
        box.offsetWidth,
        missing,
      ]);
      if (last !== key) {
        last = key;
        focus(a);
        if (a || missing) wait(false);
        else wait(true);
        const width = box.offsetWidth,
          height = box.offsetHeight;
        const x = a ? a.x + a.w / 2 : vw / 2;
        let left = clamp(x - width / 2, 10, vw - width - 10),
          top = (vh - height) / 2;
        let side = "";
        if (a) {
          const below = vh - a.y - a.h - 14,
            above = a.y - 14;
          if (below >= height + 9 || above >= height + 9) {
            const down = below >= height + 9;
            top = down ? a.y + a.h + 14 : a.y - height - 14;
            side = down ? "top" : "bottom";
          } else if (vw - a.x - a.w > width + 20 || a.x > width + 20) {
            const right = vw - a.x - a.w > width + 20;
            left = right ? a.x + a.w + 14 : a.x - width - 14;
            top = a.y + (a.h - height) / 2;
            side = right ? "left" : "right";
          } else top = below > above ? a.y + a.h + 14 : a.y - height - 14;
        }
        box.style.left = left + "px";
        box.style.top = clamp(top, 9, vh - height - 9) + "px";
        box.dataset.pointer = side;
        box.style.setProperty(
          "--tutor-tip",
          clamp(x - left, 20, width - 20) + "px",
        );
        if (!focused && (a || missing)) {
          focused = true;
          (hit && el ? el : box).focus({ preventScroll: true });
        }
      }
      frame = requestAnimationFrame(position);
    }
    function click(e: MouseEvent) {
      if (box.contains(e.target as Node)) return;
      if (hit && el?.contains(e.target as Node)) {
        // Let React handle the actual click and finish positioning the selected
        // tab before measuring or focusing the next target in a narrow strip.
        if (!afterHit)
          afterHit = requestAnimationFrame(() => callbacks.current.onHit?.());
        return;
      }
      e.preventDefault();
      e.stopPropagation();
    }
    function keydown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        callbacks.current.onExit();
        return;
      }
      if (e.key === "Tab") {
        const buttons = Array.from(
          box.querySelectorAll<HTMLElement>(
            "button:not(:disabled),input,select,summary,a[href]",
          ),
        );
        if (hit && el) buttons.unshift(el);
        if (!buttons.length) return;
        e.preventDefault();
        const index = buttons.indexOf(document.activeElement as HTMLElement);
        buttons[
          (index + (e.shiftKey ? -1 : 1) + buttons.length) % buttons.length
        ]?.focus();
        return;
      }
      if (
        !box.contains(e.target as Node) &&
        !(hit && el?.contains(e.target as Node))
      )
        e.preventDefault();
      e.stopPropagation();
    }
    position();
    document.addEventListener("click", click, true);
    document.addEventListener("keydown", keydown, true);
    return () => {
      cancelAnimationFrame(frame);
      cancelAnimationFrame(afterHit);
      document.removeEventListener("click", click, true);
      document.removeEventListener("keydown", keydown, true);
      if (
        prior instanceof HTMLElement &&
        prior.isConnected &&
        box.contains(document.activeElement)
      )
        prior.focus({ preventScroll: true });
    };
  }, [target, hit]);
  return createPortal(
    <div className={"c2t-tutor" + (member ? " tutor-member" : "")}>
      {area ? (
        <div
          className="tutor-ring"
          style={{ left: area.x, top: area.y, width: area.w, height: area.h }}
        />
      ) : (
        <div className="tutor-dim" />
      )}
      <div
        ref={ref}
        tabIndex={-1}
        className="tutor-box"
        aria-label={label}
        role="dialog"
        style={{ visibility: waiting ? "hidden" : "visible" }}
      >
        {children(!area && !waiting)}
      </div>
    </div>,
    document.body,
  );
}
