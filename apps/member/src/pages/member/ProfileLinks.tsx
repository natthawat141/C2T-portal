import { useState } from "react";
import { Link } from "react-router";
import { ArrowUpRight, Globe, Link2, Plus, X } from "lucide-react";
import {
  maxOtherLinks,
  maxSocialUrl,
  socialUrl,
  type SocialLink,
  type SocialPlatform,
} from "@c2t/types/social-links";
import type { EditableProfile, ProfileAudience } from "@/api/community";
import { Input } from "@/components/ui/input";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { profileLabels } from "@/i18n/account";
import { socialCopy } from "@/i18n/social";

const networks = ["linkedin", "instagram", "facebook"] as const;
const names = {
  linkedin: "LinkedIn",
  instagram: "Instagram",
  facebook: "Facebook",
};
const examples = {
  linkedin: "linkedin.com/in/…",
  instagram: "@username",
  facebook: "facebook.com/…",
  other: "https://example.com",
};

function NetworkIcon({ platform }: { platform: SocialPlatform }) {
  if (platform === "other")
    return <Globe size={22} aria-hidden className="shrink-0 text-cuw-blue" />;
  if (platform === "instagram")
    return (
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        aria-hidden
        className="shrink-0 text-[#bf286d]"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
      >
        <rect x="2" y="2" width="20" height="20" rx="6" />
        <circle cx="12" cy="12" r="4.6" />
        <circle cx="18" cy="6.3" r="1.25" fill="currentColor" stroke="none" />
      </svg>
    );
  return (
    <span
      aria-hidden
      className={
        platform === "facebook"
          ? "grid size-[22px] shrink-0 place-items-center overflow-hidden rounded-full bg-[#1864dc] pt-[3px] font-[Arial] text-[23px] leading-none font-bold text-white"
          : "grid size-[22px] shrink-0 place-items-center rounded-[4px] bg-[#0a66c2] font-[Arial] text-[18px] leading-none font-bold tracking-tight text-white"
      }
    >
      {platform === "facebook" ? "f" : "in"}
    </span>
  );
}

export function ProfileLinks({
  links,
  owner = false,
}: {
  links?: SocialLink[];
  owner?: boolean;
}) {
  const { language } = useI18n();
  const copy = socialCopy[language];
  const edit = "/account/edit#profile-social";
  if (!links?.length)
    return owner ? (
      <Link
        to={edit}
        className="inline-flex min-h-11 items-center gap-2 text-[15px] font-medium text-cuw-blue"
      >
        <Link2 size={18} aria-hidden />
        {copy.addSocial}
      </Link>
    ) : null;
  return (
    <section aria-label={copy.socialTitle} className="mt-3">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 className="font-semibold">{copy.socialTitle}</h2>
        {owner && (
          <Link
            to={edit}
            className="inline-flex min-h-11 items-center text-sm font-medium text-cuw-blue"
          >
            {copy.editSocial}
          </Link>
        )}
      </div>
      <ul className="grid grid-cols-1 gap-x-6 min-[380px]:grid-cols-2">
        {links.map(({ platform, url }) => {
          const href = socialUrl(platform, url);
          if (!href) return null;
          const target = new URL(href);
          const host = target.hostname.replace(/^www\./, "");
          const handle =
            target.searchParams.get("id") ??
            target.pathname.split("/").filter(Boolean).at(-1);
          return (
            <li key={url} className="min-w-0">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer ugc"
                title={href}
                className="flex min-h-14 items-center gap-2.5 rounded-lg py-1.5 hover:bg-cuw-surface active:bg-cuw-blue-soft"
              >
                <NetworkIcon platform={platform} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold [overflow-wrap:anywhere]">
                    {platform === "other" ? host : names[platform]}
                  </span>
                  {handle && (
                    <span
                      dir="ltr"
                      className="truncate text-sm text-cuw-secondary"
                    >
                      {platform === "other"
                        ? target.pathname
                        : (platform === "instagram" ? "@" : "") + handle}
                    </span>
                  )}
                </span>
                <ArrowUpRight
                  aria-hidden
                  size={17}
                  className="shrink-0 text-cuw-secondary"
                />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

type EditorProps = {
  form: EditableProfile;
  patch: (delta: Partial<EditableProfile>) => void;
};

export function SocialAudience({ form, patch }: EditorProps) {
  const { language } = useI18n();
  const copy = socialCopy[language];
  const audiences = profileLabels[language].audiences;
  return (
    <div>
      <label htmlFor="profile-social-audience" className="font-medium">
        {copy.socialAudience}
      </label>
      <ChoiceSelect<ProfileAudience>
        id="profile-social-audience"
        className="mt-2"
        value={form.socialAudience ?? "friends"}
        options={[
          { value: "hidden", label: audiences[0] },
          { value: "friends", label: audiences[1] },
          { value: "members_only", label: audiences[2] },
        ]}
        onValueChange={(socialAudience) => patch({ socialAudience })}
      />
      {form.visibility === "hidden" && (
        <p className="mt-2 text-sm text-cuw-secondary">{copy.socialHidden}</p>
      )}
    </div>
  );
}

export function SocialLinkEditor({ form, patch }: EditorProps) {
  const { language } = useI18n();
  const copy = socialCopy[language];
  const [visited, setVisited] = useState<number[]>([]);
  const links = form.socialLinks ?? [];
  const other = links.filter((link) => link.platform === "other");
  const rows: SocialLink[] = [
    ...networks.map((platform) => ({
      platform,
      url: links.find((link) => link.platform === platform)?.url ?? "",
    })),
    ...other,
  ];
  if (!other.length) rows.push({ platform: "other", url: "" });
  const seen = new Set<string>();
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-cuw-secondary">{copy.socialIntro}</p>
      {rows.map(({ platform, url }, index) => {
        const id = "social-link-" + index;
        const label =
          platform === "other"
            ? copy.website + (index > 3 ? " " + (index - 2) : "")
            : names[platform];
        const href = socialUrl(platform, url);
        const error = !url.trim()
          ? ""
          : !href
            ? platform === "other"
              ? copy.invalidWebsite
              : copy.invalidLink
            : seen.has(href)
              ? copy.duplicateLink
              : "";
        if (href) seen.add(href);
        const show = !!error && visited.includes(index);
        const change = (value: string) =>
          patch({
            socialLinks: rows.map((row, i) =>
              i === index ? { platform, url: value } : row,
            ),
          });
        return (
          <div key={id} className="min-w-0">
            <label
              htmlFor={id}
              className="mb-2 flex items-center gap-2 font-medium"
            >
              <NetworkIcon platform={platform} />
              {label}
            </label>
            <div className="relative">
              <Input
                id={id}
                value={url}
                dir="ltr"
                maxLength={maxSocialUrl}
                inputMode={platform === "other" ? "url" : "text"}
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                placeholder={examples[platform]}
                className="pr-12"
                aria-invalid={show || undefined}
                aria-describedby={show ? id + "-error" : undefined}
                ref={(node) => {
                  node?.setCustomValidity(error);
                }}
                onInvalid={(event) => {
                  event.preventDefault();
                  const input = event.currentTarget;
                  if (input !== input.form?.querySelector("input:invalid"))
                    return;
                  const disclosure = input.closest("details");
                  if (disclosure) disclosure.open = true;
                  setVisited(rows.map((_, i) => i));
                  input.focus();
                  input.scrollIntoView({ block: "center" });
                }}
                onBlur={() =>
                  setVisited((prev) =>
                    prev.includes(index) ? prev : [...prev, index],
                  )
                }
                onChange={(event) => change(event.target.value)}
              />
              {url && (
                <button
                  type="button"
                  aria-label={copy.removeLink + " " + label}
                  onClick={() => {
                    change("");
                    document.getElementById(id)?.focus();
                  }}
                  className="absolute inset-y-0 right-0 grid w-12 place-items-center text-cuw-secondary"
                >
                  <X size={18} aria-hidden />
                </button>
              )}
            </div>
            {show && (
              <p
                role="alert"
                id={id + "-error"}
                className="mt-1 text-sm text-cuw-red-text"
              >
                {error}
              </p>
            )}
          </div>
        );
      })}
      {other.length > 0 &&
        other.length < maxOtherLinks &&
        other.every((link) => link.url.trim()) && (
          <button
            type="button"
            className="flex min-h-11 items-center gap-2 font-medium text-cuw-blue"
            onClick={() => {
              patch({ socialLinks: [...rows, { platform: "other", url: "" }] });
              requestAnimationFrame(() =>
                document.getElementById("social-link-" + rows.length)?.focus(),
              );
            }}
          >
            <Plus size={18} aria-hidden />
            {copy.moreLink}
          </button>
        )}
      <SocialAudience form={form} patch={patch} />
    </div>
  );
}
