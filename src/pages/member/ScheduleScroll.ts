import { restoreMemberPosition } from "@/components/layout/useMemberTabs";
import { useLayoutEffect, useRef } from "react";
import { useLocation, useNavigate, useNavigationType } from "react-router";

const positions = new Map<string, number>();

export function rememberPosition(key: string) {
  const scrollY = window.scrollY;
  if (positions.size >= 40) positions.delete(positions.keys().next().value!);
  positions.set(key, scrollY);
  return scrollY;
}

export function useScheduleScroll(ready = true) {
  const { key, state, pathname } = useLocation();
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    if (!ready) return;
    const y = navigation === "POP" ? positions.get(key) : undefined;
    const target = y ?? (!state?.from ? state?.scrollY : undefined);
    if (target !== undefined) return restoreMemberPosition(target);
    if (pathname === "/programme" || pathname === "/events" || state?.from)
      window.scrollTo(0, 0);
  }, [key, state, navigation, ready, pathname]);
}

// Route anchors can mount after both the route and its data have resolved.
export function useScheduleAnchor(id: string, ready = true) {
  const heading = useRef<HTMLHeadingElement>(null);
  const { hash, key } = useLocation();
  useLayoutEffect(() => {
    if (!ready || hash !== "#" + id) return;
    const frame = requestAnimationFrame(() => {
      heading.current?.focus({ preventScroll: true });
      heading.current?.scrollIntoView({ block: "start" });
    });
    return () => cancelAnimationFrame(frame);
  }, [hash, id, ready, key]);
  return heading;
}

export function useOpenDetail() {
  const { key, pathname, search } = useLocation();
  const navigate = useNavigate();
  return (to: string) => {
    const query = new URLSearchParams(search);
    query.delete("preview");
    const from = pathname + (query.size ? "?" + query.toString() : "");
    navigate(to, {
      state: { from, scrollY: rememberPosition(key), previousKey: key },
    });
  };
}
