import { useLayoutEffect, useRef, type MouseEvent } from "react";
import { useLocation } from "react-router";

export type MemberTabPress = (
  event: MouseEvent<HTMLElement>,
  href: string,
) => void;

// Preserve reading position only for deliberate tab switches. Deep links,
// opening a post and browser history keep their normal navigation behavior.
export function useMemberTabs(): MemberTabPress {
  const { pathname, search } = useLocation();
  const saved = useRef(new Map<string, number>());
  const destination = useRef<string | null>(null);

  useLayoutEffect(() => {
    if (pathname !== destination.current) return;
    destination.current = null;
    const target = saved.current.get(pathname) ?? 0;
    return restoreMemberPosition(target);
  }, [pathname, search]);

  return (event, href) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    if (pathname === href && !search) {
      event.preventDefault();
      const scroller = document.querySelector("[data-member-scroll]") ?? window;
      scroller.scrollTo({
        top: 0,
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
      });
      return;
    }
    if (["/home", "/feed", "/members", "/group"].includes(pathname)) {
      saved.current.set(pathname, window.scrollY);
    }
    destination.current = href;
  };
}

export function restoreMemberPosition(target: number) {
  window.scrollTo(0, target);
  const main = document.getElementById("portal-content");
  if (!main || window.scrollY >= target) return;

  // Feed and notifications may still be loading when the route commits.
  // Stop waiting immediately if the member starts interacting.
  const observer = new ResizeObserver(() => {
    window.scrollTo(0, target);
    if (window.scrollY >= target) stop();
  });
  const cancel = new AbortController();
  function stop() {
    observer.disconnect();
    cancel.abort();
  }
  observer.observe(main);
  for (const event of ["pointerdown", "wheel", "keydown"]) {
    window.addEventListener(event, stop, {
      passive: true,
      signal: cancel.signal,
    });
  }
  return stop;
}
