import { useContext, useRef, useState } from "react";
import { CalendarDays, Check, ChevronRight, Palette } from "lucide-react";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { ThemeContext, themes, type ThemeId } from "@/shared/ui/appearance";
import { SelectThemeContext } from "./useAppearance";
import "./AppearancePicker.css";

const labels = {
  th: {
    title: "ธีมแอป",
    ruby: "แดงทอง",
    done: "เสร็จสิ้น",
    hint: "เลือกธีมได้ทันที ใช้เฉพาะบัญชีนี้ในเบราว์เซอร์นี้",
    temporary: "ใช้ธีมนี้ได้ชั่วคราว เบราว์เซอร์ไม่อนุญาตให้บันทึก",
  },
  en: {
    title: "App theme",
    ruby: themes.ruby.name,
    done: "Done",
    hint: "Tap a theme to apply it. Your choice is saved for this account in this browser.",
    temporary: "This theme is temporary. Your browser blocked saving it.",
  },
  zh: {
    title: "应用主题",
    ruby: "红金",
    done: "完成",
    hint: "点按即可切换主题。仅在此浏览器中为当前账号保存。",
    temporary: "浏览器不允许保存，当前主题仅临时生效。",
  },
};

function ThemePreview({ theme }: { theme: ThemeId }) {
  return (
    <span className="appearance-preview" data-preview={theme} aria-hidden>
      <span className="preview-bar">
        <i />
        <i />
        <i />
      </span>
      <span className="preview-feature">
        <CalendarDays />
        <span>
          <i />
          <i />
        </span>
      </span>
      <span className="preview-contact">
        <i />
        <i />
        <i />
      </span>
    </span>
  );
}

export function ThemeOptions({
  language,
  current,
  select,
  hintId,
}: {
  language: keyof typeof labels;
  current: ThemeId;
  select: (theme: ThemeId) => void;
  hintId?: string;
}) {
  const labelsForLanguage = labels[language];
  return (
    <div
      className="appearance-choices"
      role="radiogroup"
      aria-label={labelsForLanguage.title}
      aria-describedby={hintId}
    >
      {(Object.keys(themes) as ThemeId[]).map((theme) => (
        <label key={theme} className="appearance-option">
          <input
            type="radio"
            className="sr-only"
            name="appearance"
            value={theme}
            checked={current === theme}
            onChange={() => select(theme)}
          />
          <ThemePreview theme={theme} />
          <span className="appearance-caption">
            {theme === "ruby" ? labelsForLanguage.ruby : themes[theme].name}
            <span aria-hidden>
              {current === theme && <Check size={15} strokeWidth={3} />}
            </span>
          </span>
        </label>
      ))}
    </div>
  );
}

function AppearanceChoices() {
  const { language } = useI18n();
  const labelsForLanguage = labels[language];
  const current = useContext(ThemeContext);
  const controls = useContext(SelectThemeContext);
  if (!controls) return null;
  return (
    <div>
      <ThemeOptions
        language={language}
        current={current}
        select={controls.select}
        hintId="appearance-hint"
      />
      <p id="appearance-hint" role="status">
        {controls.temporary
          ? labelsForLanguage.temporary
          : labelsForLanguage.hint}
      </p>
    </div>
  );
}

export function AppearancePicker() {
  const { language } = useI18n();
  const controls = useContext(SelectThemeContext);
  if (!controls) return null;
  return (
    <section id="appearance" aria-labelledby="appearance-title">
      <h2 id="appearance-title">
        <Palette aria-hidden size={21} />
        {labels[language].title}
      </h2>
      <AppearanceChoices />
    </section>
  );
}

export function AppearanceShortcut() {
  const { language } = useI18n();
  const { title, done } = labels[language];
  const current = useContext(ThemeContext);
  const controls = useContext(SelectThemeContext);
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  if (!controls) return null;
  return (
    <>
      <button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className="flex w-full min-h-14 items-center gap-3 py-2 font-medium text-cuw-navy hover:text-cuw-blue"
      >
        <Palette size={21} className="shrink-0 text-cuw-blue" aria-hidden />
        {title}
        <span className="ms-auto text-[15px] font-normal text-cuw-secondary">
          {current === "ruby" ? labels[language].ruby : themes[current].name}
        </span>
        <ChevronRight
          size={18}
          className="shrink-0 text-cuw-secondary"
          aria-hidden
        />
      </button>
      <ResponsiveOverlay
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={trigger}
        title={title}
      >
        <AppearanceChoices />
        <Button type="button" onClick={() => setOpen(false)}>
          {done}
        </Button>
      </ResponsiveOverlay>
    </>
  );
}
