import type { LessonResult } from "@c2t/types/office";
import { label } from "./context";

export const workName = (v: string) =>
  ({ closed: "ตรวจครบ", review: "รอตรวจ", open: "เช็กชื่ออยู่", waiting: "รอเปิด" })[
    v
  ] || label(v);

export function confirmedLeave(r: LessonResult) {
  return r.state === "closed"
    ? Math.max(0, r.confirmed - r.kept - r.missed)
    : 0;
}
