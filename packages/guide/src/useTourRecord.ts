import { useEffect, useRef, useState } from "react";

export type Mark = {
  topic: string;
  step: number;
  state: "active" | "skipped" | "done" | "stuck";
};
type RecordItem = Mark & { completed: boolean };
export type Transport = (input?: Mark) => Promise<{ rows?: RecordItem[] }>;
export type SummaryRow = RecordItem & {
  surface: string;
  role: string;
  count: number;
};

export function useTourRecord(scope: string, transport?: Transport) {
  const key = "c2t.tours.v1." + scope;
  const [records, set] = useState<Record<string, RecordItem>>(() => {
    try {
      return JSON.parse(localStorage.getItem(key) || "{}") || {};
    } catch {
      return {};
    }
  });
  const [ready, loaded] = useState(!transport);
  const [local, localOnly] = useState(!transport);
  const pending = useRef(Promise.resolve());
  const touched = useRef(new Set<string>());
  useEffect(() => {
    let live = true;
    if (!transport) return;
    const timer = setTimeout(() => {
      if (live) loaded(true);
    }, 3000);
    transport()
      .then((data) => {
        if (!live) return;
        const entries = (data.rows || []).filter(
          (r) => !touched.current.has(r.topic),
        );
        set((old) => ({
          ...old,
          ...Object.fromEntries(entries.map((row) => [row.topic, row])),
        }));
      })
      .catch(() => {
        if (live) localOnly(true);
      })
      .finally(() => {
        if (live) loaded(true);
      });
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [transport]);
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(records));
    } catch {
      /* The current tab can still learn. */
    }
  }, [records, key]);
  function record(input: Mark) {
    touched.current.add(input.topic);
    set((old) => ({
      ...old,
      [input.topic]: {
        ...input,
        completed: input.state === "done" || !!old[input.topic]?.completed,
      },
    }));
    if (transport)
      pending.current = pending.current.then(async () => {
        try {
          await transport(input);
        } catch {
          localOnly(true);
        }
      });
  }
  return { records, ready, local, record };
}
