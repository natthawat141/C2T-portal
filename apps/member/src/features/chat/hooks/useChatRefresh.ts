import { useEffect } from "react";

const refreshIntervalMs = 3000;

export function useChatRefresh(
  load: (signal: AbortSignal) => Promise<void>,
  retry: number,
) {
  useEffect(() => {
    let current: AbortController | undefined;

    function refresh() {
      if (current || document.visibilityState !== "visible") return;
      const request = new AbortController();
      current = request;
      void load(request.signal).finally(() => {
        if (current === request) current = undefined;
      });
    }

    refresh();
    const timer = window.setInterval(refresh, refreshIntervalMs);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
      current?.abort();
    };
  }, [load, retry]);
}
