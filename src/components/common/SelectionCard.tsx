import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SelectionCard({
  label,
  description,
  icon,
  selected,
  onSelect,
}: {
  label: string;
  description?: string;
  icon?: ReactNode;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "min-h-[52px] w-full px-3.5 py-2.5 rounded-xl border flex items-center gap-3 text-left cursor-pointer transition-colors shrink-0 active:scale-[0.995]",
        selected
          ? "bg-accent border-primary text-foreground"
          : "bg-card border-border text-foreground hover:bg-muted/70",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-5 shrink-0 rounded-full border-[1.5px] flex items-center justify-center transition-colors",
          selected ? "border-primary" : "border-cuw-muted",
        )}
      >
        {selected && <span className="size-2.5 rounded-full bg-primary" />}
      </span>

      {icon && (
        <span
          aria-hidden="true"
          className={cn(
            "shrink-0 flex items-center justify-center",
            selected ? "text-primary" : "text-muted-foreground",
          )}
        >
          {icon}
        </span>
      )}

      <span className="flex-1 min-w-0 flex flex-col gap-0.5">
        <span className="text-[14px] leading-[21px] font-medium text-foreground">
          {label}
        </span>
        {description && (
          <span className="text-[12px] leading-[17px] text-muted-foreground">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}

export interface SelectionOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

export function SelectionList<T extends string>({
  ariaLabel,
  options,
  selectedValue,
  onSelect,
}: {
  ariaLabel: string;
  options: SelectionOption<T>[];
  selectedValue: T;
  onSelect: (value: T) => void;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="flex flex-col gap-2.5 w-full"
    >
      {options.map((opt) => (
        <SelectionCard
          key={opt.value}
          label={opt.label}
          description={opt.description}
          icon={opt.icon}
          selected={opt.value === selectedValue}
          onSelect={() => onSelect(opt.value)}
        />
      ))}
    </div>
  );
}
