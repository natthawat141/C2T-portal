import { useEffect, useState, useRef } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { MapPin, User, ChevronDown, ArrowRight } from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { useNavigate } from "react-router";
import { z } from "zod";
import type { GenderOption, OnboardingStep } from "@/api/types";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { PauseContent } from "@/components/pickers/PauseContent";
import { AvatarPicker } from "@/components/onboarding/AvatarPicker";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { EntryInput } from "@/components/onboarding/EntryInput";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export default function OnboardingBasicPage() {
  const { t } = useI18n();
  const { session } = useSession();
  const { draft, setStep, updateFields, setGender, saveAndExit } =
    useOnboarding();
  const navigate = useNavigate();

  const optionalFields = useRef<HTMLDetailsElement>(null);
  const [busy, setBusy] = useState(false);
  const [pauseOpen, setPauseOpen] = useState(false);
  const today = new Date();
  const latestBirthDate = [
    today.getFullYear(),
    String(today.getMonth() + 1).padStart(2, "0"),
    String(today.getDate()).padStart(2, "0"),
  ].join("-");

  useEffect(() => {
    setStep("basic");
  }, [setStep]);

  const schema = z.object({
    displayName: z.string().trim().min(1, t.basic.displayNameError),
    location: z.string(),
    birthDate: z.union(
      [
        z.literal(""),
        z.iso
          .date({ error: t.basic.birthDateError })
          .refine((date) => date <= latestBirthDate, {
            error: t.basic.birthDateError,
          }),
      ],
      { error: t.basic.birthDateError },
    ),
  });

  type FormValues = z.infer<typeof schema>;

  const {
    register,
    setValue,
    setFocus,
    handleSubmit,
    clearErrors,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      displayName: draft.displayName,
      location: draft.location,
      birthDate: draft.birthDate ?? "",
    },
  });

  useEffect(() => {
    clearErrors();
  }, [t, clearErrors]);

  function onSubmit(values: FormValues, target: OnboardingStep = "work") {
    if (busy) return;
    updateFields({
      displayName: values.displayName.trim(),
      location: values.location,
      birthDate: values.birthDate || undefined,
    });
    navigate(`/onboarding/${target}`, {
      state: target === "privacy" ? { fromBasic: true } : null,
    });
  }

  function showInvalidFields(invalid: FieldErrors<FormValues>) {
    if (invalid.birthDate && optionalFields.current) {
      optionalFields.current.open = true;
    }
  }

  function handleStepNavigate(target: OnboardingStep) {
    void handleSubmit(
      (values) => onSubmit(values, target),
      showInvalidFields,
    )();
  }

  const profile = session.profile;

  return (
    <>
      <AdaptivePortalLayout
        variant="onboarding"
        navTitle={t.basic.navTitle}
        activeStepperKey="basic"
        onNavigateStep={handleStepNavigate}
        onBack={() => navigate("/welcome")}
        onPause={busy ? undefined : () => setPauseOpen(true)}
        footer={
          <div className="flex w-full flex-col items-center gap-0.5 md:w-auto">
            <Button
              type="submit"
              form="onboarding-basic-form"
              disabled={busy}
              size="lg"
              className="w-full md:min-w-[240px]"
            >
              {t.common.next} <ArrowRight data-icon="inline-end" />
            </Button>
            <Button
              type="button"
              disabled={busy}
              variant="link"
              className="c2t-skip-details"
              onClick={() => handleStepNavigate("privacy")}
            >
              {t.basic.skipDetails}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-1 w-full">
          <h2 className="m-0 text-[22px] sm:text-[24px] leading-[32px] font-semibold text-cuw-navy">
            {t.basic.title}
          </h2>
          <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
            {t.basic.subtitle}
          </p>
        </div>

        <AvatarPicker
          value={draft.avatarUrl ?? profile?.avatarUrl ?? ""}
          name={draft.displayName || profile?.registeredName || ""}
          onChange={(avatarUrl) => updateFields({ avatarUrl })}
          onBusyChange={setBusy}
        />
        <form
          id="onboarding-basic-form"
          onSubmit={handleSubmit(
            (values) => onSubmit(values),
            showInvalidFields,
          )}
          noValidate
          className="flex flex-col gap-5 w-full"
        >
          <FieldGroup className="gap-4">
            <Field data-invalid={Boolean(errors.displayName) || undefined}>
              <FieldLabel
                htmlFor="basic-display-name"
                className="text-[14px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.basic.displayNameLabel}
              </FieldLabel>
              <EntryInput
                icon={User}
                id="basic-display-name"
                onClear={() => {
                  setValue("displayName", "", { shouldDirty: true });
                  updateFields({ displayName: "" });
                  clearErrors("displayName");
                  setFocus("displayName");
                }}
                maxLength={100}
                autoComplete="nickname"
                placeholder={t.basic.displayNamePlaceholder}
                aria-invalid={Boolean(errors.displayName) || undefined}
                aria-describedby={
                  errors.displayName ? "basic-name-error" : undefined
                }
                {...register("displayName", {
                  onChange: (e) =>
                    updateFields({ displayName: e.target.value }),
                })}
              />
              <FieldError id="basic-name-error" errors={[errors.displayName]} />
            </Field>

            <details ref={optionalFields} className="group border-t pt-1">
              <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-base font-medium text-cuw-blue focus-visible:outline focus-visible:outline-2 [&::-webkit-details-marker]:hidden">
                {t.basic.optional}{" "}
                <ChevronDown
                  className="size-5 group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>
              <div className="mt-1 grid min-w-0 grid-cols-1 items-start gap-4 sm:grid-cols-2">
                <Field data-invalid={Boolean(errors.birthDate) || undefined}>
                  <FieldLabel htmlFor="basic-birth-date">
                    {t.basic.birthDateLabel}
                  </FieldLabel>
                  <Input
                    id="basic-birth-date"
                    type="date"
                    autoComplete="bday"
                    max={latestBirthDate}
                    aria-invalid={Boolean(errors.birthDate) || undefined}
                    aria-describedby={
                      errors.birthDate
                        ? "basic-birth-date-error basic-birth-date-hint"
                        : "basic-birth-date-hint"
                    }
                    {...register("birthDate", {
                      onChange: (event) =>
                        updateFields({
                          birthDate: event.target.value || undefined,
                        }),
                    })}
                  />
                  <p
                    id="basic-birth-date-hint"
                    className="m-0 text-[13px] leading-5 text-muted-foreground"
                  >
                    {t.basic.birthDateHint}
                  </p>
                  <FieldError
                    id="basic-birth-date-error"
                    errors={[errors.birthDate]}
                  />
                </Field>
                <Field>
                  <FieldLabel
                    htmlFor="basic-gender"
                    className="text-[14px] leading-[20px] font-medium text-cuw-navy"
                  >
                    {t.basic.genderLabel}
                  </FieldLabel>
                  <Select
                    value={draft.gender}
                    onValueChange={(val) => setGender(val as GenderOption)}
                  >
                    <SelectTrigger
                      id="basic-gender"
                      aria-label={t.basic.genderLabel}
                      className="w-full"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        <SelectItem value="male">{t.gender.male}</SelectItem>
                        <SelectItem value="female">
                          {t.gender.female}
                        </SelectItem>
                        <SelectItem value="self">{t.gender.self}</SelectItem>
                        <SelectItem value="unspecified">
                          {t.gender.unspecified}
                        </SelectItem>
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                </Field>

                {draft.gender === "self" && (
                  <Field>
                    <FieldLabel
                      htmlFor="basic-gender-self"
                      className="text-[14px] leading-[20px] font-medium text-cuw-navy"
                    >
                      {t.gender.selfInputLabel}
                    </FieldLabel>
                    <Input
                      id="basic-gender-self"
                      maxLength={120}
                      placeholder={t.gender.selfInputPlaceholder}
                      value={draft.genderSelfText}
                      onChange={(e) => setGender("self", e.target.value)}
                    />
                  </Field>
                )}

                <Field>
                  <FieldLabel
                    htmlFor="basic-location"
                    className="text-[14px] leading-[20px] font-medium text-cuw-navy"
                  >
                    {t.basic.locationLabel}
                  </FieldLabel>
                  <EntryInput
                    icon={MapPin}
                    id="basic-location"
                    maxLength={120}
                    placeholder={t.basic.locationPlaceholder}
                    {...register("location", {
                      onChange: (e) =>
                        updateFields({ location: e.target.value }),
                    })}
                  />
                </Field>
              </div>
            </details>
          </FieldGroup>
        </form>
      </AdaptivePortalLayout>

      <ResponsiveOverlay
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        title={t.pause.title}
      >
        <PauseContent
          step="basic"
          onSaveAndExit={async () => {
            await saveAndExit("basic");
            setPauseOpen(false);
            navigate("/login");
          }}
          onContinue={() => setPauseOpen(false)}
        />
      </ResponsiveOverlay>
    </>
  );
}
