import { createContext, useContext, type ReactNode } from "react";
import type {
  PageKey,
  CommandResponse,
  OfficeData,
  OfficeContext,
  WorkSession,
  AccessProfile,
} from "@c2t/types/office";
export type Query = {
  view: PageKey;
  id?: string;
  event?: string;
  filter?: string;
  tab?: string;
  from?: string;
  query?: string;
  sort?: string;
  start?: string;
  end?: string;
  group?: string;
  owner?: string;
  kind?: string;
  section?: string;
  recordTab?: string;
};
export type Data = Record<string, unknown>;
export type Option = { value: string; label: string; disabled?: boolean };
export type Field = {
  key: string;
  label: string;
  type?:
    | "textarea"
    | "text"
    | "date"
    | "time"
    | "number"
    | "check"
    | "select"
    | "multi"
    | "url"
    | "email"
    | "custom";
  hint?: string;
  placeholder?: string;
  autoFocus?: boolean;
  options?: Option[];
  dropdownPortal?: boolean;
  optional?: boolean;
  min?: number;
  max?: number;
  half?: boolean;
  when?: (v: Data) => boolean;
  render?: (
    v: Data,
    set: (key: string, value: unknown) => void,
    close?: () => void,
  ) => ReactNode;
};
export type Edit = {
  scope?: "account";
  returnFocusTo?: HTMLElement | null;
  sameRecord?: (d: OfficeData) => boolean;
  title: string;
  note?: ReactNode;
  initial?: Data;
  fields?: Field[];
  more?: { summary: string; keys: string[] };
  submit: string;
  danger?: boolean;
  size?: number;
  review?: (v: Data) => ReactNode;
  validate?: (v: Data, current: OfficeData) => string | undefined;
  save: (v: Data) => Promise<unknown> | unknown;
};
export type Env = {
  d: OfficeData;
  session: WorkSession;
  profiles: AccessProfile[];
  q: Query;
  editing: boolean;
  can: (action: string) => boolean;
  go: (to: Query, replace?: boolean) => void;
  patch: (to: Partial<Query>, replace?: boolean) => void;
  run: (
    action: string,
    data: object,
    version?: number,
  ) => Promise<CommandResponse | null>;
  busy: boolean;
  reload: () => void;
  refreshQuietly: () => void;
  edit: (e: Edit) => void;
  saveStaffProfile: (name: string, photo?: File | null) => Promise<void>;
  switchContext: (c: OfficeContext, to?: Query) => void;
  chooseDesk: (personal?: boolean) => void;
  switchProfile: (id: string) => void;
  logout: () => void;
  menu: () => void;
  compact: boolean;
  isMobile: boolean;
  toggle: () => void;
  search: () => void;
};
export const Office = createContext<Env | null>(null);
export function useOffice() {
  const value = useContext(Office);
  if (!value) throw Error("Missing office");
  return value;
}
export function toOptions(pairs: [string, string][]): Option[] {
  return pairs.map(([value, label]) => ({ value, label }));
}
export const reason: Field = {
  key: "reason",
  label: "เหตุผล",
  type: "textarea",
  max: 500,
};
export const contactText: Field = {
  key: "text",
  label: "รายละเอียด",
  type: "textarea",
};
export const languageField: Field = {
  key: "language",
  label: "ภาษา",
  type: "select",
  options: toOptions([
    ["zh", "中文 · จีน"],
    ["th", "ไทย"],
    ["en", "English"],
  ]),
};
export const byId = <T extends { id: string }>(xs: T[], id?: string) =>
  xs.find((x) => x.id === id);
export const time = (value?: string) =>
  value
    ? new Date(value).toLocaleTimeString("th-TH", {
        timeZone: "Asia/Bangkok",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
    : "—";
export const day = (value?: string) =>
  value
    ? new Date(value).toLocaleDateString("th-TH-u-ca-gregory", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
      })
    : "—";
export const dateTime = (value?: string) =>
  value ? day(value) + " " + time(value) : "—";
export const when = (value?: string) => {
  if (!value) return "—";
  const n = (Date.now() - Date.parse(value)) / 60000;
  if (n < 0) return dateTime(value);
  return n < 1
    ? "เมื่อสักครู่"
    : n < 60
      ? Math.floor(n) + " นาทีที่แล้ว"
      : n < 1440
        ? Math.floor(n / 60) + " ชม. ที่แล้ว"
        : dateTime(value);
};
export const dateInput = (date: string) =>
  date
    ? new Date(Date.parse(date) + 7 * 3600000).toISOString().slice(0, 16)
    : "";
export const fromInput = (date: string) =>
  date ? new Date(date + ":00+07:00").toISOString() : "";
export const future = (hours: number) =>
  new Date(Date.now() + hours * 3600000).toISOString();
export const fullDate = (date: string) =>
  date
    ? new Date(date).toLocaleDateString("th-TH-u-ca-gregory", {
        timeZone: "Asia/Bangkok",
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";
export const status: Record<string, string> = {
  info: "แจ้งเพื่อทราบ",
  programme: "กิจกรรมและหลักสูตร",
  membership: "สมาชิกภาพ",
  account: "บัญชีผู้ใช้",
  other: "อื่น ๆ",
  approved: "อนุมัติแล้ว",
  suspended: "ระงับสิทธิ์",
  pending: "รอพิจารณา",
  due: "ถึงเวลาติดต่อ",
  later: "นัดไว้ภายหลัง",
  unscheduled: "ยังไม่ได้นัด",
  done: "เสร็จสิ้น",
  review: "รอหัวหน้าตรวจ",
  hold: "พักการติดต่อ",
  yes: "เข้าร่วม",
  no: "ไม่เข้าร่วม",
  waitlist: "คิวสำรอง",
  sent: "ส่งแล้ว",
  failed: "ส่งไม่ถึง",
  read: "อ่านแล้ว",
  scheduled: "ตั้งเวลาส่ง",
  received: "รอรับเรื่อง",
  in_progress: "กำลังดูแล",
  resolved: "ปิดเรื่อง",
  new: "รอรับเรื่อง",
  contacted: "ติดต่อแล้ว",
  negotiating: "กำลังเจรจา",
  returned: "รอข้อมูลจาก RM",
  won: "ปิดสำเร็จ",
  lost: "ไม่สำเร็จ",
  withdrawn: "ถอนการอนุญาต",
  closed: "ปิดแล้ว",
  draft: "ฉบับร่าง",
  published: "เผยแพร่แล้ว",
  cancelled: "ยกเลิก",
  open: "เปิดอยู่",
  paused: "พักชั่วคราว",
  rejected: "ส่งกลับ",
  active: "ใช้งานอยู่",
  revoked: "ถอนสิทธิ์",
  requested: "รออนุมัติ",
  alumni: "จบรุ่นแล้ว",
  planning: "เตรียมเปิด",
  class: "ชั้นเรียน",
  network: "พบปะสมาชิก",
  event: "กิจกรรม",
  th: "ไทย",
  en: "อังกฤษ",
  zh: "จีน",
  present: "มาเรียน",
  late: "มาสาย",
  absent: "ขาด",
  excused: "ลา",
  submitted: "รอตรวจ",
  released: "ประกาศแล้ว",
  waiting: "ยังไม่เปิด",
  consent: "รออนุญาต",
  ready: "อนุญาตแล้ว",
  declined: "ปฏิเสธ",
  referred: "ส่งต่อแล้ว",
  hidden: "ซ่อนแล้ว",
  issued: "ออกบัตรแล้ว",
  private: "ผู้ดูแลส่วนตัว",
  general: "ศูนย์บริการ",
  high: "เร่งด่วน",
  normal: "ปกติ",
  appeal: "ทบทวนคะแนน",
  attendance: "ทบทวนการเข้าเรียน",
  wrong: "เบอร์ไม่ถูกต้อง",
  retry: "ขอให้โทรกลับ",
  unavailable: "ไม่รับสาย",
  reached: "ติดต่อได้",
  chat: "ตอบทางแชต",
};
export const label = (v?: string) => (v ? (status[v] ?? v) : "—");
export function tone(v: string) {
  if (
    [
      "approved",
      "active",
      "read",
      "issued",
      "reached",
      "published",
      "ready",
      "released",
      "won",
      "yes",
      "present",
      "open",
    ].includes(v)
  )
    return "green";
  if (
    [
      "revoked",
      "high",
      "failed",
      "wrong",
      "withdrawn",
      "absent",
      "lost",
      "cancelled",
      "suspended",
      "no",
    ].includes(v)
  )
    return "red";
  if (
    [
      "in_progress",
      "sent",
      "scheduled",
      "negotiating",
      "contacted",
      "later",
      "unscheduled",
      "referred",
      "submitted",
      "class",
      "event",
      "alumni",
      "network",
    ].includes(v)
  )
    return "blue";
  if (
    [
      "pending",
      "waitlist",
      "late",
      "new",
      "received",
      "returned",
      "consent",
      "review",
      "requested",
      "due",
      "retry",
      "unavailable",
      "paused",
    ].includes(v)
  )
    return "orange";
  return "gray";
}
export const textValue = (v: unknown) => String(v ?? "");
export function picks(values: string[]) {
  return values.map((value) => ({ value, label: label(value) }));
}
export function firstEvent(d: OfficeData) {
  return (
    d.meetings.find((e) => e.state === "published" && e.respond !== false)
      ?.id ??
    d.meetings.find((e) => e.state === "published")?.id ??
    d.meetings[0]?.id ??
    ""
  );
}
export function saveFile(name: string, rows: (string | number)[][]) {
  const text = rows
    .map((row) =>
      row
        .map((v) => {
          const s = String(v);
          return (
            '"' +
            (/^[\s]*[=+@-]/.test(s) ? "'" : "") +
            s.replaceAll('"', '""') +
            '"'
          );
        })
        .join(","),
    )
    .join("\r\n");
  const a = document.createElement("a");
  const url = URL.createObjectURL(
    new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }),
  );
  a.href = url;
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
