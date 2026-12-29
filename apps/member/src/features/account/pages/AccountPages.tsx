import { capabilities } from "@/api/capabilities";
import { officeMode } from "@/api/officeSession";
import { ContactFields } from "@/components/profile/ContactFields";
import { useContactValidation } from "@/hooks/useContactValidation";
import { socialUrl, type SocialLink } from "@c2t/types/social-links";
import { SocialLinkEditor } from "../components/ProfileLinks";
import { socialCopy } from "@/i18n/social";
import { apiRequest } from "@/api/portal";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { ScheduleBack } from "@/components/layout/ScheduleLink";
import { useEffect, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  ChevronRight,
  ChevronDown,
  Check,
  LockKeyhole,
} from "lucide-react";
import {
  ProfileOverview,
  ProfileOptions,
  CoverEditor,
  VisibilityOptions,
} from "../components/MemberProfile";
import { Link, useLocation } from "react-router";
import {
  communityApi,
  type AccountProfile,
  type EditableProfile,
} from "@/api/community";
import { AvatarPicker } from "@/components/profile/AvatarPicker";
import { accountCopy, profileLabels } from "@/i18n/account";
import { translateGuide } from "@/i18n/guide";
import { Button } from "@/components/ui/button";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { useSession } from "@/state/session";
import {
  StudentCard,
  CardViewer,
  CardOwnerDetails,
} from "../components/StudentCard";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

// Keep company, shared and numeric profile URLs intact when a handle cannot reproduce them.
function editableLinks(links: SocialLink[] = []) {
  return links.map((link) => {
    if (link.platform === "other") return link;
    const url = link.url.replace(/\/$/, "");
    const handle = "@" + url.split("/").at(-1);
    return socialUrl(link.platform, handle) === url
      ? { ...link, url: handle }
      : link;
  });
}

function ProfileDetails({ profile }: { profile: AccountProfile }) {
  const { language, t } = useI18n();
  const copy = communityCopy[language];
  const labels = profileLabels[language];
  const { session, setVerifiedAccess } = useSession();
  const [form, setForm] = useState<EditableProfile>({
    ...profile,
    preferredLanguage: language,
    socialAudience: profile.socialAudience ?? "friends",
    socialLinks: editableLinks(profile.socialLinks),
  });

  const contacts = useContactValidation(form.contactDetails);
  const [baseline, setBaseline] = useState(form);
  const dirty = Object.keys({ ...baseline, ...form }).some((field) =>
    field === "socialLinks"
      ? JSON.stringify(form.socialLinks?.filter((link) => link.url.trim())) !==
        JSON.stringify(baseline.socialLinks)
      : form[field as keyof EditableProfile] !==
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
  const { hash, state, search } = useLocation();
  const privacy = !officeMode && hash === "#profile-visibility";
  const linksOnly = !officeMode && hash === "#profile-social";
  const welcome =
    officeMode && new URLSearchParams(search).get("welcome") === "1";
  const tr = translateGuide(language);
  const fullEdit = !privacy && !linksOnly;
  useUnsavedChanges(dirty || busy, labels.discard);
  const back =
    privacy && state?.from === "/account/qr?mode=friend"
      ? "/account/qr?mode=friend"
      : privacy && state?.from === "card"
        ? "/account/card"
        : state?.from === "settings"
          ? "/account/settings"
          : "/account";
  useEffect(() => {
    if (!hash.startsWith("#profile-")) return;
    const field = document.getElementById(
      hash === "#profile-visibility"
        ? "profile-visibility-title"
        : hash.slice(1),
    );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [hash]);
  const maxDate = new Date().toISOString().slice(0, 10);

  const textFields = [
    {
      key: "displayName",
      label: copy.profileName,
      required: true,
      maxLength: officeMode ? 120 : 100,
    },
    { key: "organization", label: copy.organization, maxLength: 150 },
    { key: "position", label: copy.position, maxLength: 150 },
    { key: "location", label: copy.location, maxLength: 150 },
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || status === "saving") return;
    if (fullEdit && !contacts.validate()) return;
    if (form.birthDate && form.birthDate > maxDate) {
      setStatus("invalid-date");
      return;
    }
    setStatus("saving");
    try {
      const updated = await communityApi.saveProfile({
        contactDetails: fullEdit ? form.contactDetails : undefined,
        cover: form.cover,
        coverPosition: form.coverPosition,
        career: form.career,
        industry: form.industry,
        gender: form.gender,
        genderSelfText: form.genderSelfText,
        interestsTopics: form.interestsTopics,
        networkingGoals: form.networkingGoals,
        socialLinks: officeMode
          ? undefined
          : form.socialLinks?.filter((link) => link.url.trim()),
        socialAudience: officeMode ? undefined : form.socialAudience,
        bioAudience: form.bioAudience,
        locationAudience: form.locationAudience,
        avatarUrl: form.avatarUrl,
        displayName: form.displayName,
        organization: form.organization,
        position: form.position,
        location: form.location,
        profileBio: form.profileBio,
        preferredLanguage: fullEdit ? language : profile.preferredLanguage,
        visibility: form.visibility,
        birthDate: form.birthDate,
      });
      const saved = {
        ...updated,
        socialLinks: editableLinks(updated.socialLinks),
      };
      setForm(saved);
      setBaseline(saved);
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
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }

  const account = accountCopy[language];
  if (privacy) {
    return (
      <form
        onSubmit={submit}
        className="mx-auto max-w-xl px-3 pb-6 text-cuw-navy sm:px-5 sm:pt-4"
      >
        <header className="mb-2 flex min-h-16 items-center gap-2">
          <Link
            to={back}
            aria-label={status === "saved" ? account.close : account.cancel}
            className="member-row -ms-1 grid size-11 shrink-0 place-items-center text-cuw-blue"
          >
            <ArrowLeft aria-hidden size={22} />
          </Link>
          <h1
            id="profile-visibility-title"
            tabIndex={-1}
            className="flex-1 text-xl font-semibold leading-snug outline-none"
          >
            {copy.visibility}
          </h1>
          {status === "saved" ? (
            <span
              role="status"
              className="inline-flex items-center gap-1 text-[15px] text-cuw-green"
            >
              <Check aria-hidden size={16} />
              {labels.saved}
            </span>
          ) : (
            dirty && (
              <button
                type="submit"
                disabled={status === "saving"}
                className="member-row min-h-11 px-2 font-semibold text-cuw-blue"
              >
                {status === "saving" ? copy.saving : socialCopy[language].save}
              </button>
            )
          )}
        </header>
        <fieldset disabled={status === "saving"} className="min-w-0">
          <VisibilityOptions form={form} patch={patch} />
        </fieldset>
        {(status === "error" || status === "invalid-date") && (
          <p role="alert" className="mt-3 text-cuw-red-text">
            {status === "invalid-date" ? copy.birthdayFuture : copy.saveError}
          </p>
        )}
      </form>
    );
  }
  return (
    <div className="member-profile-edit text-cuw-navy">
      <header className="flex items-center justify-between px-4 py-2 sm:px-6">
        <h1 className="text-xl font-semibold">
          {welcome
            ? tr("ตั้งค่าโปรไฟล์", "Set up your profile", "设置个人资料")
            : linksOnly
              ? socialCopy[language].socialTitle
              : account.edit}
        </h1>
        <Link
          to={welcome ? "/home" : back}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-cuw-blue"
        >
          {welcome
            ? tr("ไปหน้าหลัก", "Go to Home", "前往首页")
            : status === "saved"
              ? account.close
              : account.cancel}
        </Link>
      </header>
      {welcome && (
        <p className="px-4 pb-4 text-base text-cuw-secondary sm:px-6">
          {tr(
            "ยินดีต้อนรับสู่ C2T เลือกชื่อที่จะแสดงในรุ่นและเพิ่มรูปได้เลย หรือกลับมาแก้ภายหลังที่เมนู ฉัน",
            "Welcome to C2T. Choose the name your cohort will see and add a photo, or finish later under Me.",
            "欢迎加入 C2T。您可以设置班级显示名和头像，也可以稍后在「我」中编辑。",
          )}
        </p>
      )}
      {fullEdit && (
        <fieldset disabled={status === "saving"}>
          <CoverEditor form={form} patch={patch} />
        </fieldset>
      )}
      <section className="px-4 py-5 sm:px-6">
        {fullEdit && (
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
          <fieldset
            disabled={status === "saving"}
            className="min-w-0 space-y-5"
          >
            {fullEdit && (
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
                  {textFields.map(
                    ({ key, label, maxLength, ...attributes }) => (
                      <Field key={key} className="min-w-0">
                        <FieldLabel htmlFor={`profile-${key}`}>
                          {label}
                        </FieldLabel>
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
                    ),
                  )}
                </FieldGroup>
                <ContactFields
                  value={form.contactDetails}
                  onChange={(contactDetails) => patch({ contactDetails })}
                  errors={contacts.errors}
                />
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
                {!officeMode && (
                  <details className="group">
                    <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-3 text-base font-medium text-cuw-blue [&::-webkit-details-marker]:hidden">
                      {socialCopy[language].socialTitle}
                      <ChevronDown
                        className="size-5 shrink-0 group-open:rotate-180"
                        aria-hidden
                      />
                    </summary>
                    <SocialLinkEditor form={form} patch={patch} />
                  </details>
                )}
                <details className="group">
                  <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-2 py-3 text-base font-medium text-cuw-blue [&::-webkit-details-marker]:hidden">
                    {t.basic.optional}
                    <ChevronDown
                      className="size-5 shrink-0 group-open:rotate-180"
                      aria-hidden
                    />
                  </summary>
                  <div className="space-y-4 pt-2">
                    <ProfileOptions form={form} patch={patch} />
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
                  </div>
                </details>
              </>
            )}
            {linksOnly && <SocialLinkEditor form={form} patch={patch} />}
          </fieldset>
          <div className="flex flex-wrap items-center gap-3 border-t border-cuw-line pt-4">
            <Button
              type="submit"
              disabled={busy || status === "saving" || !form.displayName.trim()}
              className="min-h-12 w-full text-base"
            >
              {status === "saving"
                ? copy.saving
                : linksOnly
                  ? socialCopy[language].save
                  : copy.saveProfile}
            </Button>
            {welcome && status === "saved" && (
              <Button asChild variant="outline" className="min-h-12 w-full">
                <Link to="/home" replace>
                  {tr("ไปหน้าหลัก", "Go to Home", "前往首页")}
                </Link>
              </Button>
            )}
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

function loadCohorts(signal: AbortSignal) {
  return apiRequest<{ id: string; label: string; current: boolean }[]>(
    "/cohorts",
    { signal },
  );
}
function CohortPicker() {
  const resource = useProgrammeResource(loadCohorts);
  const { language, t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function choose(id: string) {
    setBusy(true);
    try {
      const result = await apiRequest<{ onboardingCompleted: boolean }>(
        "/cohorts/" + encodeURIComponent(id) + "/select",
        { method: "POST" },
      );
      window.location.assign(result.onboardingCompleted ? "/home" : "/welcome");
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return (
    <ResourceBody resource={resource}>
      {(items) =>
        items.length > 1 ? (
          <div className="p-4">
            <label className="flex gap-3 items-center font-medium">
              {{ th: "รุ่นเรียน", en: "Cohort", zh: "班级" }[language]}
              <select
                disabled={busy}
                value={items.find((c) => c.current)?.id}
                className="min-h-11 flex-1 min-w-0 bg-slate-100 px-3 rounded-lg"
                onChange={(e) => void choose(e.target.value)}
              >
                {items.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            {error && <p role="alert">{t.common.requestError}</p>}
          </div>
        ) : (
          <></>
        )
      }
    </ResourceBody>
  );
}
export function AccountPage() {
  const { pathname, hash } = useLocation();
  const editing =
    pathname === "/account/edit" ||
    (!officeMode && hash.startsWith("#profile-"));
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
            <div className="member-profile pb-6 text-cuw-navy">
              {capabilities.cohortSwitch && <CohortPicker />}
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
    <div className="member-identity mx-auto w-full max-w-xl space-y-4 px-4 py-4">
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
                {!officeMode && (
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
                )}
              </div>
            </>
          )
        }
      </ResourceBody>
    </div>
  );
}
