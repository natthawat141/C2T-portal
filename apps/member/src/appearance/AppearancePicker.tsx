import { useContext, useState } from "react";
import { CalendarDays, Check, Palette } from "lucide-react";
import { useI18n } from "@/i18n";
import { ThemeContext, themes, type ThemeId } from "@/shared/ui/appearance";
import { SelectThemeContext } from "./useAppearance";
import "./AppearancePicker.css";

const labels = {
  th: {
    title: "รูปลักษณ์",
    hint: "เลือกธีมได้ทันที ใช้เฉพาะบัญชีนี้ในเบราว์เซอร์นี้",
    temporary: "ใช้ธีมนี้ได้ชั่วคราว เบราว์เซอร์ไม่อนุญาตให้บันทึก",
  },
  en: {
    title: "Appearance",
    hint: "Tap a theme to apply it. Your choice is saved for this account in this browser.",
    temporary: "This theme is temporary. Your browser blocked saving it.",
  },
  zh: {
    title: "外观",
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

export function AppearancePicker() {
  const { language } = useI18n();
  const labelsForLanguage = labels[language];
  const current = useContext(ThemeContext);
  const select = useContext(SelectThemeContext);
  const [temporary, setTemporary] = useState(false);
  if (!select) return null;
  return (
    <section id="appearance" aria-labelledby="appearance-title">
      <h2 id="appearance-title">
        <Palette aria-hidden size={21} />
        {labelsForLanguage.title}
      </h2>
      <div
        className="appearance-choices"
        role="radiogroup"
        aria-labelledby="appearance-title"
        aria-describedby="appearance-hint"
      >
        {(Object.keys(themes) as ThemeId[]).map((theme) => (
          <label key={theme} className="appearance-option">
            <input
              type="radio"
              className="sr-only"
              name="appearance"
              value={theme}
              checked={current === theme}
              onChange={() => setTemporary(!select(theme))}
            />
            <ThemePreview theme={theme} />
            <span className="appearance-caption">
              {themes[theme].name}
              <span aria-hidden>
                {current === theme && <Check size={15} strokeWidth={3} />}
              </span>
            </span>
          </label>
        ))}
      </div>
      <p id="appearance-hint" role="status">
        {temporary ? labelsForLanguage.temporary : labelsForLanguage.hint}
      </p>
    </section>
  );
}
