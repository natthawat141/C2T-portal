import type { Need } from "@c2t/types/office";

// Private staff views only. Older submissions have no saved heading.
export function teamHeading(need: Need) {
  const { review } = need;
  if (review?.internalTitle) return review.internalTitle;
  const text = need.followUp
    ? need.description
    : review?.messages.find((message) => message.action === "submit")?.text;
  const title = text?.split(/\r?\n/, 1)[0]?.trim();
  return title ? Array.from(title).slice(0, 120).join("") : need.subject;
}
