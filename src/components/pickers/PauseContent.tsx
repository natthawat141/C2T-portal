import { useState } from "react";
import type { OnboardingStep } from "@/api/types";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

export function PauseContent({
  step,
  onSaveAndExit,
  onContinue,
}: {
  step: OnboardingStep;
  onSaveAndExit: () => Promise<void>;
  onContinue: () => void;
}) {
  const { t } = useI18n();
  const [saving, setSaving] = useState(false);
  const [hasError, setHasError] = useState(false);

  async function saveAndExit() {
    setSaving(true);
    setHasError(false);
    try {
      await onSaveAndExit();
    } catch {
      setHasError(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-col gap-1">
        <p className="m-0 text-[14px] leading-[20px] font-medium text-cuw-navy">
          {t.pause.lastStepPrefix} {t.stepNames[step]}
        </p>
        <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
          {t.pause.note}
        </p>
      </div>

      <div className="flex flex-col sm:flex-row-reverse gap-2.5 pt-1">
        <Button
          size="lg"
          className="h-12 rounded-xl sm:flex-1 text-[16px]"
          onClick={saveAndExit}
          disabled={saving}
        >
          {t.pause.saveAndExit}
        </Button>
        <Button
          variant="secondary"
          size="lg"
          className="h-12 rounded-xl sm:flex-1 text-[15px]"
          onClick={onContinue}
          disabled={saving}
        >
          {t.pause.continueSetup}
        </Button>
      </div>
      {hasError && (
        <p role="alert" className="m-0 text-sm text-cuw-red-text">
          {t.common.requestError}
        </p>
      )}
    </div>
  );
}
