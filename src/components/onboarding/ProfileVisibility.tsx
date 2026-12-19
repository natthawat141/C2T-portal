import type { VisibilityOption } from "@/api/types";
import { Field, FieldLabel } from "@/components/ui/field";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";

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
  const copy = communityCopy[language];
  return (
    <Field className="min-w-0 gap-2">
      <FieldLabel
        htmlFor="profile-visibility"
        className="font-medium text-cuw-navy"
      >
        {accountCopy[language].visibilityQuestion}
      </FieldLabel>
      <ChoiceSelect<VisibilityOption>
        id="profile-visibility"
        value={value}
        disabled={disabled}
        onValueChange={onChange}
        options={[
          { value: "hidden", label: copy.visibilityHidden },
          { value: "members_only", label: copy.visibilityMembers },
        ]}
      />
      <p
        aria-live="polite"
        className="text-[15px] leading-relaxed text-cuw-secondary"
      >
        {value === "hidden"
          ? t.review.visibilityHidden
          : t.review.visibilityShare}
      </p>
    </Field>
  );
}
