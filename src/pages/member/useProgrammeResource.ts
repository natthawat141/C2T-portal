import { useEffect, useState } from "react";

type Result<T> = { value: T } | { error: unknown };

export function useProgrammeResource<T>(
  load: (signal: AbortSignal) => Promise<T>,
) {
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    load: typeof load;
    attempt: number;
    result: Result<T>;
  }>();

  useEffect(() => {
    const controller = new AbortController();

    load(controller.signal).then(
      (value) => {
        if (!controller.signal.aborted)
          setResponse({ load, attempt, result: { value } });
      },
      (error: unknown) => {
        if (!controller.signal.aborted)
          setResponse({ load, attempt, result: { error } });
      },
    );
    return () => controller.abort();
  }, [attempt, load]);

  return {
    result:
      response?.load === load && response.attempt === attempt
        ? response.result
        : undefined,
    retry: () => setAttempt((value) => value + 1),
  };
}
