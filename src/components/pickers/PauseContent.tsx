import { useRef, useState, type RefObject } from "react";
import { Clock3 } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import type { OnboardingStep } from "@/api/types";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

export function PauseSetupButton({
  step,
  disabled,
  inFooter = false,
}: {
  step: OnboardingStep;
  disabled?: boolean;
  inFooter?: boolean;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <Button
        type="button"
        ref={trigger}
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(true)}
        variant={inFooter ? "outline" : "secondary"}
        size={inFooter ? "lg" : "default"}
        className={
          inFooter
            ? "h-12 w-full sm:w-auto sm:min-w-[120px] md:h-11"
            : "min-h-11 rounded-full bg-cuw-blue-soft px-3 text-[15px] text-cuw-blue sm:px-4 sm:text-base"
        }
      >
        {!inFooter && <Clock3 className="size-[18px]" aria-hidden="true" />}
        {t.common.pause}
      </Button>
      <PauseContent
        step={step}
        open={open}
        returnFocusRef={trigger}
        onContinue={() => setOpen(false)}
      />
    </>
  );
}

export function PauseContent({
  step,
  open,
  returnFocusRef,
  onContinue,
}: {
  step: OnboardingStep;
  open?: boolean;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
  onContinue: () => void;
}) {
  const { t } = useI18n();
  const { saveAndExit } = useOnboarding();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<"saveError" | "signOutError" | null>(null);

  async function confirm() {
    if (saving) return;
    setSaving(true);
    setError(null);
    const failure = await saveAndExit(step);
    if (failure) {
      setError(failure);
      setSaving(false);
      return;
    }
    navigate("/login", { replace: true });
    toast.success(t.pause.saved, { id: "setup-paused" });
  }

  function cancel() {
    if (saving) return;
    setError(null);
    onContinue();
  }

  const content = (
    <div className="flex w-full flex-col gap-5">
      <p className="text-base leading-relaxed text-cuw-secondary">
        {t.pause.note.replace("{step}", t.stepNames[step])}
      </p>
      {error && (
        <p role="alert" className="text-base text-cuw-red-text">
          {t.pause[error]}
        </p>
      )}
      <div className="flex flex-col gap-2.5">
        <Button
          type="button"
          size="lg"
          className="h-auto min-h-13 rounded-xl px-3 py-2 text-base whitespace-normal"
          onClick={confirm}
          disabled={saving}
        >
          {saving && <Spinner aria-hidden="true" />}
          {saving ? t.pause.saving : t.pause.saveAndExit}
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="lg"
          className="h-auto min-h-12 rounded-xl py-2 text-base whitespace-normal"
          onClick={cancel}
          disabled={saving}
        >
          {t.pause.continueSetup}
        </Button>
      </div>
    </div>
  );

  if (open === undefined) return content;
  return (
    <ResponsiveOverlay
      open={open}
      returnFocusRef={returnFocusRef}
      onOpenChange={(next) => {
        if (!next) cancel();
      }}
      title={t.pause.title}
    >
      {content}
    </ResponsiveOverlay>
  );
}
