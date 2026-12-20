import {
  BadgeCheck,
  Briefcase,
  Building2,
  Landmark,
  MoreHorizontal,
  Shield,
  UserCheck,
} from "lucide-react";
import type { CareerOption } from "@/api/types";
import {
  SelectionList,
  type SelectionOption,
} from "@/components/common/SelectionCard";
import { useI18n } from "@/i18n";

const CAREER_META: Array<{
  value: CareerOption;
  icon: typeof Building2;
}> = [
  { value: "owner", icon: Building2 },
  { value: "executive", icon: Briefcase },
  { value: "government", icon: Landmark },
  { value: "military", icon: Shield },
  { value: "police", icon: BadgeCheck },
  { value: "professional", icon: UserCheck },
  { value: "other", icon: MoreHorizontal },
];

export function CareerPickerContent({
  selectedCareer,
  onSelect,
}: {
  selectedCareer: CareerOption;
  onSelect: (career: CareerOption) => void;
}) {
  const { t } = useI18n();

  const options: SelectionOption<CareerOption>[] = CAREER_META.map(
    ({ value, icon: IconComp }) => ({
      value,
      label: t.careerPicker.options[value],
      icon: <IconComp className="size-4" />,
    }),
  );

  return (
    <div className="flex flex-col gap-3 w-full">
      <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
        {t.careerPicker.subtitle}
      </p>
      <SelectionList
        ariaLabel={t.careerPicker.title}
        options={options}
        selectedValue={selectedCareer}
        onSelect={onSelect}
      />
      <p className="m-0 text-[12px] leading-[18px] text-muted-foreground">
        {t.careerPicker.note}
      </p>
    </div>
  );
}
