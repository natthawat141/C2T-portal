import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "../components/AdaptivePortalLayout";
import { GenderPickerContent } from "../components/GenderPickerContent";
import { useI18n } from "@/i18n";
import { useOnboarding } from "../state/onboarding";

export default function GenderSelfPage() {
  const { t } = useI18n();
  const { draft, setGender } = useOnboarding();
  const navigate = useNavigate();

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.gender.selfNavTitle}
      onBack={() => navigate("/onboarding/gender")}
    >
      <GenderPickerContent
        selectedGender={draft.gender}
        initialSelfText={draft.genderSelfText}
        initialSubStep="self"
        onSelectComplete={(gender, selfText) => {
          setGender(gender, selfText);
          navigate("/onboarding/basic");
        }}
      />
    </AdaptivePortalLayout>
  );
}
