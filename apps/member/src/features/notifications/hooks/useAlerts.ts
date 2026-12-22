import { useSyncExternalStore } from "react";
import type { ChatThread } from "@/api/portal";
import { useSession } from "@/state/session";

const defaults = {
  concierge: true,
  messages: true,
  schedule: true,
  news: false,
  hide: true,
};
export type AlertPrefs = typeof defaults;
export function enabled(thread: ChatThread, prefs: AlertPrefs) {
  return (
    !thread.muted &&
    prefs[
      thread.kind === "concierge"
        ? "concierge"
        : thread.kind === "announcement"
          ? "news"
          : "messages"
    ]
  );
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("c2t-alerts", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("c2t-alerts", fn);
  };
}
export function useAlerts() {
  const { session } = useSession();
  const key = "c2t.alerts." + session.profile?.memberId;
  const data = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const prefs = { ...defaults };
  try {
    const parsed = JSON.parse(data ?? "{}");
    for (const k of Object.keys(defaults) as (keyof AlertPrefs)[])
      if (typeof parsed[k] === "boolean") prefs[k] = parsed[k];
  } catch {
    /* Ignore damaged local preferences. */
  }
  return {
    prefs,
    save: (next: AlertPrefs) => {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("c2t-alerts"));
    },
  };
}
