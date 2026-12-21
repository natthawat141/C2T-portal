import { ArrowRight, Check } from "lucide-react";
import { useNavigate } from "react-router";
import arrival from "@/assets/art/sino-thai-welcome-arrival.png";
import table from "@c2t/brand/c2t-roundtable.webp";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";
import { useSession } from "@/state/session";

export default function OnboardingDonePage() {
  const { t } = useI18n();
  const {
    session: { profile },
  } = useSession();
  const navigate = useNavigate();
  const name = profile?.displayName || profile?.registeredName || "";

  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.done.navTitle}
      panelImage={arrival}
      mobileArtwork={table}
      contentWidth="wide"
    >
      <div className="flex w-full flex-col items-center text-center">
        <div className="c2t-done-avatar relative -mt-9 mb-6 md:mt-0">
          <Avatar className="size-24 border-4 border-white bg-white shadow-md">
            <AvatarImage src={profile?.avatarUrl || undefined} alt={name} />
            <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
              {initials(name)}
            </AvatarFallback>
          </Avatar>
          <span className="absolute right-0 bottom-0 grid size-8 place-items-center rounded-full border-2 border-white bg-cuw-green text-white">
            <Check aria-hidden="true" className="size-5" />
          </span>
        </div>
        <h1>{t.done.title}</h1>
        <p className="mt-3 text-xl font-medium text-cuw-navy [overflow-wrap:anywhere]">
          {name}
        </p>
        {profile && (
          <p className="mt-1 text-base text-cuw-secondary">
            {t.done.tierMeta
              .replace("{tier}", profile.tierLabel)
              .replace("{cohort}", profile.cohortLabel)}
          </p>
        )}
        <p className="mt-6 max-w-[35ch] text-pretty text-[17px] leading-relaxed text-cuw-secondary">
          {t.done.subtitle}
        </p>
        <Button
          size="lg"
          onClick={() => navigate("/home")}
          className="mt-7 w-full max-w-sm gap-3"
        >
          {t.done.submit}
          <ArrowRight data-icon="inline-end" />
        </Button>
      </div>
    </AdaptivePortalLayout>
  );
}
