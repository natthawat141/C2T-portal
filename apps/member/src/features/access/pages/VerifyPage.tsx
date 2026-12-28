import { useEffect, useRef, useState, type FormEvent } from "react";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { AlertCircle } from "lucide-react";
import { Navigate, useNavigate } from "react-router";
import { toast } from "sonner";
import { authApi } from "@/api";
import { sqliteMode, isLocalDemo } from "@/api/portal";
import skyline from "@/assets/art/sino-thai-skyline-hero.png";
import {
  AdaptivePortalLayout,
  useOnboarding,
} from "@/features/onboarding/public";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { LoginHelpContent } from "../components/LoginHelpContent";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useSession } from "@/state/session";

const preview = import.meta.env.MODE === "worker-preview";

export default function VerifyPage() {
  const { t, language } = useI18n();
  const { session, setVerifiedAccess, setPendingContact } = useSession();
  const { hydrateDraft } = useOnboarding();
  const navigate = useNavigate();

  const localCode = authApi.localCode?.(session.contact);
  const otpInput = useRef<HTMLInputElement>(null);
  const [code, setCode] = useState("");
  const [hasOtpError, setHasOtpError] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [now, setNow] = useState(Date.now);
  const cooldown = Math.max(0, Math.ceil((session.resendAt - now) / 1000));
  const [hasResent, setHasResent] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setNow(Date.now()), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown, now]);

  if (!session.contact) {
    return <Navigate to="/login" replace />;
  }

  async function handleVerify(e?: FormEvent) {
    e?.preventDefault();
    if (code.trim().length < 6) {
      setHasOtpError(true);
      return;
    }

    setSubmitting(true);
    try {
      const result = await authApi.verifyOtp(session.contact, code);
      if (!result.ok) {
        setHasOtpError(true);
        return;
      }

      hydrateDraft(result.existingDraft, result.profile?.registeredName);
      const resume = setVerifiedAccess(result);
      if (resume) {
        navigate(resume, { replace: true });
        return;
      }

      if (result.status === "pending") {
        navigate("/status/pending");
        return;
      }
      if (result.status === "not_invited") {
        navigate("/status/not-invited");
        return;
      }
      if (result.status === "suspended") {
        navigate("/status/suspended");
        return;
      }

      if (result.onboardingCompleted) {
        navigate("/home", { replace: true });
        return;
      }

      if (
        result.existingDraft &&
        (result.existingDraft.pausedAtStep ||
          result.existingDraft.step !== "basic")
      ) {
        navigate("/onboarding/resume");
        return;
      }

      navigate("/welcome");
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    if (cooldown > 0 || resending || submitting) return;
    setResending(true);
    try {
      const result = await authApi.requestOtp(session.contact);
      setCode("");
      setHasOtpError(false);
      setNow(Date.now());
      setPendingContact(
        result.contact,
        result.contactMasked,
        result.resendCooldownSeconds,
      );
      setHasResent(true);
      toast.success(t.verify.resentNotice);
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setResending(false);
    }
  }

  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.verify.navTitle}
      mobileArtwork={skyline}
      onBack={() => navigate("/login")}
    >
      <div className="flex flex-col gap-2">
        <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
          {t.verify.title}
        </h2>
        <p className="m-0 text-base leading-relaxed text-muted-foreground [overflow-wrap:anywhere]">
          {preview
            ? t.login.demoCode
            : sqliteMode
              ? {
                  th: "ใช้รหัสทดสอบในเครื่อง",
                  en: "Use a local test code",
                  zh: "请使用本地测试验证码",
                }[language]
              : t.verify.subtitle}
          {!preview && session.contactMasked
            ? ` (${session.contactMasked})`
            : ""}
        </p>
      </div>

      <form onSubmit={handleVerify} className="flex flex-col gap-4 w-full">
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="otp-retry-input" className="sr-only">
              {t.verify.otpInputLabel}
            </FieldLabel>
            <InputOTP
              ref={otpInput}
              id="otp-retry-input"
              aria-invalid={hasOtpError || undefined}
              aria-describedby={hasOtpError ? "otp-error" : undefined}
              readOnly={submitting || resending}
              maxLength={6}
              pattern={REGEXP_ONLY_DIGITS}
              autoComplete={preview ? "off" : "one-time-code"}
              aria-label={t.verify.otpInputLabel}
              value={code}
              onChange={(next) => {
                setCode(next);
                if (hasOtpError) setHasOtpError(false);
              }}
              containerClassName="w-full"
            >
              <InputOTPGroup className="w-full">
                {Array.from({ length: 6 }, (_, index) => (
                  <InputOTPSlot
                    key={index}
                    index={index}
                    className="h-12 min-w-0 flex-1 text-[18px] font-semibold"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>
            {localCode && (
              <button
                className="rounded-xl bg-slate-100 text-cuw-navy min-h-11 font-semibold"
                type="button"
                disabled={submitting || resending}
                onClick={() => {
                  setCode(localCode);
                  setHasOtpError(false);
                }}
              >
                {
                  {
                    th: "กรอกรหัสทดสอบ",
                    en: "Fill test code",
                    zh: "填入测试验证码",
                  }[language]
                }
              </button>
            )}
            {hasOtpError && (
              <p
                id="otp-error"
                role="alert"
                className="flex gap-2 text-base text-cuw-red-text"
              >
                <AlertCircle
                  aria-hidden="true"
                  className="mt-0.5 size-5 shrink-0"
                />
                {t.verify.errorMessage}
              </p>
            )}
          </Field>
        </FieldGroup>

        {hasOtpError ? (
          <>
            <Button
              type="button"
              size="lg"
              disabled={resending}
              onClick={() => {
                setHasOtpError(false);
                setCode("");
                otpInput.current?.focus();
              }}
            >
              {t.verify.retryAction}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => navigate("/login")}
            >
              {preview ? t.common.back : t.verify.changeContact}
            </Button>
          </>
        ) : (
          <Button
            type="submit"
            size="lg"
            disabled={submitting || resending}
            className="h-12 md:h-11 w-full"
          >
            {submitting && <Spinner data-icon="inline-start" />}
            <span>{t.verify.submit}</span>
          </Button>
        )}
      </form>

      {!preview && (
        <>
          <Button
            variant="link"
            size="sm"
            disabled={cooldown > 0 || resending || submitting}
            onClick={handleResend}
            className="min-h-11 h-auto w-full whitespace-normal text-base font-medium text-slate-600 hover:text-cuw-navy disabled:opacity-100"
          >
            {cooldown > 0
              ? t.verify.resendCooldown.replace("{seconds}", String(cooldown))
              : t.verify.resend}
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={() => setHelpOpen(true)}
          >
            {t.common.contactTeam}
          </Button>
          <ResponsiveOverlay
            open={helpOpen}
            onOpenChange={setHelpOpen}
            title={t.loginHelp.navTitle}
          >
            <LoginHelpContent onClose={() => setHelpOpen(false)} />
          </ResponsiveOverlay>
        </>
      )}
      {isLocalDemo && !preview && (
        <p className="text-center text-[15px] text-cuw-secondary">
          {t.login.demoCode}
        </p>
      )}
      <div aria-live="polite" className="w-full">
        {hasResent && (
          <p className="m-0 text-[13px] leading-[19px] text-primary">
            {t.verify.resentNotice}
          </p>
        )}
      </div>
    </AdaptivePortalLayout>
  );
}
