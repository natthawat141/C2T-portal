import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronRight,
  Check,
  Maximize2,
  BadgeCheck,
  X,
} from "lucide-react";
import {
  ProfileOverview,
  ProfileOptions,
  CoverEditor,
  VisibilityOptions,
} from "./MemberProfile";
import { Link, useLocation } from "react-router";
import {
  communityApi,
  type AccountProfile,
  type EditableProfile,
  type MembershipCard,
} from "@/api/community";
import type { Language, VisibilityOption } from "@/api/types";
import bridge from "@/assets/art/c2t-bridge.webp";
import wordmark from "@/assets/brand/c2t-wordmark.svg";
import { AvatarPicker } from "@/components/onboarding/AvatarPicker";
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogClose,
  DialogDescription,
} from "@/components/ui/dialog";
import { accountCopy, profileLabels } from "@/i18n/account";
import { initials } from "@/lib/initials";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { memberCopy } from "@/i18n/member";
import { useSession } from "@/state/session";
import { CommunityPanel } from "./CommunityContent";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

function ProfileDetails({ profile }: { profile: AccountProfile }) {
  const { language, setLanguage } = useI18n();
  const copy = communityCopy[language];
  const labels = profileLabels[language];
  const { session, setVerifiedAccess } = useSession();
  const [form, setForm] = useState<EditableProfile>({
    ...profile,
    preferredLanguage: language,
  });

  const [baseline, setBaseline] = useState(form);
  const dirty = Object.keys(baseline).some(
    (field) =>
      form[field as keyof EditableProfile] !==
      baseline[field as keyof EditableProfile],
  );
  const patch = (delta: Partial<EditableProfile>) => {
    setForm((previous) => ({ ...previous, ...delta }));
    setStatus("idle");
  };
  const [status, setStatus] = useState<
    "idle" | "saving" | "saved" | "error" | "invalid-date"
  >("idle");
  const [busy, setBusy] = useState(false);
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash.startsWith("#profile-")) return;
    const field = document.getElementById(hash.slice(1));
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [hash]);
  const maxDate = new Date().toISOString().slice(0, 10);

  const textFields = [
    {
      key: "displayName",
      label: copy.profileName,
      required: true,
      maxLength: 100,
    },
    { key: "organization", label: copy.organization, maxLength: 150 },
    { key: "position", label: copy.position, maxLength: 150 },
    { key: "location", label: copy.location, maxLength: 150 },
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || status === "saving") return;
    if (form.birthDate && form.birthDate > maxDate) {
      setStatus("invalid-date");
      return;
    }
    setStatus("saving");
    try {
      const updated = await communityApi.saveProfile({
        cover: form.cover,
        coverPosition: form.coverPosition,
        career: form.career,
        industry: form.industry,
        gender: form.gender,
        genderSelfText: form.genderSelfText,
        interestsTopics: form.interestsTopics,
        networkingGoals: form.networkingGoals,
        bioAudience: form.bioAudience,
        locationAudience: form.locationAudience,
        avatarUrl: form.avatarUrl,
        displayName: form.displayName,
        organization: form.organization,
        position: form.position,
        location: form.location,
        profileBio: form.profileBio,
        preferredLanguage: language,
        visibility: form.visibility,
        birthDate: form.birthDate,
      });
      setForm(updated);
      setBaseline(updated);
      if (session.profile) {
        setVerifiedAccess({
          status: "approved",
          profile: {
            ...session.profile,
            displayName: updated.displayName,
            avatarUrl: updated.avatarUrl,
          },
          existingDraft: session.existingDraft,
          onboardingCompleted: session.onboardingCompleted,
        });
      }
      if (language !== updated.preferredLanguage)
        setLanguage(updated.preferredLanguage);
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  const account = accountCopy[language];
  return (
    <div className="text-cuw-navy">
      <header className="flex items-center justify-between px-4 py-2 sm:px-6">
        <h1 className="text-xl font-semibold">{account.edit}</h1>
        <Link
          to="/account"
          className="inline-flex min-h-11 items-center text-cuw-blue"
          onClick={(e) => {
            if (dirty && !window.confirm(labels.discard)) e.preventDefault();
          }}
        >
          {status === "saved" ? account.close : account.cancel}
        </Link>
      </header>
      <CoverEditor form={form} patch={patch} />
      <section className="px-4 py-5 sm:px-6">
        <p className="mb-5 text-[15px] text-cuw-secondary">
          {copy.registeredName} · {profile.registeredName}
        </p>
        <form
          onSubmit={submit}
          className="space-y-5 [&_label]:text-[15px] [&_input]:text-base [&_button[role=combobox]]:text-base"
          onChange={() => {
            if (status === "saved") setStatus("idle");
          }}
        >
          <AvatarPicker
            value={form.avatarUrl ?? ""}
            name={form.displayName}
            disabled={status === "saving"}
            onBusyChange={setBusy}
            onChange={(avatarUrl) => {
              setForm((data) => ({ ...data, avatarUrl }));
              setStatus("idle");
            }}
          />
          <FieldGroup className="grid min-w-0 gap-4 sm:grid-cols-2">
            {textFields.map(({ key, label, maxLength, ...attributes }) => (
              <Field key={key} className="min-w-0">
                <FieldLabel htmlFor={`profile-${key}`}>{label}</FieldLabel>
                <Input
                  id={`profile-${key}`}
                  maxLength={maxLength}
                  value={form[key]}
                  {...attributes}
                  onChange={(event) =>
                    setForm((data) => ({ ...data, [key]: event.target.value }))
                  }
                />
              </Field>
            ))}
          </FieldGroup>
          <ProfileOptions form={form} patch={patch} />
          <Field>
            <FieldLabel htmlFor="profile-bio">{copy.bio}</FieldLabel>
            <Textarea
              id="profile-bio"
              maxLength={800}
              value={form.profileBio}
              onChange={(event) =>
                setForm((data) => ({ ...data, profileBio: event.target.value }))
              }
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="profile-birthday">{copy.birthDate}</FieldLabel>
            <Input
              id="profile-birthday"
              type="date"
              aria-describedby="profile-birthday-hint"
              max={maxDate}
              value={form.birthDate ?? ""}
              onChange={(event) =>
                setForm((data) => ({
                  ...data,
                  birthDate: event.target.value || null,
                }))
              }
            />
            <p
              id="profile-birthday-hint"
              className="text-xs leading-5 text-cuw-secondary"
            >
              {copy.birthDateHint}
            </p>
          </Field>
          <FieldGroup className="grid min-w-0 gap-4 sm:grid-cols-2">
            <Field className="min-w-0">
              <FieldLabel htmlFor="profile-language">
                {copy.language}
              </FieldLabel>
              <Select
                value={language}
                onValueChange={(value: Language) => {
                  setLanguage(value);
                  setStatus("idle");
                }}
              >
                <SelectTrigger id="profile-language" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="en">English</SelectItem>
                  <SelectItem value="th">ภาษาไทย</SelectItem>
                  <SelectItem value="zh">简体中文</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field className="min-w-0">
              <FieldLabel htmlFor="profile-visibility">
                {copy.visibility}
              </FieldLabel>
              <Select
                value={form.visibility}
                onValueChange={(value: VisibilityOption) => {
                  setForm((data) => ({ ...data, visibility: value }));
                  setStatus("idle");
                }}
              >
                <SelectTrigger id="profile-visibility" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="hidden">
                    {copy.visibilityHidden}
                  </SelectItem>
                  <SelectItem value="members_only">
                    {copy.visibilityMembers}
                  </SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </FieldGroup>
          <VisibilityOptions form={form} patch={patch} />
          <div className="flex flex-wrap items-center gap-3 border-t border-cuw-line pt-4">
            <Button
              type="submit"
              disabled={busy || status === "saving" || !form.displayName.trim()}
              className="min-h-11"
            >
              {status === "saving" ? copy.saving : copy.saveProfile}
            </Button>
            {status === "saved" && (
              <p
                role="status"
                className="inline-flex items-center gap-1.5 text-sm text-cuw-green"
              >
                <Check aria-hidden="true" className="size-4" />
                {copy.saved}
              </p>
            )}
            {(status === "error" || status === "invalid-date") && (
              <p role="alert" className="text-sm text-cuw-red-text">
                {status === "invalid-date"
                  ? copy.birthdayFuture
                  : copy.saveError}
              </p>
            )}
          </div>
        </form>
      </section>
    </div>
  );
}

export function AccountPage() {
  const { pathname, hash } = useLocation();
  const editing = pathname === "/account/edit" || hash.startsWith("#profile-");
  return <AccountView key={editing ? "edit" : "view"} editing={editing} />;
}
function AccountView({ editing }: { editing: boolean }) {
  const resource = useProgrammeResource(communityApi.getProfile);
  return (
    <div className="mx-auto w-full max-w-3xl">
      <ResourceBody resource={resource}>
        {(profile) =>
          editing ? (
            <ProfileDetails profile={profile} />
          ) : (
            <div className="pb-6 text-cuw-navy">
              <ProfileOverview profile={profile} />
            </div>
          )
        }
      </ResourceBody>
    </div>
  );
}

function IdentityCard({ card }: { card: MembershipCard }) {
  const { language, t } = useI18n();
  const copy = communityCopy[language];
  return (
    <article className="relative isolate flex min-h-56 w-full flex-col justify-between gap-6 overflow-hidden rounded-[1.25rem] bg-[#132f4f] p-[clamp(1rem,4vw,2rem)] text-white shadow-lg sm:aspect-[1.65]">
      <img
        src={bridge}
        alt=""
        className="absolute inset-0 -z-20 size-full object-cover opacity-45 mix-blend-luminosity"
      />
      <div className="absolute inset-0 -z-10 bg-linear-to-r from-[#0c2544] via-[#0c2544]/75 to-[#0c2544]/40" />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <img
          src={wordmark}
          alt={t.brand}
          className="h-7 brightness-0 invert sm:h-9"
        />
        <span className="text-[15px] font-medium text-[#f4dbad] sm:text-lg">
          {card.tierLabel}
        </span>
      </div>
      <div className="flex items-center gap-3 sm:gap-5">
        <Avatar className="size-14 border-2 border-[#f8ebd2] sm:size-20">
          <AvatarImage src={card.avatarUrl || undefined} alt="" />
          <AvatarFallback className="bg-[#f8ebd2] text-xl font-semibold text-cuw-navy">
            {initials(card.displayName)}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <p className="text-[clamp(1.3rem,4vw,2rem)] leading-tight font-semibold [overflow-wrap:anywhere]">
            {card.displayName}
          </p>
          {card.position && (
            <p className="mt-1 text-base [overflow-wrap:anywhere]">
              {card.position}
            </p>
          )}
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/35 pt-3 text-[15px]">
        <span className="flex min-w-0 flex-col gap-0.5 [overflow-wrap:anywhere]">
          <span className="text-sm text-white/85">
            {card.studentId
              ? accountCopy[language].studentId
              : accountCopy[language].number}
          </span>
          <strong className="text-base font-semibold tracking-wide tabular-nums">
            {card.studentId ?? card.cardNumber}
          </strong>
        </span>
        <span className="flex items-center gap-1.5">
          <BadgeCheck size={19} aria-hidden="true" />
          {copy.cardStatus}
        </span>
      </div>
    </article>
  );
}

export function MemberCardPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const member = memberCopy[language];
  const account = accountCopy[language];
  const resource = useProgrammeResource(communityApi.getCard);
  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-4">
      <div className="flex items-center gap-2">
        <Link
          to="/account"
          aria-label={copy.backToAccount}
          className="-ml-2 grid size-11 place-items-center rounded-full text-cuw-blue hover:bg-cuw-blue-soft"
        >
          <ArrowLeft size={22} aria-hidden="true" />
        </Link>
        <h1 className="text-2xl font-semibold text-cuw-navy">
          {copy.memberCard}
        </h1>
      </div>
      <ResourceBody resource={resource}>
        {(card) =>
          card.status !== "active" ? (
            <div role="status">
              <p className="mb-4">
                {card.status === "revoked"
                  ? profileLabels[language].revoked
                  : profileLabels[language].unavailable}
              </p>
              <Button asChild>
                <Link to="/chats/rm-concierge">
                  {profileLabels[language].contact}
                </Link>
              </Button>
            </div>
          ) : (
            <>
              <IdentityCard card={card} />
              <Dialog>
                <DialogTrigger asChild>
                  <Button className="min-h-12 w-full rounded-xl text-base">
                    <Maximize2 aria-hidden="true" />
                    {account.full}
                  </Button>
                </DialogTrigger>
                <DialogContent
                  showCloseButton={false}
                  className="h-dvh w-screen max-w-none place-content-center rounded-none bg-[#081c33] text-white sm:max-w-none"
                >
                  <div className="w-[min(92vw,44rem)] max-h-[95dvh] space-y-4 overflow-auto">
                    <div className="flex items-center justify-between">
                      <DialogTitle>{copy.memberCard}</DialogTitle>
                      <DialogClose asChild>
                        <Button variant="secondary" className="min-h-11">
                          <X aria-hidden="true" />
                          {account.close}
                        </Button>
                      </DialogClose>
                    </div>
                    <IdentityCard card={card} />
                    <DialogDescription className="text-center text-base text-slate-200">
                      {account.purpose}
                    </DialogDescription>
                  </div>
                </DialogContent>
              </Dialog>
              <CommunityPanel label={copy.memberCard}>
                <dl className="divide-y divide-cuw-line">
                  {[
                    [account.number, card.cardNumber],
                    [member.cohort, card.cohortLabel],
                  ].map(([label, value]) => (
                    <div
                      key={label}
                      className="flex flex-wrap justify-between gap-x-2 py-3 first:pt-0"
                    >
                      <dt className="text-cuw-secondary">{label}</dt>
                      <dd className="font-semibold text-cuw-navy">{value}</dd>
                    </div>
                  ))}
                </dl>
                <details className="border-t border-cuw-line">
                  <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-medium text-cuw-green">
                    <BadgeCheck aria-hidden="true" size={18} />
                    {account.verified}
                    <ChevronRight
                      className="ms-auto in-open:rotate-90"
                      size={18}
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="pb-3 text-sm text-cuw-secondary">
                    {account.verifyHint}
                  </p>
                </details>
                <p className="text-sm text-cuw-secondary">{account.purpose}</p>
              </CommunityPanel>
            </>
          )
        }
      </ResourceBody>
    </div>
  );
}
