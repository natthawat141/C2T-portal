import { useEffect, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  ContactRound,
  HelpCircle,
  ArrowRight,
  LockKeyhole,
  ChevronDown,
} from "lucide-react";
import { useForm } from "react-hook-form";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { z } from "zod";
import { authApi } from "@/api";
import { sqliteMode, isLocalDemo, PortalApiError } from "@/api/portal";
import editorial from "@/assets/art/sino-thai-editorial-panel.png";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import {
  AdaptivePortalLayout,
  DataPurposeButton,
} from "@/features/onboarding/public";
import { LoginHelpContent } from "../components/LoginHelpContent";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { EntryInput } from "@/components/profile/EntryInput";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useSession } from "@/state/session";
import { normalizeContact } from "@/lib/contact";

export default function LoginPage() {
  const { t, language } = useI18n();
  const { session, setPendingContact } = useSession();
  const navigate = useNavigate();

  const [helpOpen, setHelpOpen] = useState(false);

  const schema = z.object({
    contact: z
      .string()
      .trim()
      .min(1, t.login.contactError)
      .refine(
        (input) => !input || !!normalizeContact(input),
        t.login.invalidContact,
      ),
  });

  type FormValues = z.infer<typeof schema>;

  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    clearErrors,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      contact: session.contact || "",
    },
  });

  useEffect(() => {
    clearErrors();
  }, [t, clearErrors]);

  async function onSubmit(values: FormValues) {
    toast.dismiss("setup-paused");
    try {
      const contact = normalizeContact(values.contact);
      if (!contact) return;
      if (
        contact.toLowerCase() === session.contact &&
        session.resendAt > Date.now()
      ) {
        navigate("/verify");
        return;
      }
      const result = await authApi.requestOtp(contact);
      setPendingContact(
        result.contact,
        result.contactMasked,
        result.resendCooldownSeconds,
      );
      navigate("/verify");
    } catch (error) {
      toast.error(
        error instanceof PortalApiError && error.code === "OTP_EMAIL_REQUIRED"
          ? ({
              th: "กรุณาใช้อีเมลเพื่อรับรหัสยืนยัน",
              en: "Use an email address to receive your verification code.",
              zh: "请使用电子邮箱接收验证码。",
            }[language] ??
              "Use an email address to receive your verification code.")
          : t.common.requestError,
      );
    }
  }

  const demoPresets = [
    { label: t.login.demoPresets.normal, value: "alex@demo.com" },
    { label: t.login.demoPresets.pending, value: "pending@demo.test" },
    { label: t.login.demoPresets.savefail, value: "savefail@demo.test" },
    { label: t.login.demoPresets.suspended, value: "suspended@demo.test" },
  ];

  return (
    <>
      <AdaptivePortalLayout
        variant="access"
        navTitle={t.brand}
        mobileArtwork={editorial}
      >
        <div className="c2t-login-intro flex flex-col gap-1 text-center max-md:-mt-5 max-md:rounded-t-3xl max-md:bg-white max-md:pt-6 md:mb-3 md:text-left">
          <h1>{t.login.title}</h1>
          <p className="text-[17px] leading-relaxed text-cuw-secondary">
            {t.login.subtitle}
          </p>
          <DataPurposeButton className="max-md:self-center" />
        </div>

        <form
          onSubmit={handleSubmit(onSubmit)}
          noValidate
          className="flex flex-col gap-4 w-full"
        >
          <FieldGroup>
            <Field data-invalid={Boolean(errors.contact) || undefined}>
              <FieldLabel
                htmlFor="login-contact"
                className="text-base font-medium text-cuw-navy"
              >
                {t.login.contactLabel}
              </FieldLabel>
              <EntryInput
                icon={ContactRound}
                onClear={() => {
                  setValue("contact", "", { shouldDirty: true });
                  clearErrors("contact");
                  setFocus("contact");
                }}
                disabled={isSubmitting}
                enterKeyHint="go"
                id="login-contact"
                maxLength={254}
                autoCapitalize="none"
                spellCheck={false}
                placeholder={t.login.contactPlaceholder}
                autoComplete="username"
                aria-invalid={Boolean(errors.contact) || undefined}
                aria-describedby={errors.contact ? "login-error" : undefined}
                {...register("contact")}
              />
              <FieldError id="login-error" errors={[errors.contact]} />
            </Field>
          </FieldGroup>

          <Button
            type="submit"
            size="lg"
            disabled={isSubmitting}
            className="h-12 md:h-11 w-full"
          >
            {isSubmitting && <Spinner data-icon="inline-start" />}
            <span>{t.login.submit}</span>
            <ArrowRight aria-hidden="true" data-icon="inline-end" />
          </Button>
        </form>

        <div className="flex flex-col items-center gap-2">
          <p className="flex items-center gap-2 text-[15px] text-cuw-secondary">
            <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            {t.login.note}
          </p>
          <Button
            type="button"
            variant="link"
            onClick={() => setHelpOpen(true)}
            className="h-11 gap-2 text-base font-medium"
          >
            <HelpCircle data-icon="inline-start" />
            {t.login.contactTeam}
          </Button>
        </div>
        {sqliteMode && (
          <div className="text-center text-sm text-muted-foreground">
            <p>
              {
                {
                  th: "ทดสอบในเครื่อง ไม่มีการส่ง SMS หรืออีเมล",
                  en: "Local testing only. No SMS or email will be sent.",
                  zh: "本地测试，不发送短信或邮件。",
                }[language]
              }
            </p>
            {import.meta.env.VITE_ENABLE_DEMO_ACCOUNTS !== "false" && (
              <button
                type="button"
                className="min-h-11 font-semibold text-cuw-navy underline"
                onClick={() =>
                  setValue("contact", "member@c2t.test", {
                    shouldValidate: true,
                  })
                }
              >
                member@c2t.test
              </button>
            )}
          </div>
        )}
        {isLocalDemo && (
          <details className="group border-t pt-2 text-[15px] text-cuw-secondary">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 focus-visible:outline focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
              {t.login.demoCode}
              <ChevronDown
                aria-hidden="true"
                className="size-4 group-open:rotate-180"
              />
            </summary>
            <p className="text-center">{t.login.demoHint}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-2">
              {demoPresets.map((preset) => (
                <Button
                  key={preset.value}
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setValue("contact", preset.value, { shouldValidate: true })
                  }
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          </details>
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
