import { useCallback, useState } from "react";
import { useOffice } from "./context";
export function useDraft<T extends object>(kind: string, id: string, empty: T) {
  const { d } = useOffice();
  const key = [
    "office.draft",
    d.context.id,
    d.context.grant,
    d.context.cohort,
    kind,
    id,
  ].join(":");
  const [state, change] = useState<T>(() => {
    try {
      const data = sessionStorage.getItem(key);
      return data ? { ...empty, ...JSON.parse(data) } : empty;
    } catch {
      return empty;
    }
  });
  const [saved, mark] = useState(() => !!sessionStorage.getItem(key));
  const update = useCallback(
    (partial: Partial<T>) => {
      const next = { ...state, ...partial };
      try {
        sessionStorage.setItem(key, JSON.stringify(next));
        mark(true);
      } catch {
        mark(false);
      }
      change(next);
    },
    [key, state],
  );
  const reset = () => {
    sessionStorage.removeItem(key);
    mark(false);
    change(empty);
  };
  return { value: state, update, reset, saved };
}
export function draftExists(
  user: string,
  grant: string,
  cohort: string,
  kind: string,
  id: string,
) {
  return !!sessionStorage.getItem(
    ["office.draft", user, grant, cohort, kind, id].join(":"),
  );
}
