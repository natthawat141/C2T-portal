import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router";
import { onboardingApi } from "@/api";
import type { OnboardingStep } from "@/api/types";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { initials } from "@/lib/initials";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export default function OnboardingReviewPage() {
  const { t } = useI18n();
  const { session, markOnboardingCompleted } = useSession();
  const { draft, setStep } = useOnboarding();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStep("review");
  }, [setStep]);

  const workParts = [
    draft.career !== "other" && t.careerPicker.options[draft.career],
    draft.organization.trim(),
    draft.position.trim(),
    draft.industry.trim(),
  ].filter(Boolean);
  const workSummary =
    workParts.length > 0 ? workParts.join(" · ") : t.review.workEmpty;

  const interestsParts = [
    draft.interestsTopics.trim(),
    draft.networkingGoals.trim(),
    draft.profileBio.trim(),
  ].filter(Boolean);
  const interestsSummary =
    interestsParts.length > 0
      ? interestsParts.join(" · ")
      : t.review.interestsEmpty;

  async function handleSave() {
    setSaving(true);
    try {
      const res = await onboardingApi.saveOnboarding(draft);
      if (!res.ok) {
        navigate("/onboarding/save-error");
        return;
      }
      markOnboardingCompleted(draft.displayName.trim(), draft.avatarUrl);
      navigate("/onboarding/done");
    } catch {
      navigate("/onboarding/save-error");
    } finally {
      setSaving(false);
    }
  }

  function handleStepNavigate(target: OnboardingStep) {
    navigate(`/onboarding/${target}`, { state });
  }

  const profile = session.profile;

  const name = draft.displayName.trim() || profile?.registeredName || "";
  const rows = [
    { step: "work", title: t.review.workTitle, summary: workSummary },
    {
      step: "interests",
      title: t.review.interestsTitle,
      summary: interestsSummary,
    },
    {
      step: "privacy",
      title: t.review.visibilityTitle,
      summary:
        draft.visibility === "members_only"
          ? t.review.visibilityShare
          : t.review.visibilityHidden,
    },
  ];

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.review.navTitle}
      activeStepperKey="review"
      onNavigateStep={handleStepNavigate}
      onBack={() => navigate("/onboarding/privacy", { state })}
      footer={
        <>
          <Button
            type="button"
            size="lg"
            disabled={saving}
            onClick={handleSave}
            className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[180px]"
          >
            {saving && <Spinner data-icon="inline-start" />}
            <span>{t.review.submit}</span>
          </Button>
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={saving}
            onClick={() => navigate("/onboarding/privacy", { state })}
            className="h-12 md:h-11 w-full sm:w-auto sm:min-w-[120px]"
          >
            {t.common.back}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-1 w-full">
        <h2 className="m-0 text-[22px] sm:text-[24px] leading-[32px] font-semibold text-cuw-navy">
          {t.review.title}
        </h2>
        <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
          {t.review.subtitle}
        </p>
      </div>

      <div className="flex items-center gap-3 border-b pb-5">
        <Avatar className="size-16 shrink-0 border border-white shadow-sm">
          <AvatarImage
            src={(draft.avatarUrl ?? profile?.avatarUrl) || undefined}
            alt={name}
          />
          <AvatarFallback className="bg-cuw-blue-soft text-lg font-medium text-cuw-blue">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="text-lg font-semibold text-cuw-navy [overflow-wrap:anywhere]">
            {name}
          </p>
          <p className="text-base text-cuw-secondary">
            {t.common.cohortPrefix} {profile?.cohortLabel} ·{" "}
            {t.loginLanguage[`${draft.preferredLanguage}Title`]}
          </p>
          {draft.location && (
            <p className="text-[15px] text-cuw-secondary [overflow-wrap:anywhere]">
              {draft.location}
            </p>
          )}
        </div>
        <Button
          variant="link"
          disabled={saving}
          className="h-11 px-2 text-base"
          aria-label={t.review.editBasic}
          onClick={() => navigate("/onboarding/basic")}
        >
          {t.common.edit}
        </Button>
      </div>
      <dl className="divide-y">
        {rows.map((row) => (
          <div
            key={row.step}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-3 first:pt-0 last:pb-0"
          >
            <dt className="font-semibold text-cuw-navy">{row.title}</dt>
            <dd className="col-start-1 row-start-2 mt-1 text-base text-cuw-secondary [overflow-wrap:anywhere]">
              {row.summary}
            </dd>
            <dd className="col-start-2 row-span-2 row-start-1">
              <Button
                variant="link"
                disabled={saving}
                className="h-11 px-2 text-base"
                aria-label={t.common.edit + " " + row.title}
                onClick={() => navigate("/onboarding/" + row.step, { state })}
              >
                {t.common.edit}
              </Button>
            </dd>
          </div>
        ))}
      </dl>
      <p className="border-t pt-4 text-[15px] text-cuw-secondary">
        {t.review.note}
      </p>
    </AdaptivePortalLayout>
  );
}
