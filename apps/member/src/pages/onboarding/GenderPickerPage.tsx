import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { GenderPickerContent } from "@/components/pickers/GenderPickerContent";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

export default function GenderPickerPage() {
  const { t } = useI18n();
  const { draft, setGender } = useOnboarding();
  const navigate = useNavigate();

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.gender.navTitle}
      onBack={() => navigate("/onboarding/basic")}
    >
      <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
        {t.gender.title}
      </h2>
      <GenderPickerContent
        selectedGender={draft.gender}
        initialSelfText={draft.genderSelfText}
        onSelectComplete={(gender, selfText) => {
          setGender(gender, selfText);
          navigate("/onboarding/basic");
        }}
      />
    </AdaptivePortalLayout>
  );
}
