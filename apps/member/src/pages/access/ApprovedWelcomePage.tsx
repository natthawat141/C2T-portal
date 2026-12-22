import { ArrowRight, BadgeCheck } from "lucide-react";
import { Navigate, useNavigate } from "react-router";
import bridge from "@/assets/art/c2t-bridge.webp";
import arrival from "@/assets/art/sino-thai-welcome-arrival.png";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { PauseSetupButton } from "@/components/pickers/PauseContent";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";
import { useOnboarding } from "@/state/onboarding";
import { useSession } from "@/state/session";

export default function ApprovedWelcomePage() {
  const { t, language } = useI18n();
  const { session } = useSession();
  const { draft } = useOnboarding();
  const navigate = useNavigate();

  if (!session.verified || session.status !== "approved" || !session.profile) {
    return <Navigate to="/login" replace />;
  }
  if (session.onboardingCompleted) return <Navigate to="/home" replace />;

  const profile = session.profile;
  const name =
    profile.displayName?.trim() ||
    draft.displayName.trim() ||
    profile.registeredName;
  const copy = t.accessStatus;

  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.brand}
      showLanguage={false}
      panelImage={arrival}
      mobileArtwork={bridge}
      contentWidth="wide"
    >
      <div className="flex w-full flex-col items-center text-center ">
        <Avatar className="relative -mt-11 mb-5 size-[88px] border-[3px] border-white bg-white shadow-[0_5px_20px_#162d4c1c] md:mt-0 md:size-24">
          <AvatarImage
            src={(draft.avatarUrl ?? profile.avatarUrl) || undefined}
            alt=""
          />
          <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <h1 className="text-balance font-serif-editorial text-[clamp(2.05rem,6vw,2.875rem)] leading-[1.14] font-medium tracking-tight text-cuw-navy [overflow-wrap:anywhere] [&:lang(th)]:leading-[1.5] [&:lang(th)]:tracking-normal">
          {copy.approvedTitle.replace("{name}", name)}
        </h1>
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2 text-base text-cuw-secondary">
          <span>
            {copy.approvedMeta.replace(
              "{cohort}",
              profile.cohortLabel.replace(/^0/, ""),
            )}
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1 text-cuw-green">
            <BadgeCheck aria-hidden="true" className="size-4" />
            {copy.approvedBadge}
          </span>
        </p>
        <p className="mt-6 max-w-[36ch] text-pretty text-[17px] leading-relaxed text-cuw-secondary">
          {copy.approvedBody}
        </p>
        <Button
          type="button"
          size="lg"
          onClick={() => navigate("/onboarding/" + draft.step)}
          className="mt-7 w-full max-w-sm gap-3"
        >
          {draft.step === "basic"
            ? copy.approvedPrimary
            : t.resume.continueAction}
          <ArrowRight aria-hidden="true" className="size-4" />
        </Button>
        <Button
          type="button"
          variant="link"
          onClick={() => navigate("/onboarding/language")}
          className="mt-3 h-11 text-base font-normal text-cuw-secondary"
        >
          {
            {
              th: "เปลี่ยนภาษาและธีม",
              en: "Change language and theme",
              zh: "更改语言和主题",
            }[language]
          }
        </Button>
        <PauseSetupButton step={draft.step} />
      </div>
    </AdaptivePortalLayout>
  );
}
