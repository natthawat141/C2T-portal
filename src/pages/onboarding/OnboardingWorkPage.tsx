import { useEffect, useState } from "react";
import {
  BadgeCheck,
  Building2,
  Compass,
  BriefcaseBusiness,
} from "lucide-react";
import { useNavigate } from "react-router";
import type { CareerOption, OnboardingStep } from "@/api/types";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { PauseContent } from "@/components/pickers/PauseContent";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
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

const CAREER_OPTIONS: CareerOption[] = [
  "owner",
  "executive",
  "government",
  "military",
  "police",
  "professional",
  "other",
];

export default function OnboardingWorkPage() {
  const { t } = useI18n();
  const { draft, setStep, updateFields, setCareer, saveAndExit } =
    useOnboarding();
  const navigate = useNavigate();

  const [pauseOpen, setPauseOpen] = useState(false);

  useEffect(() => {
    setStep("work");
  }, [setStep]);

  function handleStepNavigate(target: OnboardingStep) {
    navigate(`/onboarding/${target}`);
  }

  return (
    <>
      <AdaptivePortalLayout
        variant="onboarding"
        navTitle={t.work.navTitle}
        activeStepperKey="work"
        onNavigateStep={handleStepNavigate}
        onBack={() => navigate("/onboarding/basic")}
        onPause={() => setPauseOpen(true)}
        footer={
          <>
            <Button
              type="button"
              size="lg"
              onClick={() => navigate("/onboarding/interests")}
              className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[160px]"
            >
              {t.common.next}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={() => navigate("/onboarding/interests")}
              className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[140px]"
            >
              {t.common.skipSection}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-1 w-full">
          <h2 className="m-0 text-[22px] sm:text-[24px] leading-[32px] font-semibold text-cuw-navy">
            {t.work.title}
          </h2>
          <p className="m-0 text-[15px] leading-6 text-muted-foreground">
            {t.work.subtitle}
          </p>
        </div>

        <FieldGroup className="gap-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <Field>
              <FieldLabel
                htmlFor="work-career"
                className="text-[14px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.work.careerLabel}
              </FieldLabel>
              <Select
                value={draft.career}
                onValueChange={(val) => setCareer(val as CareerOption)}
              >
                <SelectTrigger
                  id="work-career"
                  aria-label={t.work.careerLabel}
                  className="w-full"
                >
                  <BriefcaseBusiness
                    aria-hidden="true"
                    className="size-5 text-cuw-secondary"
                    strokeWidth={1.75}
                  />
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {CAREER_OPTIONS.map((opt) => (
                      <SelectItem className="text-base" key={opt} value={opt}>
                        {t.careerPicker.options[opt]}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel
                htmlFor="work-industry"
                className="text-[14px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.work.industryLabel}
              </FieldLabel>
              <EntryInput
                icon={Compass}
                id="work-industry"
                placeholder={t.work.industryPlaceholder}
                value={draft.industry}
                onChange={(e) => updateFields({ industry: e.target.value })}
                maxLength={150}
              />
            </Field>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <Field>
              <FieldLabel
                htmlFor="work-org"
                className="text-[14px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.work.orgLabel}
              </FieldLabel>
              <EntryInput
                icon={Building2}
                id="work-org"
                autoComplete="organization"
                placeholder={t.work.orgPlaceholder}
                value={draft.organization}
                onChange={(e) => updateFields({ organization: e.target.value })}
                maxLength={150}
              />
            </Field>

            <Field>
              <FieldLabel
                htmlFor="work-position"
                className="text-[14px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.work.positionLabel}
              </FieldLabel>
              <EntryInput
                icon={BadgeCheck}
                id="work-position"
                autoComplete="organization-title"
                placeholder={t.work.positionPlaceholder}
                value={draft.position}
                onChange={(e) => updateFields({ position: e.target.value })}
                maxLength={150}
              />
            </Field>
          </div>
        </FieldGroup>

        <p className="m-0 text-[15px] leading-6 text-muted-foreground">
          {t.work.note}
        </p>
      </AdaptivePortalLayout>

      <ResponsiveOverlay
        open={pauseOpen}
        onOpenChange={setPauseOpen}
        title={t.pause.title}
      >
        <PauseContent
          step="work"
          onSaveAndExit={async () => {
            await saveAndExit("work");
            setPauseOpen(false);
            navigate("/login");
          }}
          onContinue={() => setPauseOpen(false)}
        />
      </ResponsiveOverlay>
    </>
  );
}
