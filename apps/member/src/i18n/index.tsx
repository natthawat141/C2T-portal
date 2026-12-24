import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { Language } from "../api/types";
import { en } from "./en";
import { th, type Dictionary } from "./th";
import { zh } from "./zh";

const LANG_STORAGE_KEY = "cuw.lang";
// Older versions persisted the English default even when no choice was made.
const CONFIRMED_KEY = "c2t.languageConfirmed";

const dictionaries: Record<Language, Dictionary> = { th, en, zh };

function readInitialLanguage(): {
  language: Language;
  hasChosenLanguage: boolean;
} {
  try {
    const saved = window.localStorage.getItem(LANG_STORAGE_KEY);
    if (saved === "th" || saved === "en" || saved === "zh")
      return {
        language: saved,
        hasChosenLanguage: window.localStorage.getItem(CONFIRMED_KEY) === saved,
      };
  } catch {
    // ignore storage errors
  }
  return { language: "en", hasChosenLanguage: false };
}

interface LanguageContextValue {
  language: Language;
  hasChosenLanguage: boolean;
  setLanguage: (lang: Language) => void;
  applyDefaultLanguage: (lang: Language) => void;
  t: Dictionary;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [{ language, hasChosenLanguage }, setLanguageState] =
    useState(readInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState({ language: next, hasChosenLanguage: true });
    try {
      window.localStorage.setItem(LANG_STORAGE_KEY, next);
      window.localStorage.setItem(CONFIRMED_KEY, next);
    } catch {
      // The selection still applies to this tab when storage is disabled.
    }
  }, []);

  const applyDefault = useCallback((next: Language) => {
    setLanguageState((current) =>
      current.hasChosenLanguage || next === current.language
        ? current
        : { language: next, hasChosenLanguage: false },
    );
  }, []);
  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      hasChosenLanguage,
      setLanguage,
      applyDefaultLanguage: applyDefault,
      t: dictionaries[language],
    }),
    [language, hasChosenLanguage, setLanguage, applyDefault],
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useI18n(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useI18n must be used within LanguageProvider");
  return ctx;
}
