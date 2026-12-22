import { serviceMessage } from "./labels";
import { api } from "@c2t/api-client/office";
import type {
  OfficeData,
  ChatThread,
  ChatPost,
  OfficeContext,
} from "@c2t/types/office";
import type { ChatThread as MemberThread, ChatMessage } from "@/api/portal";

export async function memberSession() {
  const url = new URL(location.href);
  const id = url.searchParams.get("as");
  if (id && !/^c\d+-e\d+$/.test(id))
    throw new Error(serviceMessage("memberOnly"));
  const session = id ? await api.login(id) : await api.me();
  const member = session.contexts.find(
    (c) => c.role === "M" && (!id || id === c.id),
  );
  if (!session.review || !member) throw new Error(serviceMessage("pickDemo"));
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
      throw new Error(serviceMessage("changed"));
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
    throw new Error(serviceMessage("fileTooLarge"));
  return await new Promise<{ name: string; mime: string; data: string }>(
    (resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve({
          name: file.name,
          mime,
          data: String(reader.result).split(",")[1],
        });
      reader.onerror = () => reject(new Error(serviceMessage("pickAgain")));
      reader.readAsDataURL(file);
    },
  );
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
  e instanceof Error ? e.message : serviceMessage("saveError");
export function stamp(s: string, locale: string, short = false) {
  if (!s) return "";
  const day = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
    timeZone: "Asia/Bangkok",
  });
  if (short && day.format(new Date()) !== day.format(new Date(s)))
    return day.format(new Date(s));
  return new Intl.DateTimeFormat(locale, {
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
