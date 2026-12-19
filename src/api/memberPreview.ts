import type { MemberGroup } from "./community";
import type { ProgrammeSession } from "@/shared/models";

export const isMemberDemo =
  import.meta.env.DEV &&
  !import.meta.env.VITE_API_BASE_URL?.trim() &&
  import.meta.env.VITE_ENABLE_MOCK_API !== "false";

// The local demo normally assigns every sample member a team and a survey.
// Only subtract data for design review. Never grant membership or add tasks.
function readPreview() {
  if (!isMemberDemo) return;
  const key = "c2t.preview";
  const mode = new URLSearchParams(location.search).get("preview");
  try {
    if (mode === "active") sessionStorage.removeItem(key);
    if (
      mode === "before" ||
      mode === "first-week" ||
      mode === "team" ||
      mode === "survey"
    )
      sessionStorage.setItem(key, mode);
    return sessionStorage.getItem(key);
  } catch {
    return mode;
  }
}

const mode = readPreview();

// Only the local "before" preview withholds the programme. Real publication
// and authorisation are determined by the configured service.
export const programmePublished = mode !== "before";

export function previewSchedule<T>(rows: T[]): T[] {
  return programmePublished ? rows : [];
}

export function previewGroup(group: MemberGroup | null): MemberGroup | null {
  if (mode === "before" || mode === "first-week" || mode === "survey")
    return null;
  if (mode !== "team" || !group) return group;
  return { ...group, rankingStatus: "pending", leaderboard: [], history: [] };
}

export function previewSession(session: ProgrammeSession): ProgrammeSession {
  if (mode !== "first-week" && mode !== "team") return session;
  return {
    ...session,
    reflectionStatus: undefined,
    reflectionClosesAt: undefined,
  };
}
