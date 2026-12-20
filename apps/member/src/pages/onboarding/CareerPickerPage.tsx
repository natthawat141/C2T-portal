import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { CareerPickerContent } from "@/components/pickers/CareerPickerContent";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

export default function CareerPickerPage() {
  const { t } = useI18n();
  const { draft, setCareer } = useOnboarding();
  const navigate = useNavigate();

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.careerPicker.navTitle}
      onBack={() => navigate("/onboarding/work")}
    >
      <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
        {t.careerPicker.title}
      </h2>
      <CareerPickerContent
        selectedCareer={draft.career}
        onSelect={(career) => {
          setCareer(career);
          navigate("/onboarding/work");
        }}
      />
    </AdaptivePortalLayout>
  );
}
