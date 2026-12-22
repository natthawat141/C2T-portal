import { useRef, useState } from "react";
import { Check, ListFilter } from "lucide-react";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";
import { filters, type InboxFilter } from "@/shared/inboxModel";
import { cn } from "@/lib/utils";

export function InboxFilters({
  filter,
  onChange,
  hasCategories,
}: {
  filter: InboxFilter;
  onChange: (filter: InboxFilter) => void;
  hasCategories: boolean;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const byKind = filter !== "all" && filter !== "unread";
  const tab =
    "relative flex min-h-12 min-w-11 cursor-pointer items-center justify-center gap-1.5 px-2 text-[15px] font-medium whitespace-nowrap text-cuw-secondary transition-colors before:absolute before:inset-x-2 before:bottom-0 before:h-0.5 before:rounded-t-full focus-visible:-outline-offset-2 aria-pressed:font-semibold aria-pressed:text-cuw-blue aria-pressed:before:bg-cuw-blue hover:text-cuw-blue";

  return (
    <>
      <div
        role="group"
        aria-label={copy.filterLabel}
        className="inbox-filters mt-1 -mx-1 flex items-center"
      >
        {(["all", "unread"] as const).map((item) => (
          <button
            key={item}
            type="button"
            aria-pressed={filter === item}
            onClick={() => onChange(item)}
            className={tab}
          >
            {copy[item]}
          </button>
        ))}
        {hasCategories && (
          <button
            type="button"
            ref={button}
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-pressed={byKind}
            onClick={() => setOpen(true)}
            className={cn(tab, "ml-auto")}
          >
            <ListFilter aria-hidden size={18} />
            {byKind
              ? filter === "announcements"
                ? copy.newsShort
                : copy[filter]
              : copy.filter}
          </button>
        )}
      </div>
      {hasCategories && (
        <ResponsiveOverlay
          open={open}
          onOpenChange={setOpen}
          title={copy.filterLabel}
          returnFocusRef={button}
          closeLabel={copy.close}
        >
          <div className="space-y-1">
            {filters.map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={filter === item}
                className="flex min-h-12 w-full items-center justify-between gap-2 rounded-xl px-3 text-left text-base text-cuw-navy hover:bg-cuw-surface aria-pressed:bg-cuw-blue-soft aria-pressed:font-semibold aria-pressed:text-cuw-blue"
                onClick={() => {
                  onChange(item);
                  setOpen(false);
                }}
              >
                {copy[item]}
                {filter === item && <Check size={20} aria-hidden />}
              </button>
            ))}
          </div>
        </ResponsiveOverlay>
      )}
    </>
  );
}
