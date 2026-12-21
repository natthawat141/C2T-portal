import {
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  defaultTheme,
  themes,
  ThemeContext,
  type ThemeId,
} from "@/shared/ui/appearance";
import { SelectThemeContext } from "./useAppearance";

// This is a presentation preference, never a source of membership rights.
function preference(memberId?: string) {
  const key = memberId ? "c2t.appearance." + memberId : null;
  const listeners = new Set<() => void>();
  let inMemory: { temporary: ThemeId } | undefined;
  function read() {
    if (!key) return defaultTheme;
    if (inMemory) return inMemory;
    try {
      const raw = localStorage.getItem(key);
      if (raw && Object.hasOwn(themes, raw)) return raw as ThemeId;
    } catch {
      // Storage can be blocked even when the session is valid.
    }
    return defaultTheme;
  }
  function notify() {
    listeners.forEach((listener) => listener());
  }
  function select(theme: ThemeId) {
    if (!key) return;
    try {
      localStorage.setItem(key, theme);
      inMemory = undefined;
    } catch {
      inMemory = { temporary: theme };
    }
    notify();
  }
  function subscribe(listener: () => void) {
    function sync(event: StorageEvent) {
      if (key && (event.key === key || event.key === null)) {
        inMemory = undefined;
        listener();
      }
    }
    listeners.add(listener);
    window.addEventListener("storage", sync);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", sync);
    };
  }
  return { read, subscribe, select };
}

export function AppearanceProvider({
  memberId,
  children,
}: {
  memberId?: string;
  children: ReactNode;
}) {
  const store = useMemo(() => preference(memberId), [memberId]);
  const preferenceValue = useSyncExternalStore(store.subscribe, store.read);
  const temporary = typeof preferenceValue === "object";
  const selected = temporary ? preferenceValue.temporary : preferenceValue;
  const controls = useMemo(
    () => (memberId ? { select: store.select, temporary } : null),
    [memberId, store, temporary],
  );
  useLayoutEffect(() => {
    // Include popovers, dialogs and sheets mounted outside the app root.
    const root = document.documentElement;
    const { layout, palette } = themes[selected];
    root.dataset.appearance = layout;
    root.dataset.memberTheme = selected;
    for (const [name, value] of Object.entries(palette)) {
      root.style.setProperty("--" + name, value);
    }
  }, [selected]);
  return (
    <ThemeContext.Provider value={selected}>
      <SelectThemeContext.Provider value={controls}>
        {children}
      </SelectThemeContext.Provider>
    </ThemeContext.Provider>
  );
}
