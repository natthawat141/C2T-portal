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

// A first-launch choice follows this tab through the sign-in flow only.
const pendingKey = "c2t.firstTheme";
let pendingInMemory: ThemeId | undefined;
function pendingTheme() {
  if (pendingInMemory) return pendingInMemory;
  try {
    const raw = sessionStorage.getItem(pendingKey);
    if (raw && Object.hasOwn(themes, raw)) return raw as ThemeId;
  } catch {
    // The choice can still be applied in this tab without storage.
  }
}
function rememberPending(theme?: ThemeId) {
  pendingInMemory = theme;
  try {
    if (theme) sessionStorage.setItem(pendingKey, theme);
    else sessionStorage.removeItem(pendingKey);
  } catch {
    // In-memory fallback until this page reloads.
  }
}

// This is a presentation preference, never a source of membership rights.
function preference(memberId?: string) {
  const key = memberId ? "c2t.appearance." + memberId : null;
  const listeners = new Set<() => void>();
  let inMemory: { temporary: ThemeId } | undefined;
  function read() {
    if (!key) return pendingTheme() ?? defaultTheme;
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
    if (!key) {
      rememberPending(theme);
      notify();
      return;
    }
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
  function applyPending() {
    if (!key) return;
    const theme = pendingTheme();
    if (!theme) return;
    rememberPending();
    try {
      const saved = localStorage.getItem(key);
      if (saved && Object.hasOwn(themes, saved)) return;
    } catch {
      // select() falls back to an in-memory preference.
    }
    select(theme);
  }
  return { read, subscribe, select, applyPending };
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
  useLayoutEffect(() => store.applyPending(), [store]);
  const controls = useMemo(
    () => ({ select: store.select, temporary }),
    [store, temporary],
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
