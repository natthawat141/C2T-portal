import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import { profileChoices, detailChoices } from "@/shared/profileAudiences";
import { AudiencePicker } from "@/components/common/AudiencePicker";
import { ProfileLinks, SocialAudience } from "./ProfileLinks";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { isLocalDemo } from "@/api/portal";
import { AppearanceShortcut } from "@/appearance/AppearancePicker";
import { LuxuryLanguageSwitcher } from "@/components/common/LuxuryLanguageSwitcher";
import { alertLabels } from "@/i18n/notifications";
import { Link } from "react-router";
import {
  BadgeCheck,
  BriefcaseBusiness,
  ChevronRight,
  IdCard,
  QrCode,
  MapPin,
  Pencil,
  Phone,
  Settings,
  Bell,
  LockKeyhole,
  CircleHelp,
  BookOpen,
} from "lucide-react";
import type { CareerOption } from "@/api/types";
import type { AccountProfile, EditableProfile } from "@/api/community";
import { Avatar, AvatarImage, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { initials } from "@/lib/initials";
import { ChoiceSelect } from "@/components/ui/select";
import { guideTitle } from "@/i18n/guide";
import { useI18n } from "@/i18n";
import { accountCopy, profileLabels } from "@/i18n/account";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import bridge from "@/assets/art/c2t-bridge.webp";
import garden from "@/assets/art/garden.webp";
import roundtable from "@c2t/brand/c2t-roundtable.webp";
import river from "@/assets/art/sino-thai-editorial-panel.png";

const covers = { bridge, garden, roundtable, river };
export function ProfileCover({
  form,
  compact = false,
}: {
  form: Pick<EditableProfile, "cover" | "coverPosition">;
  compact?: boolean;
}) {
  return (
    <img
      src={covers[form.cover ?? "bridge"]}
      className={
        compact
          ? "h-[clamp(6rem,27vw,9rem)] w-full object-cover"
          : "aspect-[3/1] max-h-56 w-full object-cover"
      }
      style={{ objectPosition: "50% " + (form.coverPosition ?? 50) + "%" }}
      alt=""
    />
  );
}
export function ProfileOverview({ profile }: { profile: AccountProfile }) {
  const { language, t } = useI18n();
  const labels = profileLabels[language];
  const copy = communityCopy[language];
  const account = accountCopy[language];
  return (
    <>
      <div className="member-cover relative">
        <ProfileCover form={profile} />
        <Link
          to="/account/settings"
          className="absolute top-2 right-3 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-white/95 px-3 text-[16px] font-medium sm:top-3 sm:right-4 sm:px-4 sm:text-base text-cuw-blue shadow-sm hover:bg-white"
        >
          <Settings size={18} aria-hidden="true" />
          {account.settings}
        </Link>
      </div>
      <div className="member-bio px-5 sm:px-7">
        <div className="flex items-end justify-between gap-2">
          <Avatar className="relative -mt-[min(2.75rem,12vw)] size-[min(6rem,26vw)] border-[3px] border-white bg-white sm:size-28">
            <AvatarImage src={profile.avatarUrl || undefined} alt="" />
            <AvatarFallback className="bg-cuw-blue-soft text-xl">
              {initials(profile.displayName)}
            </AvatarFallback>
          </Avatar>
          <Button
            variant="secondary"
            className="mt-3 h-auto min-h-[44px] min-w-0 rounded-full px-3 py-2 text-[15px] whitespace-normal sm:px-4"
            asChild
          >
            <Link to="/account/edit">
              <Pencil />
              {account.edit}
            </Link>
          </Button>
        </div>
        <h1 className="mt-3 text-[26px] font-semibold [overflow-wrap:anywhere]">
          {profile.displayName}
        </h1>
        <p className="mt-1 text-cuw-secondary [overflow-wrap:anywhere]">
          {[profile.position, profile.organization].filter(Boolean).join(" · ")}
        </p>
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px] text-cuw-blue">
            <BadgeCheck
              size={19}
              className="shrink-0 text-cuw-green"
              aria-label={account.verified}
            />
            {!capabilities.connected && memberCopy[language].cohort + " "}
            {profile.cohortLabel}
            {(!capabilities.connected || profile.tierLabel !== "C2T") &&
              " · " + profile.tierLabel}
            <ChevronRight size={16} className="group-open:rotate-90" />
          </summary>
          <p className="pb-3 text-cuw-secondary">{account.verifyHint}</p>
        </details>
        {profile.location && (
          <p className="flex items-center gap-2 text-cuw-secondary [overflow-wrap:anywhere]">
            <MapPin size={16} className="shrink-0" />
            {profile.location}
          </p>
        )}
        <div className="member-social">
          {!officeMode && <ProfileLinks links={profile.socialLinks} owner />}
        </div>
        <div className="member-card-link -mx-5 mt-4 border-y-[7px] border-cuw-surface px-5 sm:-mx-7 sm:px-7">
          <Link
            to="/account/card"
            className="flex min-h-14 items-center gap-3 font-medium text-cuw-navy"
          >
            <IdCard className="text-cuw-blue" size={21} aria-hidden />
            {copy.viewCard}
            <ChevronRight
              size={18}
              className="ms-auto text-cuw-secondary"
              aria-hidden
            />
          </Link>
        </div>
        <div className="member-preferences border-b border-cuw-line">
          <ScheduleLink
            to="/account/qr"
            className="flex min-h-14 items-center gap-3 font-medium text-cuw-navy"
          >
            <QrCode className="text-cuw-blue" size={21} aria-hidden />
            {
              {
                th: officeMode ? "QR เข้าเรียน" : "QR เข้าเรียนและเพิ่มเพื่อน",
                en: officeMode ? "Check-in QR" : "QR for check-in and friends",
                zh: officeMode ? "签到二维码" : "签到与添加好友二维码",
              }[language]
            }
            <ChevronRight
              className="ms-auto text-cuw-secondary"
              size={18}
              aria-hidden
            />
          </ScheduleLink>
          <LuxuryLanguageSwitcher rowLabel={copy.language} />
          <AppearanceShortcut />
          {[
            ...(officeMode
              ? [
                  {
                    href: "/account/contact",
                    label: account.rmContact,
                    Icon: Phone,
                  },
                ]
              : []),
            {
              href: "/account/settings#alerts",
              label: alertLabels[language].settings,
              Icon: Bell,
            },
            {
              href: "/account#profile-visibility",
              label: copy.visibility,
              Icon: LockKeyhole,
              value:
                profile.visibility === "hidden"
                  ? copy.visibilityHidden
                  : copy.visibilityMembers,
            },
            {
              href: "/account/guide",
              label: guideTitle[language],
              Icon: BookOpen,
            },
            {
              href: "/support",
              label: memberCopy[language].openHelpCenter,
              Icon: CircleHelp,
            },
          ]
            .filter(
              (item) =>
                (!officeMode || item.href !== "/account#profile-visibility") &&
                (!capabilities.connected ||
                  item.href !== "/account/settings#alerts"),
            )
            .map(({ href, label, Icon, value }) => (
              <Link
                state={
                  href === "/support" || href === "/account/guide"
                    ? { from: "/account" }
                    : undefined
                }
                key={href}
                to={href}
                className="flex min-h-14 items-center gap-3 py-2 font-medium text-cuw-navy hover:text-cuw-blue"
              >
                <Icon
                  size={21}
                  className="shrink-0 text-cuw-blue"
                  aria-hidden="true"
                />
                <span className="flex flex-1 flex-wrap justify-between gap-x-2">
                  <span>{label}</span>
                  {value && (
                    <span className="font-normal text-[15px] text-cuw-secondary">
                      {value}
                    </span>
                  )}
                </span>
                <ChevronRight
                  size={18}
                  className="shrink-0 text-cuw-secondary"
                  aria-hidden="true"
                />
              </Link>
            ))}
        </div>
        <dl className="mt-4 divide-y divide-cuw-line">
          {[
            [copy.bio, profile.profileBio],
            [
              labels.career,
              [
                profile.career &&
                  profile.career !== "other" &&
                  t.careerPicker.options[profile.career],
                profile.industry,
              ]
                .filter(Boolean)
                .join(" · "),
            ],
            [labels.interestsTopics, profile.interestsTopics],
            [labels.networkingGoals, profile.networkingGoals],
          ].map(
            ([title, value]) =>
              value && (
                <div key={title} className="py-4">
                  <dt className="font-semibold">{title}</dt>
                  <dd className="mt-1 leading-7 whitespace-pre-wrap text-cuw-secondary [overflow-wrap:anywhere]">
                    {value}
                  </dd>
                </div>
              ),
          )}
        </dl>
      </div>
    </>
  );
}
type EditProps = {
  form: EditableProfile;
  patch: (delta: Partial<EditableProfile>) => void;
};
export function CoverEditor({ form, patch }: EditProps) {
  const { language } = useI18n();
  const labels = profileLabels[language];
  return (
    <>
      <ProfileCover form={form} />
      <details className="mx-4 border-b border-cuw-line py-1 sm:mx-6">
        <summary className="min-h-11 cursor-pointer py-2.5 font-medium text-cuw-blue">
          {labels.cover}
        </summary>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {(Object.keys(covers) as Array<keyof typeof covers>).map(
            (key, index) => (
              <button
                type="button"
                key={key}
                aria-pressed={key === form.cover}
                className="rounded-lg border-2 border-transparent p-1 text-sm aria-pressed:border-cuw-blue"
                onClick={() => patch({ cover: key, coverPosition: 50 })}
              >
                <img
                  src={covers[key]}
                  className="mb-1 aspect-[2/1] w-full rounded-md object-cover"
                  alt=""
                />
                {labels.names[index]}
              </button>
            ),
          )}
        </div>
        <label className="mt-4 block">
          {labels.position}
          <input
            type="range"
            value={form.coverPosition ?? 50}
            onChange={(e) => patch({ coverPosition: e.target.valueAsNumber })}
            className="block h-11 w-full accent-cuw-blue"
          />
        </label>
      </details>
    </>
  );
}
export function ProfileOptions({ form, patch }: EditProps) {
  const { language, t } = useI18n();
  const labels = profileLabels[language];
  const careers = Object.keys(t.careerPicker.options) as CareerOption[];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <label htmlFor="profile-career">{labels.career}</label>
        <ChoiceSelect
          id="profile-career"
          className="mt-2"
          value={form.career ?? "other"}
          onValueChange={(career) => patch({ career })}
          options={careers.map((value) => ({
            value,
            label: t.careerPicker.options[value],
          }))}
        />
      </div>
      <label>
        {labels.industry}
        <Input
          className="mt-2"
          maxLength={150}
          value={form.industry ?? ""}
          onChange={(e) => patch({ industry: e.target.value })}
        />
      </label>
      {(["interestsTopics", "networkingGoals"] as const).map((key) => (
        <label key={key}>
          {labels[key]}
          <Textarea
            className="mt-2"
            maxLength={2048}
            value={form[key] ?? ""}
            onChange={(e) => patch({ [key]: e.target.value })}
          />
        </label>
      ))}
      <div>
        <label htmlFor="profile-gender">{t.basic.genderLabel}</label>
        <ChoiceSelect
          id="profile-gender"
          className="mt-2"
          value={form.gender ?? "unspecified"}
          onValueChange={(gender) => patch({ gender, genderSelfText: "" })}
          options={(["unspecified", "male", "female", "self"] as const).map(
            (value) => ({
              value,
              label: t.gender[value],
            }),
          )}
        />
      </div>
      {form.gender === "self" && (
        <label>
          {t.gender.selfInputLabel}
          <Input
            className="mt-2"
            maxLength={120}
            value={form.genderSelfText ?? ""}
            onChange={(e) => patch({ genderSelfText: e.target.value })}
          />
        </label>
      )}
    </div>
  );
}
export function VisibilityOptions({ form, patch }: EditProps) {
  const { language, t } = useI18n();
  const labels = profileLabels[language];
  const hidden = form.visibility === "hidden";
  const account = accountCopy[language];
  const cardHint = isLocalDemo ? account.cardFriends : account.cardHidden;
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-white p-1.5 sm:p-2">
        <AudiencePicker
          id="profile-visibility"
          title={account.visibilityQuestion}
          label={form.displayName}
          subtitle={labels.profile}
          icon={
            <Avatar className="size-10">
              <AvatarImage src={form.avatarUrl || undefined} alt="" />
              <AvatarFallback className="bg-cuw-blue-soft font-semibold text-cuw-blue">
                {initials(form.displayName)}
              </AvatarFallback>
            </Avatar>
          }
          choices={profileChoices}
          value={form.visibility}
          onChange={(visibility) => patch({ visibility })}
        />
      </div>
      {!hidden && (
        <div className="rounded-2xl bg-white p-1.5 sm:p-2">
          <AudiencePicker
            id="bioAudience"
            title={labels.bio}
            label={labels.bio}
            icon={<BriefcaseBusiness size={20} />}
            choices={detailChoices}
            value={form.bioAudience ?? "hidden"}
            onChange={(bioAudience) => patch({ bioAudience })}
          />
          <SocialAudience form={form} patch={patch} />
          <AudiencePicker
            id="locationAudience"
            title={labels.location}
            label={labels.location}
            icon={<MapPin size={20} />}
            choices={detailChoices}
            value={form.locationAudience ?? "hidden"}
            onChange={(locationAudience) => patch({ locationAudience })}
          />
        </div>
      )}
      <p
        aria-live="polite"
        className="px-2 text-[15px] leading-6 text-cuw-secondary"
      >
        {hidden
          ? t.review.visibilityHidden
          : [labels.networkHint, cardHint].join(" ")}
      </p>
    </div>
  );
}
