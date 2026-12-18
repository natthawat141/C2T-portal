import { useNavigate, useSearchParams } from "react-router";
import type { OnboardingStep } from "@/api/types";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { PauseContent } from "@/components/pickers/PauseContent";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

function isPauseStep(value: string | null): value is OnboardingStep {
  return (
    value === "basic" ||
    value === "work" ||
    value === "interests" ||
    value === "privacy"
  );
}

export default function PausePage() {
  const { t } = useI18n();
  const { draft, saveAndExit } = useOnboarding();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const paramStep = params.get("step");
  const targetStep: OnboardingStep = isPauseStep(paramStep)
    ? paramStep
    : draft.step === "review"
      ? "privacy"
      : draft.step;

  async function handleSaveAndExit() {
    await saveAndExit(targetStep);
    navigate("/login");
  }

  function handleContinue() {
    navigate(`/onboarding/${targetStep}`);
  }

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.pause.navTitle}
      showLivePreview={false}
      onBack={handleContinue}
    >
      <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
        {t.pause.title}
      </h2>
      <PauseContent
        step={targetStep}
        onSaveAndExit={handleSaveAndExit}
        onContinue={handleContinue}
      />
    </AdaptivePortalLayout>
  );
}
