import {
  useContext,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { Check } from "lucide-react";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import { ThemeContext, themes } from "@/shared/ui/appearance";
import { ThemeOptions } from "@/appearance/AppearancePicker";
import { SelectThemeContext } from "@/appearance/useAppearance";
import { useI18n } from "@/i18n";
import { languageChoices } from "@/i18n/languages";
import { useOnboarding } from "@/state/onboarding";
import { Button } from "@/components/ui/button";
import "./FirstVisit.css";

const labels = {
  th: {
    language: "เลือกภาษา",
    theme: "เลือกธีม",
    hint: "เปลี่ยนทั้งสองอย่างได้ภายหลังที่เมนู “ฉัน”",
    next: "ดำเนินการต่อ",
  },
  en: {
    language: "Select language",
    theme: "Choose a theme",
    hint: "You can change both later in Me.",
    next: "Continue",
  },
  zh: {
    language: "选择语言",
    theme: "选择主题",
    hint: "稍后可在“我”中更改语言和主题。",
    next: "继续",
  },
};

function deviceLanguage() {
  for (const locale of navigator.languages) {
    const match = languageChoices.find(
      ({ code }) => code === locale.split("-")[0],
    );
    if (match) return match.code;
  }
  return "en";
}

export function FirstVisit({ children }: { children: ReactNode }) {
  const { hasChosenLanguage } = useI18n();
  return hasChosenLanguage ? children : <PreferencesPage />;
}

export function PreferencesPage({ onDone }: { onDone?: () => void }) {
  const { language, hasChosenLanguage, setLanguage } = useI18n();
  const { updateFields } = useOnboarding();
  const theme = useContext(ThemeContext);
  const controls = useContext(SelectThemeContext);
  const [locale, chooseLanguage] = useState(() =>
    hasChosenLanguage ? language : deviceLanguage(),
  );
  const [selected, chooseTheme] = useState(theme);
  const copy = labels[locale];
  const palette = themes[selected].palette;
  const preview = Object.fromEntries(
    Object.entries(palette).map(([key, value]) => ["--" + key, value]),
  ) as CSSProperties;

  function confirm() {
    controls?.select(selected);
    setLanguage(locale);
    updateFields({ preferredLanguage: locale });
    onDone?.();
  }

  return (
    <main className="first-visit" lang={locale} style={preview}>
      <div className="first-visit-body">
        <img src={wordmark} alt="C2T" className="first-visit-brand" />
        <section aria-labelledby="first-language">
          <h1 id="first-language">{copy.language}</h1>
          <div
            className="first-languages"
            role="radiogroup"
            aria-labelledby="first-language"
          >
            {languageChoices.map(({ code, label }) => (
              <label key={code} lang={code}>
                <input
                  type="radio"
                  className="sr-only"
                  name="locale"
                  checked={locale === code}
                  onChange={() => chooseLanguage(code)}
                />
                {label}
                <span aria-hidden>
                  {locale === code && <Check size={15} strokeWidth={3} />}
                </span>
              </label>
            ))}
          </div>
        </section>
        <section aria-labelledby="first-theme">
          <h2 id="first-theme">{copy.theme}</h2>
          <ThemeOptions
            language={locale}
            current={selected}
            select={chooseTheme}
            hintId="first-visit-hint"
          />
          <p id="first-visit-hint">{copy.hint}</p>
        </section>
        <Button
          size="lg"
          className="min-h-13 w-full text-[17px]"
          onClick={confirm}
        >
          {copy.next}
        </Button>
      </div>
    </main>
  );
}
