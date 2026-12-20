import type { ComponentProps } from "react";
import { CircleX, type LucideIcon } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";

type EntryInputProps = ComponentProps<typeof Input> & {
  icon: LucideIcon;
  onClear?: () => void;
};

export function EntryInput({ icon: Icon, onClear, ...props }: EntryInputProps) {
  const { language } = useI18n();
  const clearLabel = { en: "Clear field", th: "ล้างข้อความ", zh: "清空输入" }[
    language
  ];
  return (
    <div className="c2t-entry-input">
      <Icon aria-hidden="true" size={21} strokeWidth={1.75} />
      <Input {...props} />
      {onClear && (
        <button
          type="button"
          aria-label={clearLabel}
          aria-controls={props.id}
          disabled={props.disabled}
          onClick={onClear}
        >
          <CircleX aria-hidden="true" size={20} />
        </button>
      )}
    </div>
  );
}
