import { useEffect, useState } from "react";
import { startPortalRead } from "@/api/startPortalRead";

type Result<T> = { value: T } | { error: unknown };

export function useProgrammeResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
  refreshOnResume = false,
) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    load: typeof load;
    attempt: number;
    result: Result<T>;
  }>();

  useEffect(() => {
    const read = () =>
      startPortalRead(
        load,
        (value) => setResponse({ load, attempt, result: { value } }),
        (error) => setResponse({ load, attempt, result: { error } }),
      );
    let cancel = read();
    if (!refreshOnResume) return cancel;
    // Background checks keep the current form mounted until new data arrives.
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      cancel();
      cancel = read();
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      cancel();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [attempt, load, refreshOnResume]);

  return {
    result:
      response?.load === load && response.attempt === attempt
        ? response.result
        : undefined,
    retry: () => setAttempt((value) => value + 1),
  };
}
