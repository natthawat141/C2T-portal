import { useNavigate } from "react-router";
import { LanguagePickerContent } from "@/components/pickers/LanguagePickerContent";

export default function OnboardingLanguagePage() {
  const navigate = useNavigate();
  const goBack = () => navigate("/onboarding/basic", { replace: true });
  return (
    <main>
      <LanguagePickerContent onDone={goBack} />
    </main>
  );
}
