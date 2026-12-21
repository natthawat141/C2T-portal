export const socialPlatforms = [
  "linkedin",
  "instagram",
  "facebook",
  "other",
] as const;
export type SocialPlatform = (typeof socialPlatforms)[number];
export type SocialLink = { platform: SocialPlatform; url: string };
export const maxOtherLinks = 3;
export const maxSocialUrl = 512;

const networks = {
  linkedin: { domain: "linkedin.com", prefix: "in/" },
  instagram: { domain: "instagram.com", prefix: "" },
  facebook: { domain: "facebook.com", prefix: "" },
};

// Shared by the editor and both API implementations. Never fetch the target.
export function socialUrl(
  platform: SocialPlatform,
  input: string,
): string | null {
  let value = input.trim();
  if (!value || value.length > maxSocialUrl || /[\s\\\p{Cc}]/u.test(value))
    return null;
  const site = platform === "other" ? null : networks[platform];
  const handle = /^@?[\p{L}\p{N}_-][\p{L}\p{N}_.-]*$/u;
  if (site && handle.test(value)) {
    if (!value.startsWith("@") && /\.(com|net|org|me|co|io|app)$/i.test(value))
      return null;
    value = site.domain + "/" + site.prefix + value.replace(/^@/, "");
  }
  if (!/^https?:\/\//i.test(value)) {
    if (/^[^/]*:|^\//.test(value)) return null;
    value = "https://" + value;
  }
  let target: URL;
  try {
    target = new URL(value);
  } catch {
    return null;
  }
  if (
    target.username ||
    target.password ||
    target.port ||
    !/^[a-z\d-]+(?:\.[a-z\d-]+)*\.[a-z][a-z\d-]+$/i.test(target.hostname)
  )
    return null;
  target.protocol = "https:";
  if (site) {
    const { hostname, pathname, searchParams } = target;
    if (
      ![site.domain, "www." + site.domain, "m." + site.domain].includes(
        hostname,
      )
    )
      return null;
    target.hostname = "www." + site.domain;
    target.hash = "";
    if (
      platform === "facebook" &&
      pathname === "/profile.php" &&
      /^\d+$/.test(searchParams.get("id") ?? "")
    ) {
      target.search = "?id=" + searchParams.get("id");
    } else {
      const profilePath =
        platform === "linkedin"
          ? /^\/(?:in|company|school)\/[\w.%-]+\/?$/i
          : platform === "facebook"
            ? /^\/(?:share\/)?[\w.%-]+\/?$/i
            : /^\/[\w.]+\/?$/;
      if (!profilePath.test(pathname) || /\.php\/?$/i.test(pathname))
        return null;
      target.search = "";
    }
  }
  return target.href.length <= maxSocialUrl ? target.href : null;
}

export function parseSocialLinks(input: unknown): SocialLink[] | null {
  if (!Array.isArray(input) || input.length > 3 + maxOtherLinks) return null;
  const result: SocialLink[] = [];
  for (const item of input) {
    if (
      !item ||
      !socialPlatforms.includes(item.platform) ||
      typeof item.url !== "string"
    )
      return null;
    const url = socialUrl(item.platform, item.url);
    const count = result.filter(
      (link) => link.platform === item.platform,
    ).length;
    if (
      !url ||
      result.some((link) => link.url === url) ||
      count >= (item.platform === "other" ? maxOtherLinks : 1)
    )
      return null;
    result.push({ platform: item.platform, url });
  }
  return result;
}
