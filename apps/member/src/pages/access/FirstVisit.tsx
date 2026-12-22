import { useContext, useState, type ReactNode } from "react";
import { ChevronLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import type { Language } from "@/api/types";
import { LanguageButtons } from "@/components/pickers/LanguagePickerContent";
import { PreferenceScreen } from "@/components/pickers/PreferenceScreen";
import { ThemeContext } from "@/shared/ui/appearance";
import { ThemeOptions } from "@/appearance/AppearancePicker";
import { SelectThemeContext } from "@/appearance/useAppearance";
import { useI18n } from "@/i18n";
import { languageChoices } from "@/i18n/languages";
import { useOnboarding } from "@/state/onboarding";
import { Button } from "@/components/ui/button";

const labels = {
  th: {
    language: "เลือกภาษา",
    theme: "เลือกธีม",
    back: "ย้อนกลับ",
    hint: "เปลี่ยนธีมได้ภายหลังที่เมนู “ฉัน”",
    next: "ดำเนินการต่อ",
  },
  en: {
    language: "Select language",
    theme: "Choose a theme",
    back: "Back",
    hint: "You can change your theme later in Me.",
    next: "Continue",
  },
  zh: {
    language: "选择语言",
    theme: "选择主题",
    back: "返回",
    hint: "稍后可在“我”中更改主题。",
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
  const navigate = useNavigate();
  const { search, state, hash } = useLocation();
  const params = new URLSearchParams(search);
  const themeFor = languageChoices.find(
    ({ code }) => code === params.get("themeFor"),
  )?.code;
  const [lastLanguage, chooseLanguage] = useState(
    () => themeFor ?? (hasChosenLanguage ? language : deviceLanguage()),
  );
  const [selected, chooseTheme] = useState(theme);
  const locale = themeFor ?? lastLanguage;
  const copy = labels[locale];
  const appearance = themeFor ? selected : theme;

  function openThemes(code: Language) {
    chooseLanguage(code);
    params.set("themeFor", code);
    navigate(
      { search: params.toString(), hash },
      { state: { ...state, fromLanguage: true } },
    );
  }

  function backToLanguages() {
    if (state?.fromLanguage) {
      navigate(-1);
      return;
    }
    params.delete("themeFor");
    navigate({ search: params.toString(), hash }, { replace: true, state });
  }

  function confirm() {
    // Committing the language earlier would skip the theme step on first launch.
    controls?.select(selected);
    setLanguage(locale);
    updateFields({ preferredLanguage: locale });
    if (onDone) onDone();
    else backToLanguages();
  }

  return (
    <PreferenceScreen
      language={locale}
      theme={appearance}
      title={themeFor ? copy.theme : copy.language}
      action={
        themeFor && (
          <button
            type="button"
            className="first-visit-back"
            onClick={backToLanguages}
          >
            <ChevronLeft aria-hidden size={22} />
            {copy.back}
          </button>
        )
      }
    >
      {themeFor ? (
        <div className="first-themes">
          <ThemeOptions
            language={locale}
            current={selected}
            select={chooseTheme}
            hintId="first-visit-hint"
          />
          <p id="first-visit-hint">{copy.hint}</p>
          <Button
            size="lg"
            className="min-h-13 w-full text-[17px]"
            onClick={confirm}
          >
            {copy.next}
          </Button>
        </div>
      ) : (
        <LanguageButtons label={copy.language} onSelect={openThemes} />
      )}
    </PreferenceScreen>
  );
}
