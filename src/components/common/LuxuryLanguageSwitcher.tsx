import { useState } from "react";
import { Check, ChevronRight, Globe } from "lucide-react";
import { toast } from "sonner";
import type { Language } from "@/api/types";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

const LANG_OPTIONS: Array<{
  code: Language;
  editorialCode: string;
  label: string;
  langAttr: string;
}> = [
  { code: "th", editorialCode: "TH", label: "ภาษาไทย", langAttr: "th" },
  { code: "en", editorialCode: "EN", label: "English", langAttr: "en" },
  { code: "zh", editorialCode: "中文", label: "简体中文", langAttr: "zh-Hans" },
];

export function LuxuryLanguageSwitcher({
  compact = false,
  rowLabel,
  onAfterSelect,
}: {
  compact?: boolean;
  rowLabel?: string;
  onAfterSelect?: (code: Language) => void;
}) {
  const { language, setLanguage, t } = useI18n();
  const isDesktop = useMediaQuery("(min-width: 768px)");
  const [open, setOpen] = useState(false);

  const currentOpt =
    LANG_OPTIONS.find((opt) => opt.code === language) ?? LANG_OPTIONS[0];

  function handleSelect(code: Language) {
    setLanguage(code);
    onAfterSelect?.(code);
    setOpen(false);
    toast.success(t.rail.languageChanged);
  }

  const trigger = (
    <button
      type="button"
      aria-label={rowLabel ? undefined : t.login.changeLanguage}
      aria-expanded={open}
      title={currentOpt.label}
      className={
        rowLabel
          ? "flex min-h-14 w-full items-center gap-3 py-2 font-medium text-cuw-navy hover:text-cuw-blue"
          : cn(
              "group relative inline-flex h-11 gap-1 px-2 items-center justify-center rounded-full border-0 bg-transparent text-[#5B697C] hover:bg-[#1B2E4B]/[0.06] hover:text-[var(--action-primary-bg)] focus:outline-none focus-visible:shadow-[0_0_0_2px_#ffffff,0_0_0_3.5px_rgba(27,46,75,0.45)] transition-colors duration-200 cursor-pointer shrink-0",
              compact && "px-1",
              open &&
                "bg-[var(--brand-accent-soft)] text-[var(--action-primary-bg)]",
            )
      }
    >
      <Globe
        aria-hidden="true"
        strokeWidth={1.5}
        className={
          rowLabel
            ? "size-[21px] shrink-0 text-cuw-blue"
            : "size-[18px] shrink-0"
        }
      />
      {rowLabel ? (
        <>
          <span className="flex flex-1 flex-wrap justify-between gap-x-2">
            <span>{rowLabel}</span>
            <span
              className="text-[15px] font-normal text-cuw-secondary"
              lang={currentOpt.langAttr}
            >
              {currentOpt.label}
            </span>
          </span>
          <ChevronRight
            size={18}
            className="shrink-0 text-cuw-secondary"
            aria-hidden="true"
          />
        </>
      ) : (
        <span className="text-sm font-semibold" lang={currentOpt.langAttr}>
          {currentOpt.editorialCode}
        </span>
      )}
    </button>
  );

  const panelBody = (
    <div className="flex flex-col">
      <div className="px-4 py-3 text-left">
        <p className="m-0 text-[14.5px] font-semibold text-cuw-navy">
          {t.loginLanguage.navTitle}
        </p>
      </div>

      <Separator className="bg-[var(--border-hairline)]" />

      <div
        role="group"
        aria-label={t.login.changeLanguage}
        className="flex flex-col gap-1 py-2 px-2.5"
      >
        {LANG_OPTIONS.map((opt) => {
          const isSelected = language === opt.code;
          return (
            <button
              key={opt.code}
              type="button"
              aria-pressed={isSelected}
              aria-label={`${opt.editorialCode} ${opt.label}`}
              onClick={() => handleSelect(opt.code)}
              className="cuw-lang-choice min-h-[48px] w-full flex items-center justify-between gap-3 rounded-[8px] px-3.5 py-2.5 cursor-pointer"
            >
              <span className="inline-flex items-baseline gap-3.5">
                <span
                  lang={opt.langAttr}
                  className={cn(
                    "cuw-lang-choice-text w-10 text-left shrink-0",
                    opt.code === "zh"
                      ? "text-[16px] font-medium"
                      : "font-serif-editorial text-[20px] tracking-[0.06em] font-medium",
                  )}
                >
                  {opt.editorialCode}
                </span>
                <span
                  lang={opt.langAttr}
                  className="text-base font-normal text-left"
                >
                  {opt.label}
                </span>
              </span>
              {isSelected && (
                <Check
                  aria-hidden="true"
                  className="size-4 shrink-0 text-[var(--brand-accent)]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="px-4 py-2.5 border-t border-[var(--border-hairline)] text-left">
        <span className="text-[14px] text-muted-foreground">
          {t.loginLanguage.currentBadge}:{" "}
          <strong className="font-medium text-cuw-navy">
            {currentOpt.label}
          </strong>
        </span>
      </div>
    </div>
  );

  if (isDesktop) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent
          align="end"
          sideOffset={8}
          className="w-[264px] p-0 rounded-[12px] border-[var(--border-hairline)] bg-white shadow-[0_18px_40px_-14px_rgba(17,28,46,0.18)] overflow-hidden"
        >
          {panelBody}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Drawer open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="bg-white">
        <DrawerHeader className="sr-only">
          <DrawerTitle>{t.loginLanguage.navTitle}</DrawerTitle>
          <DrawerDescription>{t.languagePicker.subtitle}</DrawerDescription>
        </DrawerHeader>
        <div className="pb-[max(1rem,env(safe-area-inset-bottom))]">
          {panelBody}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
