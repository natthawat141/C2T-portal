import { useState, type ReactNode } from "react";
import { Check, ChevronRight, Globe, X } from "lucide-react";
import type { Language } from "@/api/types";
import { useAppearance } from "@/appearance/useAppearance";
import bridge from "@/assets/art/c2t-bridge.webp";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";
import "./LanguagePickerContent.css";

const choices = [
  { code: "th", symbol: "TH", label: "ภาษาไทย" },
  { code: "en", symbol: "EN", label: "English" },
  { code: "zh", symbol: "中文", label: "简体中文" },
] as const;

export function LanguagePickerContent({
  onDone,
  inDialog = false,
}: {
  onDone?: () => void;
  inDialog?: boolean;
}) {
  const { language, hasChosenLanguage, setLanguage, t } = useI18n();
  const showArtwork = useAppearance() === "classic";
  const { updateFields } = useOnboarding();
  function select(code: Language) {
    setLanguage(code);
    updateFields({ preferredLanguage: code });
    onDone?.();
  }
  const heading = (
    <h1 className="font-serif-editorial">{t.loginLanguage.navTitle}</h1>
  );
  return (
    <div className="c2t-language">
      {showArtwork && (
        <img
          className="c2t-language-art"
          src={bridge}
          alt=""
          fetchPriority="high"
        />
      )}
      {hasChosenLanguage && onDone && (
        <button
          type="button"
          className="c2t-language-close"
          onClick={onDone}
          aria-label={t.common.close}
        >
          <X size={24} strokeWidth={1.6} />
        </button>
      )}
      <div className="c2t-language-body">
        <img src={wordmark} className="c2t-language-brand" alt={t.brand} />
        {inDialog ? <DialogTitle asChild>{heading}</DialogTitle> : heading}
        <div
          role="group"
          aria-label={t.login.changeLanguage}
          className="c2t-language-options"
        >
          {choices.map(({ code, symbol, label }) => {
            const selected = hasChosenLanguage && code === language;
            return (
              <button
                key={code}
                type="button"
                lang={code}
                onClick={() => select(code)}
                aria-current={selected ? "true" : undefined}
              >
                <span className="c2t-language-symbol" aria-hidden="true">
                  {symbol}
                </span>
                <span>{label}</span>
                {selected ? (
                  <Check aria-hidden="true" size={22} />
                ) : (
                  <ChevronRight
                    aria-hidden="true"
                    size={21}
                    strokeWidth={1.6}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ChooseLanguageFirst({ children }: { children: ReactNode }) {
  const { hasChosenLanguage } = useI18n();
  return hasChosenLanguage ? (
    children
  ) : (
    <main>
      <LanguagePickerContent />
    </main>
  );
}

export function EntryLanguageSwitcher({
  compact = false,
}: {
  compact?: boolean;
}) {
  const { language, t } = useI18n();
  const current = choices.find((item) => item.code === language);
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <button
          type="button"
          aria-label={t.login.changeLanguage}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-2 font-medium text-cuw-blue hover:bg-cuw-blue-soft"
        >
          <Globe aria-hidden="true" size={19} strokeWidth={1.5} />
          {compact ? (
            <span lang={language} className="max-[359px]:hidden">
              {language === "zh" ? "中文" : language.toUpperCase()}
            </span>
          ) : (
            <>
              <span lang={language} className="max-[365px]:hidden">
                {current?.label}
              </span>
              <span lang={language} className="min-[365px]:hidden">
                {current?.symbol}
              </span>
            </>
          )}
        </button>
      </DialogTrigger>
      <DialogContent
        className="c2t-language-dialog"
        showCloseButton={false}
        aria-describedby={undefined}
      >
        <LanguagePickerContent inDialog onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}
