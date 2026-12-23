import type {
  DeskScope,
  PersonalTask,
  AttendancePreview,
  PublicationPreview,
  AccessProfile,
  OfficeContext,
  OfficeData,
  WorkSession,
  CommandResponse,
} from "@c2t/types/office";
// Separate review sessions let staff and member views share a browser without
// switching each other out of a conversation. No token is exposed to scripts.
const reviewSlot = "c2t.office.tab";
const freshSlot = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20);
const tabId = new URL(location.href).searchParams.has("as")
  ? freshSlot()
  : sessionStorage.getItem(reviewSlot) || freshSlot();
sessionStorage.setItem(reviewSlot, tabId);
export const reviewHeaders = {
  "x-office-window": crypto.randomUUID(),
  "x-office-review-tab": tabId,
};
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  grant?: string,
  body?: unknown,
): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/v1/office/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...reviewHeaders,
        ...(grant ? { "x-office-grant": grant } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(25000),
    });
  } catch {
    throw new Problem(0, "เชื่อมต่อไม่ได้ ข้อมูลอาจยังไม่ถูกบันทึก กรุณาตรวจแล้วลองอีกครั้ง");
  }
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw new Problem(
      r.status,
      r.status >= 500
        ? "ระบบบันทึกข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง"
        : data?.message || "ไม่พบข้อมูล กรุณาโหลดใหม่",
    );
  return data as T;
}
export const api = {
  tour: <T>(
    c: Pick<OfficeContext, "cohort" | "grant">,
    surface: "office" | "inbox",
    body?: unknown,
  ) =>
    request<T>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/guide/" + surface,
      c.grant,
      body,
    ),
  tourSummary: <T>(c: OfficeContext) =>
    request<T>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/guide-summary",
      c.grant,
    ),
  issue: (c: OfficeContext, event: string) =>
    request<{ code: string; validForMs: number }>(
      "cohorts/" + c.cohort + "/roll/issue",
      c.grant,
      { event },
    ),
  revoke: (c: OfficeContext, code: string) =>
    request<{ ok: boolean }>("cohorts/" + c.cohort + "/roll/issue", c.grant, {
      code,
      revoke: true,
    }),
  inspect: (c: OfficeContext, event: string, code: string) =>
    request<AttendancePreview>(
      "cohorts/" + c.cohort + "/roll/preview",
      c.grant,
      { event, code },
    ),
  desk: () => request<DeskScope[]>("desk"),
  personal: (c: OfficeContext) =>
    request<PersonalTask[]>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/personal",
      c.grant,
    ),
  accounts: () => request<AccessProfile[]>("accounts"),
  me: () => request<WorkSession>("session"),
  login: (id: string) => request<WorkSession>("session", undefined, { id }),
  logout: () => request("logout", undefined, {}),
  audience: (c: OfficeContext, event: string, cohorts: string[]) =>
    request<PublicationPreview>("cohorts/" + c.cohort + "/audience", c.grant, {
      event,
      cohorts,
    }),
  load: (c: OfficeContext) =>
    request<OfficeData>("cohorts/" + c.cohort, c.grant),
  post: (
    c: OfficeContext,
    version: number,
    action: string,
    data: object,
    id: string,
  ) =>
    request<CommandResponse>(
      "cohorts/" + c.cohort + "/actions/" + action,
      c.grant,
      { version, request: id, data },
    ),
};

export async function officeFileBlob(
  cohort: string,
  grant: string,
  fileId: string,
  signal?: AbortSignal,
) {
  const response = await fetch(
    "/api/v1/office/cohorts/" +
      encodeURIComponent(cohort) +
      "/files/" +
      encodeURIComponent(fileId),
    {
      headers: { ...reviewHeaders, "x-office-grant": grant },
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok) throw new Error("File unavailable");
  return response.blob();
}
export async function saveOfficeFile(
  c: OfficeContext,
  file: { id: string; name: string },
) {
  const data = await officeFileBlob(c.cohort, c.grant, file.id);
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
