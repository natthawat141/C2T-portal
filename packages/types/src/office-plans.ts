import type { Deal, OfficeContext, PageKey } from "./office.js";

// This is an allow-list of editable proposals, never an API supplied by a model.
// Adding a command also requires an explicit payload builder in Workspace.
const form = (title: string, view: PageKey, verb: string, keys: string) => ({
  title,
  view,
  verb,
  keys: keys.split(" ").filter(Boolean),
});
export const workForms = {
  "course.update": form(
    "ตั้งค่าหลักสูตรและรุ่น",
    "cohorts",
    "เผยแพร่และเปิดรุ่น",
    "course label starts ends capacity",
  ),
  "course.create": form(
    "สร้างหลักสูตรรุ่นใหม่",
    "cohorts",
    "เผยแพร่และเปิดรุ่น",
    "course number label starts ends capacity",
  ),
  "course.features": form(
    "การแสดงคะแนน",
    "cohorts",
    "ยืนยันการแสดงคะแนน",
    "scoreMode",
  ),
  "member.add": form(
    "เพิ่มสมาชิก",
    "members",
    "เพิ่มเข้าคิวตรวจ",
    "name contact company language",
  ),
  "member.edit": form(
    "แก้ข้อมูลสมาชิก",
    "members",
    "ยืนยันแก้ข้อมูลสมาชิก",
    "person name contact language company hours reason",
  ),
  "member.review": form("อนุมัติทะเบียน", "members", "ยืนยันอนุมัติทะเบียน", "ids"),
  "member.access": form(
    "บันทึกช่องทางที่แจ้งแล้ว",
    "members",
    "ยืนยันว่าแจ้งแล้ว",
    "ids via",
  ),
  "member.assign": form(
    "มอบหมาย RM",
    "members",
    "ยืนยันและแจ้งสมาชิก",
    "ids owner reason",
  ),
  "member.note": form(
    "บันทึก CRM",
    "members",
    "ยืนยันบันทึกภายใน",
    "person text next",
  ),
  "task.assign": form(
    "มอบหมายงานติดตาม",
    "tasks",
    "ยืนยันมอบหมายงาน",
    "ids owners subject reason due",
  ),
  "task.remind": form(
    "ขอความคืบหน้างาน",
    "tasks",
    "ยืนยันขอความคืบหน้า",
    "task reason",
  ),
  "task.move": form(
    "โอนงานติดตาม",
    "tasks",
    "ยืนยันโอนงาน",
    "task owner reason due",
  ),
  "task.reopen": form(
    "เปิดงานอีกครั้ง",
    "tasks",
    "ยืนยันเปิดงานอีกครั้ง",
    "task reason due",
  ),
  "task.return": form("คืนงานให้หัวหน้า", "tasks", "ยืนยันคืนงาน", "task reason"),
  "task.accept": form("รับงานติดตาม", "tasks", "ยืนยันรับงาน", "task"),
  "task.defer": form(
    "เลื่อนนัดติดตาม",
    "tasks",
    "ยืนยันนัดครั้งถัดไป",
    "task reason due waitingFor",
  ),
  "task.close": form("บันทึกผลติดตาม", "tasks", "ยืนยันปิดงาน", "task reason"),
  "task.progress": form("บันทึกความคืบหน้า", "tasks", "ยืนยันบันทึกงาน", "task reason"),
  "need.create": form(
    "เรื่องขอให้ติดต่อ",
    "needs",
    "ยืนยันบันทึกเรื่อง",
    "person subject description due",
  ),
  "need.update": form(
    "ขออนุญาตส่งต่อใน Portal",
    "needs",
    "ส่งคำขออนุญาตให้สมาชิก",
    "need bd text",
  ),
  "need.refer": form(
    "ส่งต่อให้ BD",
    "needs",
    "ยืนยันส่งต่อให้ BD",
    "via need bd text due",
  ),
  "deal.work": form(
    "อัปเดตดีลธุรกิจ",
    "deals",
    "ยืนยันผลดีล",
    "deal stage text due value loss",
  ),
  "deal.more": form("ให้ข้อมูลเพิ่มในดีล", "deals", "ยืนยันข้อมูลให้ BD", "deal text due"),
  "deal.income": form(
    "ยืนยันรายรับจริง",
    "deals",
    "ยืนยันรายรับจริง",
    "deal income evidence",
  ),
  "case.create": form(
    "สร้างเรื่องบริการ",
    "cases",
    "ยืนยันสร้างเรื่อง",
    "person subject text",
  ),
  "event.roster": form(
    "เชิญเพิ่มเข้ากิจกรรม",
    "schedule",
    "ส่งคำเชิญใน Portal",
    "event ids",
  ),
  "event.change": form(
    "เปลี่ยนเวลาและสถานที่กิจกรรม",
    "schedule",
    "ยืนยันเปลี่ยนกำหนดการ",
    "event starts ends venue capacity reason",
  ),
  "event.finish": form("ปิดกิจกรรม", "schedule", "ยืนยันปิดกิจกรรม", "event"),
  "poll.remind": form(
    "เตือนคนที่ยังไม่ตอบแบบสำรวจ",
    "surveys",
    "ส่งเตือนใน Portal",
    "poll",
  ),
  "poll.state": form(
    "เปลี่ยนสถานะแบบสำรวจ",
    "surveys",
    "ยืนยันเปลี่ยนสถานะ",
    "poll state",
  ),
  "poll.save": form(
    "แบบสำรวจ",
    "surveys",
    "เผยแพร่แบบสำรวจ",
    "title event purpose questions deadline audience credit",
  ),
  "notice.send": form(
    "ประกาศใน Portal",
    "notices",
    "เผยแพร่ประกาศ",
    "title body ids scheduled",
  ),
  "group.save": form(
    "สร้างกลุ่มผู้เรียน",
    "groups",
    "บันทึกกลุ่มฉบับร่าง",
    "name count limit",
  ),
  "group.place": form(
    "จัดสมาชิกเข้ากลุ่ม",
    "groups",
    "ยืนยันจัดกลุ่มฉบับร่าง",
    "ids group",
  ),
  "group.publish": form("ประกาศกลุ่มผู้เรียน", "groups", "เผยแพร่กลุ่มผู้เรียน", ""),
  "attendance.mark": form(
    "บันทึกการเข้าเรียน",
    "attendance",
    "ยืนยันบันทึกการเข้าเรียน",
    "event ids status reason",
  ),
  "attendance.end": form("ปิดรอบเช็กชื่อ", "attendance", "ยืนยันปิดรอบ", "event"),
  "grade.certify": form("รับรองผลการเรียน", "scores", "ยืนยันรับรองผลเรียน", "ids"),
  "score.save": form(
    "กรอกคะแนนรายคน",
    "scores",
    "บันทึกร่างคะแนน",
    "event person points bonus assessor reason",
  ),
  "score.prepare": form(
    "เตรียมคะแนนจากหลักฐาน",
    "scores",
    "สร้างร่างคะแนน",
    "event ids",
  ),
  "score.release": form(
    "เปิดคะแนนปลายหลักสูตร",
    "scores",
    "เปิดคะแนนของแต่ละคน",
    "",
  ),
  "score.publish": form("ประกาศคะแนน", "scores", "เผยแพร่คะแนน", "event ids"),
  "card.revoke": form("ระงับบัตรผู้เรียน", "cards", "ยืนยันระงับบัตร", "ids reason"),
  "card.issue": form("ออกบัตรผู้เรียน", "cards", "ยืนยันออกบัตร", "ids"),
  "certificate.issue": form("ออกใบรับรอง", "cards", "ยืนยันออกใบรับรอง", "ids"),
  "staff.create": form(
    "เพิ่มเจ้าหน้าที่",
    "staff",
    "ยืนยันสร้างบัญชี",
    "name contact role",
  ),
};
export type WorkKind = keyof typeof workForms;
export type WorkValues = Record<string, string | string[]>;
export type WorkPlan = { kind: WorkKind; values: WorkValues };
export type SavedWork = WorkPlan & {
  id: string;
  revision: number;
  at: string;
};
export function teamTask(kind: WorkKind) {
  return ["task.remind", "task.move", "task.reopen"].includes(kind);
}
export function recordedConsent(v: WorkValues) {
  return v.via === "call" || v.via === "chat";
}
export function canPlan(a: OfficeContext, kind: WorkKind) {
  return (
    Object.hasOwn(workForms, kind) &&
    a.role !== "M" &&
    a.pages.includes(workForms[kind].view) &&
    a.actions.includes(kind) &&
    (kind !== "course.features" || a.role === "X") &&
    (kind !== "course.create" || a.actions.includes("course.update")) &&
    (kind !== "poll.save" || a.actions.includes("poll.state"))
  );
}
export const workKinds = Object.keys(workForms) as WorkKind[];

// Shared by MCP discovery, the in-chat guide, and the draft picker. Saving and
// confirming still require live validation of the record and the staff grant.
export function draftOptions(a: OfficeContext, state?: string) {
  const draft =
    state !== "alumni" && a.role !== "M" && a.actions.includes("draft.save");
  return {
    event: draft && a.actions.includes("event.save"),
    attendance: draft && a.actions.includes("attendance.open"),
    plans: workKinds.filter(
      (k) => canPlan(a, k) && (k !== "course.update" || state !== "alumni"),
    ),
  };
}
// Scope has already been projected by the server. Only assigned BD or
// Root can update a live deal. Income and RM replies use separate grants.
export function editableDeal(row: Deal, kind: WorkKind, actor: OfficeContext) {
  if (row.paused || !canPlan(actor, kind)) return false;
  if (kind === "deal.income") return row.stage === "won";
  if (kind === "deal.more") return row.stage === "returned";
  return (
    kind === "deal.work" &&
    !!row.owner &&
    (actor.role === "X" || row.owner === actor.id) &&
    !["won", "lost", "withdrawn", "returned", "closed"].includes(row.stage)
  );
}
