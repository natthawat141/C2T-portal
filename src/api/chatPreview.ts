import { programmePublished } from "./memberPreview";
import type { ChatMessagePage, ChatThread } from "./portal";

// These three seeded notices announce the sample roundtable. In the local
// before-publication preview omit only the examples, not member conversations.
const fixtureNotices = new Map([
  [
    "rm-concierge",
    "The roundtable agenda is now in My Programme. Let us know if you need any help.",
  ],
  ["cohort-01", "We look forward to meeting everyone at the roundtable."],
  [
    "programme-announcements",
    "The roundtable schedule and agenda are available in My Programme.",
  ],
]);
const unpublished = new Set([
  "concierge-reply",
  "cohort-welcome",
  "announcement-agenda",
]);

export function previewThreads(threads: ChatThread[]) {
  if (programmePublished) return threads;
  return threads.map((thread) => {
    const key = thread.id.startsWith("care-") ? "rm-concierge" : thread.id;
    if (
      !thread.lastMessage ||
      thread.lastMessage.text !== fixtureNotices.get(key)
    )
      return thread;
    return {
      ...thread,
      lastMessage: undefined,
      unread: Math.max(0, thread.unread - 1),
    };
  });
}

export function previewMessages(page: ChatMessagePage) {
  if (programmePublished) return page;
  return {
    ...page,
    items: page.items
      .filter((item) => !unpublished.has(item.id))
      .map((item) =>
        item.replyTo && unpublished.has(item.replyTo.id)
          ? { ...item, replyTo: undefined }
          : item,
      ),
  };
}
