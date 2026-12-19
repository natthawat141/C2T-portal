// Used only for reading data. Retrying after a timeout must never repeat a write.
export function startPortalRead<T>(
  read: (signal: AbortSignal) => Promise<T>,
  onResult: (value: T) => void,
  onError: (error: unknown) => void,
) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => {
    controller.abort();
    onError(new Error("Portal read timed out"));
  }, 15_000);

  void read(controller.signal)
    .then((value) => {
      if (!controller.signal.aborted) onResult(value);
    })
    .catch((error: unknown) => {
      if (!controller.signal.aborted) onError(error);
    })
    .finally(() => window.clearTimeout(timer));

  return () => {
    window.clearTimeout(timer);
    controller.abort();
  };
}
