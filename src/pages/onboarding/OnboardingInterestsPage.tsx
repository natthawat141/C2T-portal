import { ClearSection } from "@/components/onboarding/ClearSection";
import { useEffect } from "react";
import { useNavigate } from "react-router";
import type { OnboardingStep } from "@/api/types";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";

export default function OnboardingInterestsPage() {
  const { t } = useI18n();
  const { draft, setStep, updateFields } = useOnboarding();
  const navigate = useNavigate();
  const hasDetails = !!(
    draft.interestsTopics.trim() ||
    draft.networkingGoals.trim() ||
    draft.profileBio.trim()
  );

  useEffect(() => {
    setStep("interests");
  }, [setStep]);

  function handleStepNavigate(target: OnboardingStep) {
    navigate(`/onboarding/${target}`);
  }

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.interests.navTitle}
      activeStepperKey="interests"
      onNavigateStep={handleStepNavigate}
      onBack={() => navigate("/onboarding/work")}
      footer={
        <Button
          type="button"
          size="lg"
          onClick={() => navigate("/onboarding/review")}
          className="w-full md:w-auto md:min-w-[180px]"
        >
          {hasDetails ? t.common.next : t.common.skipSection}
        </Button>
      }
    >
      <div className="flex flex-col gap-1 w-full">
        <h2 className="m-0 text-[22px] sm:text-[24px] leading-[32px] font-semibold text-cuw-navy">
          {t.interests.title}
        </h2>
        <p className="m-0 text-[15px] leading-6 text-muted-foreground">
          {t.interests.subtitle}
        </p>
      </div>

      <FieldGroup className="gap-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <Field>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel
                htmlFor="interests-topics"
                className="text-[13.5px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.interests.topicsLabel}
              </FieldLabel>
            </div>
            <Textarea
              id="interests-topics"
              placeholder={t.interests.topicsPlaceholder}
              value={draft.interestsTopics}
              onChange={(e) =>
                updateFields({ interestsTopics: e.target.value })
              }
              className="min-h-24"
              maxLength={2048}
            />
          </Field>

          <Field>
            <div className="flex items-baseline justify-between gap-2">
              <FieldLabel
                htmlFor="interests-goals"
                className="text-[13.5px] leading-[20px] font-medium text-cuw-navy"
              >
                {t.interests.goalsLabel}
              </FieldLabel>
            </div>
            <Textarea
              id="interests-goals"
              placeholder={t.interests.goalsPlaceholder}
              value={draft.networkingGoals}
              onChange={(e) =>
                updateFields({ networkingGoals: e.target.value })
              }
              className="min-h-24"
              maxLength={2048}
            />
          </Field>
        </div>

        <Field>
          <div className="flex items-baseline justify-between gap-2">
            <FieldLabel
              htmlFor="interests-bio"
              className="text-[13.5px] leading-[20px] font-medium text-cuw-navy"
            >
              {t.interests.bioLabel}
            </FieldLabel>
          </div>
          <Textarea
            id="interests-bio"
            placeholder={t.interests.bioPlaceholder}
            value={draft.profileBio}
            onChange={(e) => updateFields({ profileBio: e.target.value })}
            className="min-h-24"
            maxLength={800}
          />
        </Field>
      </FieldGroup>

      <p className="m-0 text-[15px] leading-6 text-muted-foreground">
        {t.interests.note}
      </p>
      {hasDetails && (
        <ClearSection
          onClear={() =>
            updateFields({
              interestsTopics: "",
              networkingGoals: "",
              profileBio: "",
            })
          }
        />
      )}
    </AdaptivePortalLayout>
  );
}
