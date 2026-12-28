import type {
  NetworkCentralInput,
  NetworkChange,
  NetworkLink,
} from "@c2t/types/office";
import { assert, type Ctx } from "./facts.js";
import { contactField, event, staffLabel } from "./network-directory.js";
import type { Input } from "./input.js";

// The command envelope identifies the signed-in staff member. Any provenance
// for an assistant draft must arrive separately from a verified server record.
export type Evidence = NetworkChange["ai"];
export function rejectAttribution(p: Input) {
  assert(
    ![
      "by",
      "at",
      "actor",
      "author",
      "audit",
      "events",
      "ai",
      "model",
      "editedBy",
    ].some((key) => p.has(key)),
    "ผู้แก้ไขและเวลาบันทึกต้องมาจากระบบ",
  );
}

const labels = {
  name: "ชื่อ",
  company: "องค์กร",
  position: "ตำแหน่ง",
  topic: "งานและความเชี่ยวชาญ",
  place: "พื้นที่",
  aliases: "ชื่ออื่น",
  need: "สิ่งที่กำลังมองหา",
  source: "ที่มา",
  note: "โน้ตหลัก",
  via: "รู้จักผ่าน",
  channel: contactField,
  lastContact: "วันที่ติดต่อล่าสุด",
  primary: "ผู้ดูแลหลัก",
  backup: "ผู้รับช่วงสำรอง",
  availability: "สถานะการแนะนำ",
} satisfies Partial<Record<keyof NetworkCentralInput, string>>;
const linkLabels = {
  target: "รายการที่เชื่อม",
  label: "ความสัมพันธ์",
  level: "ระดับความสัมพันธ์",
  source: "ที่มา",
  detail: "รายละเอียด",
  start: "วันเริ่ม",
  end: "วันสิ้นสุด",
} satisfies Partial<Record<keyof NetworkLink, string>>;

type Snapshot = Partial<NetworkCentralInput> & {
  links?: NetworkLink[];
  deals?: string[];
  listing?: string;
};
type Diff = Pick<NetworkChange, "fields" | "changes">;
const availability = {
  ready: "พร้อมแนะนำ",
  check: "รอตรวจสอบ",
  closed: "พักการแนะนำ",
};

// Never retain snapshots of either version. Only server-validated dates,
// enumerated states and known coordinator names may have before/after values.
export function difference(c: Ctx, before: Snapshot, after: Snapshot): Diff {
  const fields: string[] = [];
  const changes: NonNullable<NetworkChange["changes"]> = [];
  const coordinator = (key?: string) => {
    if (!key) return "ไม่ได้กำหนด";
    if (key === "root") return "Root Admin";
    const person = c.staff.find((s) => s.id === key);
    return person && staffLabel(person.name, "RM");
  };
  for (const key of Object.keys(labels) as (keyof typeof labels)[]) {
    if ((before[key] ?? "") === (after[key] ?? "")) continue;
    const field = labels[key];
    fields.push(field);
    if (key === "primary" || key === "backup") {
      const from = coordinator(before[key]),
        to = coordinator(after[key]);
      if (from && to && from !== to)
        changes.push({ field, before: from, after: to });
    } else if (
      key === "availability" &&
      before.availability &&
      after.availability
    ) {
      changes.push({
        field,
        before: availability[before.availability],
        after: availability[after.availability],
      });
    } else if (key === "lastContact") {
      const from = before.lastContact || "",
        to = after.lastContact || "";
      if ([from, to].every((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v)))
        changes.push({
          field,
          before: from || "ไม่ได้ระบุ",
          after: to || "ไม่ได้ระบุ",
        });
    }
  }
  if (!!before.listing !== !!after.listing) fields.push("การแชร์หัวข้อ");
  const edges = (row: Snapshot) =>
    JSON.stringify(row.links?.map((link) => [link.target, link.label]) ?? []);
  if (edges(before) !== edges(after)) fields.push("ความสัมพันธ์");
  if (JSON.stringify(before.deals ?? []) !== JSON.stringify(after.deals ?? []))
    fields.push("ดีลที่เชื่อม");
  return { fields, ...(changes.length ? { changes } : {}) };
}

export function linkDifference(
  before: NetworkLink | undefined,
  after: NetworkLink,
): Diff {
  const fields = (Object.keys(linkLabels) as (keyof typeof linkLabels)[])
    .filter((key) => (before?.[key] ?? "") !== (after[key] ?? ""))
    .map((key) => linkLabels[key]);
  return { fields };
}

export function change(
  c: Ctx,
  text: string,
  diff: Diff,
  ai?: Evidence,
): NetworkChange {
  return {
    ...event(c, text),
    ...diff,
    ...(ai?.source === "assistant"
      ? { ai: { source: "assistant" as const, model: ai.model } }
      : {}),
  };
}
