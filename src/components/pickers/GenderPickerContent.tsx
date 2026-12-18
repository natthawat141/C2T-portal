import { useState } from "react";
import type { GenderOption } from "@/api/types";
import {
  SelectionList,
  type SelectionOption,
} from "@/components/common/SelectionCard";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useI18n } from "@/i18n";

export function GenderPickerContent({
  selectedGender,
  initialSelfText,
  initialSubStep = "list",
  onSelectComplete,
}: {
  selectedGender: GenderOption;
  initialSelfText: string;
  initialSubStep?: "list" | "self";
  onSelectComplete: (gender: GenderOption, selfText?: string) => void;
}) {
  const { t } = useI18n();
  const [subStep, setSubStep] = useState<"list" | "self">(initialSubStep);
  const [selfText, setSelfText] = useState(initialSelfText);

  const options: SelectionOption<GenderOption>[] = [
    { value: "male", label: t.gender.male },
    { value: "female", label: t.gender.female },
    { value: "self", label: t.gender.self },
    { value: "unspecified", label: t.gender.unspecified },
  ];

  function handlePick(value: GenderOption) {
    if (value === "self") {
      setSubStep("self");
      return;
    }
    onSelectComplete(value, "");
  }

  if (subStep === "self") {
    return (
      <div className="flex flex-col gap-4 w-full">
        <div className="flex flex-col gap-1">
          <p className="m-0 text-[18px] leading-[26px] font-medium text-cuw-navy">
            {t.gender.selfTitle}
          </p>
          <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
            {t.gender.selfSubtitle}
          </p>
        </div>

        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="gender-self-input">
              {t.gender.selfInputLabel}
            </FieldLabel>
            <Input
              id="gender-self-input"
              placeholder={t.gender.selfInputPlaceholder}
              value={selfText}
              onChange={(e) => setSelfText(e.target.value)}
              className="h-12 rounded-xl bg-muted border-border text-[16px]"
            />
            <FieldDescription>{t.gender.selfNote}</FieldDescription>
          </Field>
        </FieldGroup>

        <div className="flex flex-col sm:flex-row-reverse gap-2.5 pt-1">
          <Button
            size="lg"
            className="h-12 rounded-xl sm:flex-1 text-[16px]"
            onClick={() => {
              const trimmed = selfText.trim();
              if (trimmed) {
                onSelectComplete("self", trimmed);
              } else {
                onSelectComplete("unspecified", "");
              }
            }}
          >
            {t.common.save}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="h-12 rounded-xl sm:flex-1 text-[15px]"
            onClick={() => onSelectComplete("unspecified", "")}
          >
            {t.gender.selfSkip}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full">
      <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
        {t.gender.subtitle}
      </p>
      <SelectionList
        ariaLabel={t.gender.title}
        options={options}
        selectedValue={selectedGender}
        onSelect={handlePick}
      />
    </div>
  );
}
