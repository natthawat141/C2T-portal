import { useRef, useState, type ReactNode } from "react";
import { Check, ChevronRight, Globe2, LockKeyhole, Users } from "lucide-react";
import type { ProfileAudience } from "@/api/community";
import { useI18n } from "@/i18n";
import { accountCopy, profileLabels } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";
import { socialCopy } from "@/i18n/social";
import { ResponsiveOverlay } from "./ResponsiveOverlay";

export function AudiencePicker<T extends ProfileAudience>({
  id,
  title,
  label,
  icon,
  subtitle,
  choices,
  value,
  onChange,
  disabled,
}: {
  id: string;
  title: string;
  label: string;
  icon: ReactNode;
  subtitle?: string;
  choices: readonly T[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const labels = profileLabels[language];
  const social = socialCopy[language];
  const options = {
    members_only: {
      label: copy.visibilityMembers,
      hint: social.clubHint,
      Icon: Globe2,
    },
    friends: {
      label: labels.friendsAudience,
      hint: social.friendsHint,
      Icon: Users,
    },
    hidden: {
      label: copy.visibilityHidden,
      hint: labels.privateHint,
      Icon: LockKeyhole,
    },
  };
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        id={id}
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="member-row flex w-full min-h-16 items-center gap-3 px-2 py-3 text-start text-cuw-navy max-[360px]:gap-2"
      >
        <span
          aria-hidden
          className="grid size-10 shrink-0 place-items-center rounded-full bg-cuw-blue-soft text-cuw-blue"
        >
          {icon}
        </span>
        <span className="min-w-0 flex-1 font-medium [overflow-wrap:anywhere]">
          {label}
          {subtitle && (
            <span className="block text-sm font-normal text-cuw-secondary">
              {subtitle}
            </span>
          )}
        </span>
        <span className="flex shrink-0 items-center gap-1 text-[15px] text-cuw-secondary">
          {options[value].label}
          <ChevronRight size={17} aria-hidden />
        </span>
      </button>
      <ResponsiveOverlay
        title={title}
        open={open}
        onOpenChange={setOpen}
        returnFocusRef={trigger}
        closeLabel={accountCopy[language].close}
      >
        <div className="space-y-1">
          {choices.map((choice) => {
            const { label: name, hint, Icon } = options[choice];
            const selected = choice === value;
            return (
              <button
                key={choice}
                type="button"
                aria-pressed={selected}
                className="member-row flex w-full items-center gap-3 p-3 text-start text-cuw-navy aria-pressed:bg-cuw-blue-soft aria-pressed:text-cuw-blue"
                onClick={() => {
                  if (!selected) onChange(choice);
                  setOpen(false);
                }}
              >
                <Icon aria-hidden size={22} />
                <span className="min-w-0 flex-1 font-semibold">
                  {name}
                  <span className="block text-sm font-normal text-cuw-secondary">
                    {hint}
                  </span>
                </span>
                {selected && <Check aria-hidden size={21} strokeWidth={2.5} />}
              </button>
            );
          })}
        </div>
      </ResponsiveOverlay>
    </>
  );
}
