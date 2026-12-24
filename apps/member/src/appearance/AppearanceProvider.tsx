import {
  useLayoutEffect,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  defaultTheme,
  firstVisitTheme,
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

// Refreshing the public preview creates a new synthetic ID. Remember only
// its appearance, separately from any real member's per-account preference.
const preview = import.meta.env.MODE === "worker-preview";
function preference(key: string | null) {
  const listeners = new Set<() => void>();
  let inMemory: { temporary: ThemeId } | undefined;
  function read() {
    if (!key) return pendingTheme();
    if (inMemory) return inMemory;
    try {
      const raw = localStorage.getItem(key);
      if (raw && Object.hasOwn(themes, raw)) return raw as ThemeId;
    } catch {
      // Storage can be blocked even when the session is valid.
    }
    return undefined;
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
    if (!key || preview) return;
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
  const key = preview
    ? "c2t.preview.theme"
    : memberId
      ? "c2t.appearance." + memberId
      : null;
  const store = useMemo(() => preference(key), [key]);
  const preferenceValue = useSyncExternalStore(store.subscribe, store.read);
  const temporary = typeof preferenceValue === "object";
  const hasSelection = preferenceValue !== undefined;
  const selected = temporary
    ? preferenceValue.temporary
    : (preferenceValue ?? (preview ? firstVisitTheme : defaultTheme));
  useLayoutEffect(() => store.applyPending(), [store]);
  const controls = useMemo(
    () => ({ select: store.select, temporary, hasSelection }),
    [store, temporary, hasSelection],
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
