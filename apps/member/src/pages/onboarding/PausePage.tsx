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
    value === "review"
  );
}

export default function PausePage() {
  const { t } = useI18n();
  const { draft } = useOnboarding();
  const [params] = useSearchParams();
  const navigate = useNavigate();

  const saved = params.get("step");
  const paramStep = saved === "privacy" ? "review" : saved;
  const targetStep = isPauseStep(paramStep) ? paramStep : draft.step;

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
      <PauseContent step={targetStep} onContinue={handleContinue} />
    </AdaptivePortalLayout>
  );
}
