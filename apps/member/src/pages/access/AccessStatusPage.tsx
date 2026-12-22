import { useState } from "react";
import { Clock, ShieldAlert, UserX } from "lucide-react";
import { Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { authApi } from "@/api";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { LoginHelpContent } from "@/components/pickers/LoginHelpContent";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export default function AccessStatusPage({
  status,
}: {
  status: "pending" | "not_invited" | "suspended";
}) {
  const { t } = useI18n();
  const { session, setVerifiedAccess } = useSession();
  const { hydrateDraft } = useOnboarding();
  const navigate = useNavigate();

  const [checking, setChecking] = useState(false);
  const [stillPendingMsg, setStillPendingMsg] = useState("");
  const [helpOpen, setHelpOpen] = useState(false);

  if (!session.verified) {
    return <Navigate to="/login" replace />;
  }

  async function handleRecheckPending() {
    setChecking(true);
    setStillPendingMsg("");
    try {
      const res = await authApi.checkStatus();
      if (res.status === "approved" && res.profile) {
        hydrateDraft(res.existingDraft, res.profile.registeredName);
        const resume = setVerifiedAccess(res);
        navigate(
          resume ??
            (res.onboardingCompleted
              ? "/home"
              : res.existingDraft &&
                  (res.existingDraft.pausedAtStep ||
                    res.existingDraft.step !== "basic")
                ? "/onboarding/resume"
                : "/welcome"),
          { replace: true },
        );
        return;
      }
      setStillPendingMsg(t.accessStatus.pendingStillNotice);
      toast.info(t.accessStatus.pendingStillNotice);
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setChecking(false);
    }
  }

  return (
    <>
      <AdaptivePortalLayout
        variant="access"
        navTitle={t.brand}
        onBack={() => navigate("/login")}
      >
        {status === "pending" && (
          <>
            <Badge
              variant="outline"
              className="bg-[var(--brand-accent-soft)] text-[var(--brand-accent)] border-[var(--border-hairline)] h-7 px-3 text-[12.5px] font-medium"
            >
              <Clock data-icon="inline-start" />
              <span>{t.accessStatus.pendingBadge}</span>
            </Badge>
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
                {t.accessStatus.pendingTitle}
              </h2>
              <p className="m-0 text-[16px] leading-[24px] text-muted-foreground">
                {t.accessStatus.pendingBody}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                size="lg"
                disabled={checking}
                onClick={handleRecheckPending}
                className="h-12 md:h-11 w-full"
              >
                {checking && <Spinner data-icon="inline-start" />}
                <span>{t.accessStatus.pendingPrimary}</span>
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => setHelpOpen(true)}
                className="h-12 md:h-11 w-full"
              >
                {t.common.contactTeam}
              </Button>
            </div>
            <div aria-live="polite" className="w-full">
              {stillPendingMsg && (
                <Alert className="bg-muted border-border">
                  <Clock />
                  <AlertDescription>{stillPendingMsg}</AlertDescription>
                </Alert>
              )}
            </div>
          </>
        )}

        {status === "not_invited" && (
          <>
            <div className="size-12 rounded-full bg-muted flex items-center justify-center text-muted-foreground">
              <UserX className="size-6" />
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
                {t.accessStatus.notInvitedTitle}
              </h2>
              <p className="m-0 text-[16px] leading-[24px] text-muted-foreground">
                {t.accessStatus.notInvitedBody}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                size="lg"
                onClick={() => navigate("/login")}
                className="h-12 md:h-11 w-full"
              >
                {t.common.retry}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => setHelpOpen(true)}
                className="h-12 md:h-11 w-full"
              >
                {t.common.contactTeam}
              </Button>
            </div>
          </>
        )}

        {status === "suspended" && (
          <>
            <div className="size-12 rounded-full bg-cuw-red-soft flex items-center justify-center text-cuw-red">
              <ShieldAlert className="size-6" />
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
                {t.accessStatus.suspendedTitle}
              </h2>
              <p className="m-0 text-[16px] leading-[24px] text-muted-foreground">
                {t.accessStatus.suspendedBody}
              </p>
            </div>
            <div className="flex flex-col gap-2.5 pt-1">
              <Button
                size="lg"
                onClick={() => setHelpOpen(true)}
                className="h-12 md:h-11 w-full"
              >
                {t.common.contactTeam}
              </Button>
              <Button
                variant="outline"
                size="lg"
                onClick={() => navigate("/login")}
                className="h-12 md:h-11 w-full"
              >
                {t.common.backToLogin}
              </Button>
            </div>
          </>
        )}
      </AdaptivePortalLayout>

      <ResponsiveOverlay
        open={helpOpen}
        onOpenChange={setHelpOpen}
        title={t.loginHelp.navTitle}
      >
        <LoginHelpContent onClose={() => setHelpOpen(false)} />
      </ResponsiveOverlay>
    </>
  );
}
