import { UserRound } from "lucide-react";
import type { VisibilityOption } from "@/api/types";
import { profileChoices } from "@/shared/profileAudiences";
import { AudiencePicker } from "@/components/common/AudiencePicker";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";

export function ProfileVisibility({
  value,
  onChange,
  disabled,
}: {
  value: VisibilityOption;
  onChange: (value: VisibilityOption) => void;
  disabled?: boolean;
}) {
  const { t, language } = useI18n();
  const title = accountCopy[language].visibilityQuestion;
  return (
    <div>
      <AudiencePicker
        id="profile-visibility"
        title={title}
        label={title}
        icon={<UserRound size={20} />}
        value={value}
        choices={profileChoices}
        onChange={onChange}
        disabled={disabled}
      />
      <p
        aria-live="polite"
        className="text-[15px] leading-relaxed text-cuw-secondary"
      >
        {value === "hidden"
          ? t.review.visibilityHidden
          : t.review.visibilityShare}
      </p>
    </div>
  );
}
