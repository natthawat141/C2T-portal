import { ScheduleBack } from "./ScheduleLink";
import { useEffect, useState, type FormEvent } from "react";
import { ChevronRight, Check, LockKeyhole } from "lucide-react";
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
} from "@/api/community";
import type { Language, VisibilityOption } from "@/api/types";
import { AvatarPicker } from "@/components/onboarding/AvatarPicker";
import { accountCopy, profileLabels } from "@/i18n/account";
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
import { useSession } from "@/state/session";
import { StudentCard, CardViewer, CardOwnerDetails } from "./StudentCard";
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
  const { hash, state } = useLocation();
  const privacy = hash === "#profile-visibility";
  const back =
    privacy && state?.from === "card"
      ? "/account/card"
      : privacy && state?.from === "settings"
        ? "/account/settings"
        : "/account";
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
        preferredLanguage: privacy ? profile.preferredLanguage : language,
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
      if (!privacy && language !== updated.preferredLanguage)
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
        <h1 className="text-xl font-semibold">
          {privacy ? copy.visibility : account.edit}
        </h1>
        <Link
          to={back}
          className="inline-flex min-h-11 items-center text-cuw-blue"
          onClick={(e) => {
            if (dirty && !window.confirm(labels.discard)) e.preventDefault();
          }}
        >
          {status === "saved" ? account.close : account.cancel}
        </Link>
      </header>
      {!privacy && <CoverEditor form={form} patch={patch} />}
      <section className="px-4 py-5 sm:px-6">
        {!privacy && (
          <p className="mb-5 text-[15px] text-cuw-secondary">
            {copy.registeredName} · {profile.registeredName}
          </p>
        )}
        <form
          onSubmit={submit}
          className="space-y-5 [&_label]:text-[15px] [&_input]:text-base [&_button[role=combobox]]:text-base"
          onChange={() => {
            if (status === "saved") setStatus("idle");
          }}
        >
          {!privacy && (
            <>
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
                        setForm((data) => ({
                          ...data,
                          [key]: event.target.value,
                        }))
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
                    setForm((data) => ({
                      ...data,
                      profileBio: event.target.value,
                    }))
                  }
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="profile-birthday">
                  {copy.birthDate}
                </FieldLabel>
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
            </>
          )}
          <FieldGroup
            className={
              privacy
                ? "grid min-w-0 gap-4"
                : "grid min-w-0 gap-4 sm:grid-cols-2"
            }
          >
            {!privacy && (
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
            )}
            <Field className="min-w-0">
              <FieldLabel htmlFor="profile-visibility">
                {privacy ? account.visibilityQuestion : copy.visibility}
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
              <p className="text-[15px] text-cuw-secondary">
                {form.visibility === "hidden"
                  ? account.cardHidden
                  : account.cardFriends}
              </p>
            </Field>
          </FieldGroup>
          <VisibilityOptions form={form} patch={patch} />
          <div className="flex flex-wrap items-center gap-3 border-t border-cuw-line pt-4">
            <Button
              type="submit"
              disabled={busy || status === "saving" || !form.displayName.trim()}
              className="min-h-12 w-full text-base"
            >
              {status === "saving"
                ? copy.saving
                : privacy
                  ? account.saveVisibility
                  : copy.saveProfile}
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

export function MemberCardPage() {
  const { language } = useI18n();
  const copy = communityCopy[language];

  const account = accountCopy[language];
  const resource = useProgrammeResource(communityApi.getCard);
  return (
    <div className="mx-auto w-full max-w-xl space-y-4 px-4 py-4">
      <div className="flex items-center gap-2">
        <ScheduleBack iconOnly fallback="/account" label={copy.backToAccount} />
        <h1 className="text-[22px] font-semibold text-cuw-navy">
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
              <StudentCard card={card} />
              <CardOwnerDetails card={card} />
              <div className="pt-2">
                <CardViewer card={card} />
                <Link
                  to="/account#profile-visibility"
                  state={{ from: "card" }}
                  className="mt-3 flex min-h-14 items-center gap-3 py-3 text-[15px] leading-6 text-cuw-secondary hover:text-cuw-blue"
                >
                  <LockKeyhole
                    aria-hidden="true"
                    size={18}
                    className="shrink-0"
                  />
                  <span className="grow">
                    {card.cardAudience === "friends"
                      ? account.cardFriends
                      : account.cardHidden}
                  </span>
                  <ChevronRight
                    size={18}
                    className="shrink-0"
                    aria-hidden="true"
                  />
                </Link>
              </div>
            </>
          )
        }
      </ResourceBody>
    </div>
  );
}
