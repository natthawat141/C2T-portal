import { Briefcase, Eye, EyeOff, Globe, MapPin } from "lucide-react";
import garden from "@/assets/art/garden.webp";
import { useAppearance } from "@/appearance/useAppearance";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useI18n } from "@/i18n";
import { initials } from "@/lib/initials";
import { useOnboarding } from "../state/onboarding";
import { useSession } from "@/state/session";

export function LiveMemberPreviewCard() {
  const { t } = useI18n();
  const showArtwork = useAppearance() === "classic";
  const {
    session: { profile },
  } = useSession();
  const { draft } = useOnboarding();
  const displayName = draft.displayName.trim() || profile?.registeredName || "";
  const work = [
    draft.position.trim(),
    draft.organization.trim(),
    draft.industry.trim(),
  ]
    .filter(Boolean)
    .join(" · ");
  const visible = draft.visibility === "members_only";
  const Visibility = visible ? Eye : EyeOff;
  return (
    <aside
      aria-label={t.previewCard.title}
      className="sticky top-24 hidden overflow-hidden rounded-2xl border bg-white text-base text-cuw-secondary shadow-[0_8px_35px_#18365908] lg:block"
    >
      {showArtwork && (
        <img src={garden} alt="" className="aspect-[1.9] w-full object-cover" />
      )}
      <div
        className={`relative ${showArtwork ? "-mt-11" : "pt-7"} flex flex-col items-center gap-3 px-6 pb-6 text-center [overflow-wrap:anywhere]`}
      >
        <Avatar className="size-[88px] border-4 border-white bg-white shadow-sm">
          <AvatarImage
            src={(draft.avatarUrl ?? profile?.avatarUrl) || undefined}
            alt={displayName}
          />
          <AvatarFallback className="bg-cuw-blue-soft text-2xl font-medium text-cuw-blue">
            {initials(displayName)}
          </AvatarFallback>
        </Avatar>
        <div className="w-full">
          <p className="text-[22px] font-semibold text-cuw-navy">
            {displayName}
          </p>
          <p className="mt-1 text-[15px]">
            {t.common.cohortPrefix} {profile?.cohortLabel} ·{" "}
            {profile?.tierLabel}
          </p>
        </div>
        <div className="mt-2 flex w-full flex-col gap-3 border-y py-5 text-left">
          <p className="flex items-start gap-3">
            <Briefcase className="mt-0.5 size-5 shrink-0" />
            <span>
              {work ||
                (draft.career === "other"
                  ? t.previewCard.workUnset
                  : t.careerPicker.options[draft.career])}
            </span>
          </p>
          {draft.location.trim() && (
            <p className="flex items-start gap-3">
              <MapPin className="mt-0.5 size-5 shrink-0" />
              {draft.location}
            </p>
          )}
          <p className="flex items-center gap-3">
            <Globe className="size-5 shrink-0" />
            {t.loginLanguage[`${draft.preferredLanguage}Title`]}
          </p>
          {draft.profileBio.trim() && (
            <p className="line-clamp-3">{draft.profileBio}</p>
          )}
        </div>
        <p className="mt-2 flex items-center gap-2 text-[15px] font-medium text-cuw-blue">
          <Visibility className="size-5 shrink-0" />
          {visible
            ? t.previewCard.visibilityPublic
            : t.previewCard.visibilityPrivate}
        </p>
      </div>
    </aside>
  );
}
