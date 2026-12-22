import { contactDetailsSchema, contactKeys } from "@c2t/types/contact-details";
import { contactCopy } from "@/i18n/contactDetails";
import { ProfileVisibility } from "@/components/onboarding/ProfileVisibility";
import { ChevronDown } from "lucide-react";
import { accountCopy } from "@/i18n/account";
import { DataPurposeButton } from "@/components/pickers/DataPurposeContent";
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
  const { t, language } = useI18n();
  const { session, markOnboardingCompleted } = useSession();
  const { draft, setStep, updateFields } = useOnboarding();
  const navigate = useNavigate();
  const { state } = useLocation();
  const previous = state?.fromBasic
    ? "/onboarding/basic"
    : "/onboarding/interests";
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setStep("review");
  }, [setStep]);

  const contact = contactCopy[language];
  const details = draft.contactDetails ?? {};
  const filled = contactKeys.filter((key) => details[key]?.trim());
  const contactsValid = contactDetailsSchema.safeParse(details).success;
  const editContact = () =>
    navigate("/onboarding/basic", {
      state: { editContact: true, fromBasic: state?.fromBasic },
    });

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
    if (!contactsValid) return editContact();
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
  ];

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.review.navTitle}
      activeStepperKey="review"
      onNavigateStep={handleStepNavigate}
      onBack={() => navigate(previous)}
      footer={
        <Button
          type="button"
          size="lg"
          disabled={saving}
          onClick={handleSave}
          className="h-12 w-full md:h-11 md:w-auto md:min-w-[180px]"
        >
          {saving && <Spinner data-icon="inline-start" />}
          <span>{t.review.submit}</span>
        </Button>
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

      <div className="flex items-center gap-3 border-b pb-5 max-[359px]:gap-2">
        <Avatar className="size-[60px] shrink-0 border border-white shadow-sm max-[359px]:size-[48px]">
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
          className="min-h-11 px-2 text-base max-[359px]:px-0"
          aria-label={t.review.editBasic}
          onClick={() => navigate("/onboarding/basic")}
        >
          {t.common.edit}
        </Button>
      </div>
      <section
        className="min-w-0 border-b pb-4"
        aria-labelledby="review-contact"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="review-contact" className="font-semibold text-cuw-navy">
            {contact.title}
          </h3>
          <Button
            variant="link"
            className="min-h-11 px-2 text-base"
            disabled={saving}
            aria-label={contact.edit}
            onClick={editContact}
          >
            {t.common.edit}
          </Button>
        </div>
        {filled.length ? (
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-base">
            {filled.map((key) => (
              <div key={key} className="contents">
                <dt className="text-cuw-secondary">{contact[key]}</dt>
                <dd className="text-cuw-navy [overflow-wrap:anywhere]">
                  {details[key]}
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="text-cuw-secondary">{contact.empty}</p>
        )}
        {filled.length > 0 && (
          <p className="mt-2 text-sm text-cuw-secondary">{contact.hint}</p>
        )}
        {!contactsValid && (
          <p role="alert" className="text-cuw-red-text">
            {contact.invalid}
          </p>
        )}
      </section>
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
      <div className="space-y-2 border-t pt-4">
        <ProfileVisibility
          value={draft.visibility}
          onChange={(visibility) => updateFields({ visibility })}
          disabled={saving}
        />
        {draft.visibility === "members_only" && (
          <details className="group">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 text-base font-medium text-cuw-blue [&::-webkit-details-marker]:hidden">
              {t.review.directoryPreview}
              <ChevronDown
                className="size-5 shrink-0 group-open:rotate-180"
                aria-hidden
              />
            </summary>
            <div className="space-y-2 rounded-xl bg-cuw-blue-soft p-4 text-[15px] text-cuw-secondary">
              <div className="flex items-center gap-3">
                <Avatar className="size-12 shrink-0">
                  <AvatarImage src={draft.avatarUrl || undefined} alt="" />
                  <AvatarFallback>{initials(name)}</AvatarFallback>
                </Avatar>
                <div className="min-w-0 [overflow-wrap:anywhere]">
                  <p className="font-semibold text-cuw-navy">{name}</p>
                  <p>
                    {t.common.cohortPrefix} {profile?.cohortLabel}
                  </p>
                </div>
              </div>
              <p>{accountCopy[language].cardFriends}</p>
              <p>{t.review.newProfileAudience}</p>
            </div>
          </details>
        )}
        <DataPurposeButton />
      </div>
    </AdaptivePortalLayout>
  );
}
