import { api, reviewHeaders } from "@c2t/api-client/office";
import type {
  OfficeData,
  OfficeAttachment,
  ChatThread,
  ChatPost,
  OfficeContext,
} from "@c2t/types/office";
import type { ChatThread as MemberThread, ChatMessage } from "@/api/portal";

export async function memberSession() {
  const url = new URL(location.href);
  const id = url.searchParams.get("as");
  if (id && !/^c\d+-e\d+$/.test(id)) throw new Error("เปิดได้เฉพาะบัญชีสมาชิกสาธิต");
  const session = id ? await api.login(id) : await api.me();
  const member = session.contexts.find(
    (c) => c.role === "M" && (!id || id === c.id),
  );
  if (!session.review || !member) throw new Error("เลือกบัญชีสมาชิกสาธิตเพื่อเปิดแชต");
  url.searchParams.delete("as");
  history.replaceState(null, "", url.href);
  return member;
}
export function loadMember(context: OfficeContext) {
  return api.load(context).then((data) => {
    if (
      data.context.role !== "M" ||
      data.context.id !== context.id ||
      data.context.cohort !== context.cohort
    )
      throw new Error("สลับบัญชีแล้ว กรุณาเปิดหน้านี้ใหม่");
    return data;
  });
}
export function withMember(
  data: OfficeData,
  action: string,
  payload: object,
  request = crypto.randomUUID(),
) {
  return api.post(data.context, data.version, action, payload, request);
}
export function asMemberThread(t: ChatThread): MemberThread {
  return {
    id: t.id,
    title: t.name,
    description: t.subtitle,
    kind:
      t.kind === "direct"
        ? "concierge"
        : t.kind === "main"
          ? "cohort"
          : "subgroup",
    pinned: !!t.pinned,
    readOnly: !!t.readOnly,
    unread: t.unread,
    muted: !!t.muted,
  };
}
export function asReply(x: ChatPost): ChatMessage {
  return {
    id: x.id,
    sender: x.self ? "member" : x.staff ? "team" : "participant",
    senderName: x.name,
    text: x.text,
    createdAt: x.at,
  };
}
export async function readFile(file: File) {
  const mime = file.type;
  if (
    !["image/jpeg", "image/png", "application/pdf"].includes(mime) ||
    file.size > 1572864 ||
    !file.size
  )
    throw new Error("แนบ PDF, JPG หรือ PNG ขนาดไม่เกิน 1.5 MB");
  return await new Promise<{ name: string; mime: string; data: string }>(
    (resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          mime,
          data: String(reader.result).split(",")[1],
        });
      reader.onerror = () => reject(new Error("กรุณาเลือกไฟล์อีกครั้ง"));
      reader.readAsDataURL(file);
    },
  );
}
export async function download(c: OfficeContext, file: OfficeAttachment) {
  const blob = await fetch(
    "/api/v1/office/cohorts/" + c.cohort + "/files/" + file.id,
    {
      cache: "no-store",
      headers: { ...reviewHeaders, "x-office-grant": c.grant },
    },
  );
  if (!blob.ok) throw new Error("เปิดไฟล์ไม่ได้ กรุณาตรวจสิทธิ์ในห้องนี้");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(await blob.blob());
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function roomUrl(id: string) {
  const url = new URL(location.href);
  if (id) url.searchParams.set("room", id);
  else url.searchParams.delete("room");
  return url;
}
export function portalPath(data: OfficeData, tab: string) {
  const url = new URL("/admin/office.html", location.origin);
  url.port = location.port === "8920" ? "8918" : "8917";
  url.search = new URLSearchParams({
    view: "portal",
    tab,
    as: data.context.id,
  }).toString();
  return url.href;
}
export const readableError = (e: unknown) =>
  e instanceof Error ? e.message : "บันทึกไม่สำเร็จ โปรดลองอีกครั้ง";
export function stamp(s: string, short = false) {
  if (!s) return "";
  const day = new Intl.DateTimeFormat("th-TH", {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });
  if (short && day.format(new Date()) !== day.format(new Date(s)))
    return day.format(new Date(s));
  return new Intl.DateTimeFormat("th-TH", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: "Asia/Bangkok",
  }).format(new Date(s));
}
export type MemberOperation = (
  action: string,
  data: object,
  request?: ReturnType<typeof crypto.randomUUID>,
) => ReturnType<typeof withMember>;
