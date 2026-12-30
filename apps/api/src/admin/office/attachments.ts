import { getObject, objectKey, putObject } from "../../storage/objects.js";
import { portalDb } from "../../database/postgres.js";
import { type OfficeAttachment, type Need } from "@c2t/types/office";
import { type Ctx, assert, check, found, uid, getPerson } from "./facts.js";
import { type CaseMeta, caseAccess } from "./case-access.js";
import { chatStickerIds } from "@c2t/types/office-chat";
import { Input } from "./input.js";
import { readReview } from "./deal-review.js";
import { takeMedia, type StoredMedia } from "./media.js";

// Signal at the existing permission and validation boundary. The first pass
// rolls back before any network I/O, the second rechecks the session, record,
// version and receipt before attaching the verified reference.
class PendingFile extends Error {
  constructor(
    readonly bytes: Buffer,
    readonly mime: string,
  ) {
    super("Pending attachment");
  }
}

export async function withFileUpload<T>(
  command: (key?: string) => Promise<T>,
): Promise<T> {
  try {
    return await command();
  } catch (error) {
    if (!(error instanceof PendingFile)) throw error;
    return command(await putObject(error.bytes, error.mime));
  }
}

// Documents are served through the protected case endpoint. No public share links.
export async function storeCaseFile(
  c: Ctx,
  caseId: string,
  p: Input,
  visible: boolean,
) {
  if (!p.raw.file) return;
  const file = new Input(p.raw.file);
  const id = uid();
  const mime = file.one("mime", ["application/pdf", "image/png", "image/jpeg"]);
  const bytes = Buffer.from(file.text("data", 2100000), "base64");
  const ext =
    mime === "application/pdf" ? "pdf" : mime === "image/png" ? "png" : "jpg";
  const signature =
    ext === "pdf"
      ? "255044462d"
      : ext === "png"
        ? "89504e470d0a1a0a"
        : "ffd8ff";
  assert(
    bytes.length > 0 &&
      bytes.length <= 1572864 &&
      bytes.subarray(0, signature.length / 2).toString("hex") === signature,
    "แนบ PDF, PNG หรือ JPG ไม่เกิน 1.5 MB",
  );
  const name =
    file
      .text("name", 150)
      .replace(/\.[^.]*$/, "")
      .replace(/[^\p{L}\p{M}\p{N} _-]/gu, "_") +
    "." +
    ext;
  if (!c.attachmentKey) throw new PendingFile(bytes, mime);
  assert(c.attachmentKey === objectKey(bytes), "กรุณาแนบไฟล์อีกครั้ง");
  return linkFile(c, caseId, visible, {
    file: { id, name, size: bytes.length, mime },
    key: c.attachmentKey,
  });
}

async function linkFile(
  c: Ctx,
  resource: string,
  visible: boolean,
  { file, key }: StoredMedia,
) {
  const { id, name, mime, size } = file;
  const empty = portalDb() ? null : Buffer.alloc(0);
  await c.tx
    .$executeRaw`INSERT INTO "OfficeFile"(id,scope,"caseId","public","fileName",mime,body,"objectKey","byteSize")
    VALUES (${id},${c.cohort},${resource},${visible},${name},${mime},${empty},${key},${size})`;
  return file;
}

export async function storeReviewImage(
  c: Ctx,
  needId: string,
  uploadId: string,
) {
  const stored = takeMedia(c.f, c.a, "review", uploadId);
  assert(stored.file.mime.startsWith("image/"), "แนบรูป JPG, PNG หรือ WebP");
  return linkFile(c, "review." + needId, false, stored);
}

export async function storeChatMedia(
  c: Ctx,
  resource: string,
  p: Input,
): Promise<{ file?: OfficeAttachment; stickerId?: string }> {
  const stickerId = p.has("stickerId")
    ? p.one("stickerId", chatStickerIds)
    : undefined;
  if (!p.raw.file) return { stickerId };
  assert(!stickerId, "เลือกสติกเกอร์หรือไฟล์อย่างใดอย่างหนึ่ง");
  const attachment = new Input(p.raw.file);
  const visible = !resource.startsWith("team.");
  // Still accept older clients that send a small attachment inside the command.
  const file = attachment.has("uploadId")
    ? await linkFile(
        c,
        resource,
        visible,
        takeMedia(c.f, c.a, "chat", attachment.id("uploadId")),
      )
    : await storeCaseFile(c, resource, p, visible);
  return { file };
}
export async function readCaseFile(c: Ctx, id: string) {
  const row = found(
    (
      await c.tx.$queryRaw<
        {
          caseId: string;
          public: number | boolean;
          fileName: string;
          mime: string;
          objectKey: string | null;
        }[]
      >`SELECT "caseId","public","fileName",mime,"objectKey" FROM "OfficeFile" WHERE id=${id} AND scope=${c.cohort}`
    )[0],
  );
  if (row.caseId.startsWith("review.")) {
    const needId = row.caseId.slice("review.".length);
    const need = found(c.f.get<Need>("need", needId));
    const person = await getPerson(c, need.person);
    check(
      !!readReview(c.f, needId)?.messages.some((m) => m.file?.id === id) &&
        (["X", "L", "H"].includes(c.a.role) ||
          (c.a.role === "R" && c.a.grant === person.rmGrantId)),
    );
  } else if (row.caseId.startsWith("conversation.")) {
    const { checkConversationFile } = await import("./deal-conversation.js");
    await checkConversationFile(
      c,
      row.caseId.slice("conversation.".length),
      id,
    );
  } else if (row.caseId.startsWith("team.")) {
    const { checkTeamFile } = await import("./team-access.js");
    await checkTeamFile(c, row.caseId.slice(5), id);
  } else if (row.caseId.startsWith("post.")) {
    const { checkRoomFile } = await import("./rooms.js");
    await checkRoomFile(c, row.caseId.slice(5));
  } else if (row.caseId.startsWith("direct.")) {
    const { checkDirectFile } = await import("./direct.js");
    await checkDirectFile(c, row.caseId.slice(7));
  } else {
    const t = found(
      await c.tx.supportRequest.findFirst({
        where: { id: row.caseId, enrollment: { cohortId: c.cohort } },
        include: { enrollment: true },
      }),
    );
    const meta = found(c.f.get<CaseMeta>("case", row.caseId));
    check(
      caseAccess(c.a, meta, t, t.enrollment, c.f).canOpen &&
        (c.a.role !== "M" || !!row.public),
    );
  }
  if (row.objectKey !== null) {
    const key = row.objectKey;
    return {
      fileName: row.fileName,
      mime: row.mime,
      download: () => getObject(key),
    };
  }
  const body = found(
    (
      await c.tx.$queryRaw<
        { body: Uint8Array }[]
      >`SELECT body FROM "OfficeFile" WHERE id=${id} AND scope=${c.cohort}`
    )[0],
  );
  return {
    fileName: row.fileName,
    mime: row.mime,
    download: async () => Buffer.from(body.body),
  };
}
