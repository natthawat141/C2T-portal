import type { ChatThread as OfficeThread } from "@c2t/types/office";
import type { ChatThread } from "@/shared/models";

// Project only the conversations returned for this signed-in enrolment.
// In particular, a member-created circle is independent of the course group.
export function asMemberThread(t: OfficeThread): ChatThread {
  const recent = t.posts.at(-1);
  return {
    id: t.id,
    title: t.name,
    description: t.subtitle,
    kind:
      t.kind === "direct"
        ? "concierge"
        : t.kind === "main"
          ? "cohort"
          : "subgroup",
    // A pinned post in a room is not a personal pin in the inbox.
    pinned: false,
    readOnly: !!t.readOnly || !!t.invited,
    unread: t.unread,
    muted: !!t.muted,
    canMute: t.kind !== "direct" && t.kind !== "deal" && !t.invited,
    participants:
      t.kind === "circle"
        ? (t.members ?? []).map(({ id, name }) => ({ id, displayName: name }))
        : undefined,
    lastMessage:
      recent && !recent.hidden && !t.invited
        ? {
            id: recent.id,
            text: recent.text,
            createdAt: recent.at,
          }
        : undefined,
  };
}
