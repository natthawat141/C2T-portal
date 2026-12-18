import { useState } from "react";
import { AlertCircle } from "lucide-react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { onboardingApi } from "@/api";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { PauseContent } from "@/components/pickers/PauseContent";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export default function SaveErrorPage() {
  const { t } = useI18n();
  const { markOnboardingCompleted } = useSession();
  const { draft, saveAndExit } = useOnboarding();
  const navigate = useNavigate();

  const [retrying, setRetrying] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);

  async function handleRetry() {
    setRetrying(true);
    try {
      const res = await onboardingApi.saveOnboarding(draft);
      if (!res.ok) {
        toast.error(t.common.requestError);
        return;
      }
      markOnboardingCompleted(draft.displayName.trim(), draft.avatarUrl);
      navigate("/onboarding/done");
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setRetrying(false);
    }
  }

  return (
    <>
      <AdaptivePortalLayout
        variant="onboarding"
        navTitle={t.saveError.navTitle}
        showLivePreview={false}
        onBack={() => navigate("/onboarding/review")}
        footer={
          <>
            <Button
              size="lg"
              disabled={retrying}
              onClick={handleRetry}
              className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[140px]"
            >
              {retrying && <Spinner data-icon="inline-start" />}
              <span>{t.saveError.retry}</span>
            </Button>
            <Button
              variant="outline"
              size="lg"
              disabled={retrying}
              onClick={() => setPauseOpen(true)}
              className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[120px]"
            >
              {t.common.pause}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1 w-full">
          <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
            {t.saveError.title}
          </h2>
          <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
            {t.saveError.subtitle}
          </p>
        </div>

        <Alert
          variant="destructive"
          className="bg-cuw-red-soft border-cuw-red/30"
        >
          <AlertCircle />
          <AlertTitle>{t.saveError.navTitle}</AlertTitle>
          <AlertDescription className="text-cuw-red-text">
            {t.saveError.detail}
          </AlertDescription>
        </Alert>
      </AdaptivePortalLayout>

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
