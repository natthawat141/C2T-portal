import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router";
import arrival from "@/assets/art/sino-thai-welcome-arrival.png";
import bridge from "@/assets/art/c2t-bridge.webp";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";
import { useSession } from "@/state/session";

export default function ReturningPage() {
  const { t } = useI18n();
  const {
    session: { profile },
  } = useSession();
  const navigate = useNavigate();
  const name = profile?.displayName || profile?.registeredName || "";
  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.returning.navTitle}
      panelImage={arrival}
      mobileArtwork={bridge}
      contentWidth="wide"
    >
      <div className="flex flex-col items-center text-center">
        <Avatar className="relative -mt-11 mb-5 size-24 border-4 border-white bg-white shadow-md md:mt-0">
          <AvatarImage src={profile?.avatarUrl || undefined} alt={name} />
          <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
        <h1>{t.returning.title.replace("{name}", name)}</h1>
        {profile && (
          <p className="mt-3 text-base text-cuw-secondary">
            {t.done.tierMeta
              .replace("{tier}", profile.tierLabel)
              .replace("{cohort}", profile.cohortLabel)}
          </p>
        )}
        <p className="mt-5 text-[17px] text-cuw-green">
          {t.returning.subtitle}
        </p>
        <Button
          size="lg"
          onClick={() => navigate("/home")}
          className="mt-7 w-full max-w-sm gap-3"
        >
          {t.returning.submit}
          <ArrowRight data-icon="inline-end" />
        </Button>
        <Button
          variant="link"
          onClick={() => navigate("/account")}
          className="mt-3 h-11 text-base"
        >
          {t.returning.editProfileAction}
        </Button>
      </div>
    </AdaptivePortalLayout>
  );
}
