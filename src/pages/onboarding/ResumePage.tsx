import { RotateCcw } from "lucide-react";
import { useNavigate } from "react-router";
import type { OnboardingStep } from "@/api/types";
import sinoThaiWelcomeArrival from "@/assets/art/sino-thai-welcome-arrival.png";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

export default function ResumePage() {
  const { t } = useI18n();
  const { draft } = useOnboarding();
  const navigate = useNavigate();

  const resumeStep: OnboardingStep = draft.pausedAtStep ?? draft.step;

  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.resume.navTitle}
      panelImage={sinoThaiWelcomeArrival}
      contentWidth="wide"
    >
      <div className="flex flex-col items-center text-center gap-5 w-full">
        <div className="size-12 rounded-[12px] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-cuw-navy flex items-center justify-center shrink-0">
          <RotateCcw className="size-5" />
        </div>

        <div className="flex flex-col gap-2 w-full items-center">
          <h2 className="m-0 text-[26px] leading-[34px] font-semibold tracking-[-0.01em] text-cuw-navy">
            {t.resume.title}
          </h2>
          <Badge
            variant="outline"
            className="bg-[var(--surface-subtle)] text-cuw-navy border-[var(--border-hairline)] px-3 py-1 text-[12.5px] font-medium"
          >
            {t.resume.draftPrefix} {t.stepNames[resumeStep]}
          </Badge>
        </div>

        <p className="m-0 text-[14px] leading-[21px] text-muted-foreground max-w-md">
          {t.resume.note}
        </p>

        <div className="flex flex-col items-center gap-2 w-full pt-1">
          <Button
            type="button"
            size="lg"
            onClick={() => navigate(`/onboarding/${resumeStep}`)}
            className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[240px]"
          >
            {t.resume.continueAction}
          </Button>
          <Button
            type="button"
            variant="link"
            size="sm"
            onClick={() => navigate("/login")}
            className="h-9 text-[13.5px] font-medium text-slate-600 hover:text-cuw-navy"
          >
            {t.resume.backToLogin}
          </Button>
        </div>
      </div>
    </AdaptivePortalLayout>
  );
}
