import type { ChatThread } from "./models";

export const filters = [
  "all",
  "unread",
  "groups",
  "direct",
  "announcements",
] as const;
export type InboxFilter = (typeof filters)[number];

function matchFilter(thread: ChatThread, filter: InboxFilter) {
  switch (filter) {
    case "all":
      return true;
    case "unread":
      return thread.unread > 0;
    case "groups":
      return thread.kind === "cohort" || thread.kind === "subgroup";
    case "direct":
      return thread.kind === "direct" || thread.kind === "concierge";
    case "announcements":
      return thread.kind === "announcement";
  }
}

export function listConversations(
  threads: readonly ChatThread[],
  displayTitle: (thread: ChatThread) => string,
  filter: InboxFilter,
  term: string,
  drafts: Record<
    string,
    { text: string; attachment?: { file: { name: string } } }
  >,
) {
  const query = term.toLowerCase().trim();
  return threads
    .filter((thread) => matchFilter(thread, filter))
    .filter(
      (thread) =>
        !query ||
        [
          thread.title,
          ...(thread.participants?.map((member) => member.displayName) ?? []),
          displayTitle(thread),
          thread.description,
          thread.lastMessage?.text,
          drafts[thread.id]?.text,
          drafts[thread.id]?.attachment?.file.name,
        ].some((value) => value?.toLowerCase().includes(query)),
    )
    .sort(
      (left, right) =>
        Number(right.pinned) - Number(left.pinned) ||
        Number(
          right.pinned && right.kind === "concierge" && !right.participant,
        ) -
          Number(
            left.pinned && left.kind === "concierge" && !left.participant,
          ) ||
        (right.lastMessage ? Date.parse(right.lastMessage.createdAt) : 0) -
          (left.lastMessage ? Date.parse(left.lastMessage.createdAt) : 0),
    );
}

export function inboxTime(
  iso: string,
  language: string,
  yesterdayLabel: string,
  now = new Date(),
) {
  const timestamp = new Date(iso);
  if (timestamp.toDateString() === now.toDateString()) {
    return timestamp.toLocaleTimeString(language, {
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
  }
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  return timestamp.toDateString() === yesterday.toDateString()
    ? yesterdayLabel
    : timestamp.toLocaleDateString(language, {
        day: "numeric",
        month: "short",
      });
}
