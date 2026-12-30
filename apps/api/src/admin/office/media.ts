import type { OfficeAttachment, OfficeContext } from "@c2t/types/office";
import { type Facts, assert, check, found } from "./facts.js";

export type StoredMedia = { file: OfficeAttachment; key: string };
type PendingMedia = StoredMedia & {
  grant: string;
  owner: string;
  purpose: "chat" | "avatar" | "review";
  until: number;
};
const bucket = "pendingMedia";

export function canUpload(
  actor: OfficeContext,
  purpose: string,
): asserts purpose is PendingMedia["purpose"] {
  if (purpose === "avatar") check(actor.role !== "M" && actor.role !== "Y");
  else if (purpose === "review")
    check(actor.role === "R" && actor.actions.includes("need.review"));
  else
    check(
      purpose === "chat" &&
        actor.actions.some((action) =>
          [
            "internal.send",
            "chat.send",
            "room.send",
            "conversation.send",
          ].includes(action),
        ),
    );
}

// A draft attachment has no download route. The final chat or profile command
// consumes it in the transaction that checks the actual destination.
export function stageMedia(
  f: Facts,
  actor: OfficeContext,
  purpose: PendingMedia["purpose"],
  stored: StoredMedia,
) {
  const now = Date.now();
  for (const row of f.list<PendingMedia>(bucket))
    if (row.until <= now) f.remove(bucket, row.file.id);
  f.set<PendingMedia>(bucket, stored.file.id, {
    ...stored,
    owner: actor.id,
    grant: actor.grant,
    purpose,
    until: now + 3600000,
  });
}

export function takeMedia(
  f: Facts,
  actor: OfficeContext,
  purpose: PendingMedia["purpose"],
  id: string,
): StoredMedia {
  const row = found(f.get<PendingMedia>(bucket, id), "กรุณาเลือกไฟล์อีกครั้ง");
  check(
    row.owner === actor.id &&
      row.grant === actor.grant &&
      row.purpose === purpose,
  );
  assert(row.until > Date.now(), "ไฟล์ร่างหมดอายุ กรุณาแนบใหม่");
  f.remove(bucket, id);
  return { key: row.key, file: row.file };
}
