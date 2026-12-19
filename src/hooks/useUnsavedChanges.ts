import {
  createContext,
  useCallback,
  useContext,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";

type LeaveCheck = (pathname: string) => string | undefined;
export const LeaveChecks = createContext<RefObject<Set<LeaveCheck>> | null>(
  null,
);

// Use one router blocker for the whole app, even when a form opens a second editor.
export function useUnsavedChanges(
  when: boolean,
  message: string,
  ignorePath?: (pathname: string) => boolean,
) {
  const checks = useContext(LeaveChecks);
  const bypass = useRef(false);
  useLayoutEffect(() => {
    if (!when || !checks) {
      bypass.current = false;
      return;
    }
    const active = checks.current;
    const check: LeaveCheck = (pathname) => {
      if (bypass.current) {
        bypass.current = false;
        return;
      }
      if (!ignorePath?.(pathname)) return message;
    };
    function beforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    active.add(check);
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      active.delete(check);
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [checks, when, message, ignorePath]);

  // Call synchronously with navigate() after a confirmed discard or a successful save.
  return useCallback(() => {
    bypass.current = true;
  }, []);
}
