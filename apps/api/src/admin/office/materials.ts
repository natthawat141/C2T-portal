import type { Meeting, OfficeAttachment } from "@c2t/types/office";
import { materialLimit } from "@c2t/types/office";
import {
  type Ctx,
  type Facts,
  assert,
  check,
  eventMeta,
  found,
  keyFor,
} from "./facts.js";
import type { Input } from "./input.js";

// Never spread this row into a meeting. Only the public attachment metadata
// travels to the browser. The private object key stays in the cohort store.
type StoredMaterial = {
  file: OfficeAttachment;
  key: string;
  pending?: { owner: string; grant: string; until: number };
};

const bucket = "eventMaterial";
export function stageMaterial(c: Ctx, file: OfficeAttachment, key: string) {
  const now = Date.now();
  for (const row of c.f.list<StoredMaterial>(bucket))
    if (row.pending && row.pending.until <= now)
      c.f.remove(bucket, row.file.id);
  c.f.set<StoredMaterial>(bucket, file.id, {
    key,
    file,
    pending: { owner: c.a.id, grant: c.a.grant, until: now + 86400000 },
  });
}

export function resolveMaterials(c: Ctx, p: Input, event: string) {
  const previous = event ? eventMeta(c.f, event).materialFiles : undefined;
  if (!p.has("materialIds")) return previous;
  return p.ids("materialIds", true, materialLimit).map((id) => {
    const row = found(c.f.get<StoredMaterial>(bucket, id));
    if (!previous?.some((file) => file.id === id)) {
      check(row.pending?.owner === c.a.id && row.pending.grant === c.a.grant);
      assert(row.pending.until > Date.now(), "ไฟล์ร่างหมดอายุ กรุณาแนบใหม่");
      c.f.set<StoredMaterial>(bucket, id, { file: row.file, key: row.key });
    }
    return row.file;
  });
}

// An invitation published across cohorts has a separate event ID and roster
// per cohort. Reuse immutable bytes, while authorizing each replica separately.
export function mirrorMaterials(
  source: Facts,
  target: Facts,
  files?: OfficeAttachment[],
) {
  if (source === target) return;
  for (const file of files ?? []) {
    const row = found(source.get<StoredMaterial>(bucket, file.id));
    target.set<StoredMaterial>(bucket, file.id, {
      file: row.file,
      key: row.key,
    });
  }
}

export function canReadMeeting(c: Ctx, event: string, state: Meeting["state"]) {
  const { a, f } = c;
  return (
    ["X", "P", "L", "D"].includes(a.role) ||
    (a.role === "E" && a.task === event) ||
    (["H", "C", "R"].includes(a.role) && state !== "draft") ||
    (a.role === "M" &&
      (state === "published" || state === "done") &&
      !!f.get("invite", keyFor(event, a.id)))
  );
}

export function materialForDownload(c: Ctx, event: string, id: string) {
  const meeting = eventMeta(c.f, event);
  check(canReadMeeting(c, event, meeting.state));
  found(meeting.materialFiles?.find((file) => file.id === id));
  return found(c.f.get<StoredMaterial>(bucket, id));
}
