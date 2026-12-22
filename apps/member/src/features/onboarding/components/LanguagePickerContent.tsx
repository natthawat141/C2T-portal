import { useContext, useState } from "react";
import { Check, ChevronRight, Globe, X } from "lucide-react";
import type { Language } from "@/api/types";
import { languageChoices as choices } from "@/i18n/languages";
import { ThemeContext } from "@/shared/ui/appearance";
import { PreferenceScreen } from "./PreferenceScreen";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { useOnboarding } from "../state/onboarding";

export function LanguageButtons({
  label,
  current,
  onSelect,
}: {
  label: string;
  current?: Language;
  onSelect: (code: Language) => void;
}) {
  return (
    <div className="first-languages" role="group" aria-label={label}>
      {choices.map(({ code, symbol, label }) => {
        const selected = code === current;
        return (
          <button
            key={code}
            type="button"
            lang={code}
            onClick={() => onSelect(code)}
            aria-current={selected ? "true" : undefined}
          >
            <span className="c2t-language-symbol" aria-hidden="true">
              {symbol}
            </span>
            <span>{label}</span>
            {selected ? (
              <Check aria-hidden="true" size={22} />
            ) : (
              <ChevronRight aria-hidden="true" size={21} strokeWidth={1.6} />
            )}
          </button>
        );
      })}
    </div>
  );
}

export function EntryLanguageSwitcher() {
  const { language, t, setLanguage } = useI18n();
  const theme = useContext(ThemeContext);
  const { updateFields } = useOnboarding();
  const current = choices.find((item) => item.code === language);
  const [open, setOpen] = useState(false);

  function select(code: Language) {
    setLanguage(code);
    updateFields({ preferredLanguage: code });
    setOpen(false);
  }
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={t.login.changeLanguage}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 font-medium text-cuw-blue hover:bg-cuw-blue-soft"
        >
          <Globe aria-hidden="true" size={19} strokeWidth={1.5} />
          <span lang={language}>{current?.label}</span>
        </button>
      </DialogTrigger>
      <DialogContent
        className="c2t-language-dialog"
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <PreferenceScreen
          inDialog
          language={language}
          title={t.loginLanguage.navTitle}
          theme={theme}
          action={
            <button
              type="button"
              className="c2t-language-close"
              onClick={() => setOpen(false)}
              aria-label={t.common.close}
            >
              <X size={24} strokeWidth={1.6} />
            </button>
          }
        >
          <LanguageButtons
            label={t.login.changeLanguage}
            current={language}
            onSelect={select}
          />
        </PreferenceScreen>
      </DialogContent>
    </Dialog>
  );
}
