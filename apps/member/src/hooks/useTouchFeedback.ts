import { useEffect } from "react";

// Some touch browsers delay :active until release. Leave scrolling, long
// presses and navigation to the browser, including cancellation on scroll.
export function useTouchFeedback() {
  useEffect(() => {
    const controller = new AbortController();
    const options = { capture: true, passive: true, signal: controller.signal };
    let pressed: Element | null = null;
    function release() {
      pressed?.removeAttribute("data-touch-pressed");
      pressed = null;
    }
    function press(event: PointerEvent) {
      release();
      if (
        event.pointerType !== "touch" ||
        !event.isPrimary ||
        !(event.target instanceof Element)
      )
        return;
      pressed = event.target.closest(
        'a[href], button, summary, [role="button"]',
      );
      if (pressed && !pressed.matches(':disabled, [aria-disabled="true"]')) {
        pressed.setAttribute("data-touch-pressed", "");
      }
    }
    window.addEventListener("pointerdown", press, options);
    window.addEventListener("pointercancel", release, options);
    window.addEventListener("pointerup", release, options);
    window.addEventListener("blur", release, options);
    return () => {
      controller.abort();
      release();
    };
  }, []);
}
