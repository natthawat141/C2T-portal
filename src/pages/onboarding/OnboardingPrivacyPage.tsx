import { useEffect, useState } from "react";
import { ChevronRight } from "lucide-react";
import { useNavigate, useLocation } from "react-router";
import type { OnboardingStep, VisibilityOption } from "@/api/types";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { DataPurposeContent } from "@/components/pickers/DataPurposeContent";
import { PauseContent } from "@/components/pickers/PauseContent";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { useOnboarding } from "@/state/onboarding";

export default function OnboardingPrivacyPage() {
  const { t } = useI18n();
  const { draft, setStep, setVisibility, saveAndExit } = useOnboarding();
  const navigate = useNavigate();
  const { state } = useLocation();

  const [dataOpen, setDataOpen] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);

  useEffect(() => {
    setStep("privacy");
  }, [setStep]);

  const options: Array<{ value: VisibilityOption; label: string }> = [
    { value: "members_only", label: t.privacy.optionShare },
    { value: "hidden", label: t.privacy.optionHidden },
  ];

  function handleStepNavigate(target: OnboardingStep) {
    navigate(`/onboarding/${target}`, { state });
  }

  return (
    <>
      <AdaptivePortalLayout
        variant="onboarding"
        navTitle={t.privacy.navTitle}
        activeStepperKey="privacy"
        onNavigateStep={handleStepNavigate}
        onBack={() =>
          navigate(
            state?.fromBasic ? "/onboarding/basic" : "/onboarding/interests",
          )
        }
        onPause={() => setPauseOpen(true)}
        footer={
          <Button
            type="button"
            size="lg"
            onClick={() => navigate("/onboarding/review", { state })}
            className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[180px]"
          >
            {t.privacy.submit}
          </Button>
        }
      >
        <div className="flex flex-col gap-1 w-full">
          <h2 className="m-0 text-[22px] sm:text-[24px] leading-[32px] font-semibold text-cuw-navy">
            {t.privacy.title}
          </h2>
          <p className="m-0 text-[15px] leading-6 text-muted-foreground">
            {t.privacy.subtitle}
          </p>
        </div>

        <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 rounded-[12px] flex flex-col gap-1.5 w-full">
          <p className="m-0 text-base font-medium text-cuw-navy">
            {t.privacy.clubBasicTitle}
          </p>
          <p className="m-0 text-[15px] leading-6 text-muted-foreground">
            {t.privacy.clubBasicBody}
          </p>
        </div>

        <div className="flex flex-col gap-2.5 w-full">
          <p className="m-0 text-base font-medium text-cuw-navy">
            {t.privacy.visibilitySectionTitle}
          </p>

          <RadioGroup
            value={draft.visibility}
            onValueChange={(val) => setVisibility(val as VisibilityOption)}
            aria-label={t.privacy.visibilitySectionTitle}
            className="flex flex-col gap-2.5"
          >
            {options.map((opt) => {
              const selected = draft.visibility === opt.value;
              const id = `privacy-visibility-${opt.value}`;
              return (
                <Label
                  key={opt.value}
                  htmlFor={id}
                  className={cn(
                    "min-h-[52px] w-full px-4 py-3 rounded-[8px] border flex items-center gap-3 cursor-pointer transition-all font-normal",
                    selected
                      ? "bg-cuw-blue-soft border-cuw-blue shadow-[0_1px_2px_rgba(17,28,46,0.05)]"
                      : "bg-white border-[var(--border-control)] hover:border-[var(--border-strong)] hover:bg-[#FAFBFD]",
                  )}
                >
                  <RadioGroupItem id={id} value={opt.value} />
                  <span className="flex-1 min-w-0 text-base font-medium text-cuw-navy">
                    {opt.label}
                  </span>
                </Label>
              );
            })}
          </RadioGroup>
        </div>

        <div className="bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-4 rounded-[12px] flex flex-col gap-1.5 w-full">
          <p className="m-0 text-base font-medium text-cuw-navy">
            {t.privacy.privateCareTitle}
          </p>
          <p className="m-0 text-[15px] leading-6 text-muted-foreground">
            {t.privacy.privateCareBody1}
          </p>
          <p className="m-0 text-[15px] leading-6 text-muted-foreground">
            {t.privacy.privateCareBody2}
          </p>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => setDataOpen(true)}
          className="h-11 w-full justify-between px-4 text-base font-medium text-[var(--brand-accent)]"
        >
          <span>{t.privacy.dataPurposeLink}</span>
          <ChevronRight
            aria-hidden="true"
            className="size-4 text-muted-foreground shrink-0"
          />
        </Button>
      </AdaptivePortalLayout>

      <ResponsiveOverlay
        open={dataOpen}
        onOpenChange={setDataOpen}
        title={t.dataPurpose.title}
      >
        <DataPurposeContent onClose={() => setDataOpen(false)} />
      </ResponsiveOverlay>

      <ResponsiveOverlay
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        title={t.pause.title}
      >
        <PauseContent
          step="privacy"
          onSaveAndExit={async () => {
            await saveAndExit("privacy");
            setPauseOpen(false);
            navigate("/login");
          }}
          onContinue={() => setPauseOpen(false)}
        />
      </ResponsiveOverlay>
    </>
  );
}
