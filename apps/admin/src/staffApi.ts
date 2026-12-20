import { apiRequest, PortalApiError } from "@c2t/api-client";
export { roleNames as names, type Role } from "@c2t/permissions";
export type { Grant, Staff, Cohort } from "@c2t/types";
export const bangkok = (input: FormDataEntryValue | undefined) =>
  String(input) + ":00+07:00";
export const dates = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});
export function message(error: unknown) {
  if (error instanceof PortalApiError) {
    switch (error.status) {
      case 401:
        return "รหัสไม่ถูกต้องหรือหมดอายุ กรุณาลองใหม่";
      case 403:
        return "คุณไม่มีสิทธิ์ทำรายการนี้ กรุณาตรวจสอบบทบาทและขอบเขตงาน";
      case 404:
        return "ไม่พบบัญชีหรือรายการในรุ่นนี้";
      case 409:
        return "รายการซ้ำหรือสถานะเปลี่ยนแล้ว กรุณาโหลดข้อมูลใหม่";
      case 422:
        return "ตรวจสอบข้อมูล อีเมลหรือเบอร์โทร และเวลาเริ่มและสิ้นสุดอีกครั้ง";
      case 429:
        return "โปรดรอ 30 วินาทีก่อนขอรหัสใหม่";
    }
  }
  return "ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง";
}
export function submit<T>(path: string, body: unknown, method = "POST") {
  return apiRequest<T>("/admin" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
export function destination(
  view: import("./StaffShell").Page,
  cohort?: string,
) {
  return "?" + new URLSearchParams({ view, ...(cohort ? { cohort } : {}) });
}
