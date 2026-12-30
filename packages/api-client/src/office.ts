import { materialMaxBytes } from "@c2t/types/office";
import type {
  AssistantResult,
  AssistantTurn,
  AssistantThread,
  AssistantStep,
  ChatReview,
  DeskScope,
  PersonalTask,
  AttendancePreview,
  PublicationPreview,
  AccessProfile,
  OfficeAttachment,
  OfficeContext,
  OfficeData,
  WorkSession,
  CommandResponse,
} from "@c2t/types/office";
// Separate review sessions let staff and member views share a browser without
// switching each other out of a conversation. No token is exposed to scripts.
const reviewSlot = "c2t.office.tab";
const freshSlot = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20);
function reviewTab() {
  const tabId = new URL(location.href).searchParams.has("as")
    ? freshSlot()
    : sessionStorage.getItem(reviewSlot) || freshSlot();
  sessionStorage.setItem(reviewSlot, tabId);
  return { "x-office-review-tab": tabId };
}
export const reviewHeaders = {
  "x-office-window": crypto.randomUUID(),
  ...(import.meta.env.MODE === "portal" ? {} : reviewTab()),
};
export class Problem extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfterSeconds?: number,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  grant?: string,
  body?: unknown,
  protocol?: string,
  thread?: string,
): Promise<T> {
  let r: Response;
  try {
    r = await fetch("/api/v1/office/" + path, {
      credentials: "same-origin",
      cache: "no-store",
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...reviewHeaders,
        ...(thread ? { "x-office-thread": thread } : {}),
        ...(protocol
          ? {
              accept: "application/json, text/event-stream",
              "mcp-protocol-version": protocol,
            }
          : {}),
        ...(grant ? { "x-office-grant": grant } : {}),
        ...(body === undefined ? {} : { "content-type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(protocol ? 45000 : 25000),
    });
  } catch {
    throw new Problem(0, "เชื่อมต่อไม่ได้ ข้อมูลอาจยังไม่ถูกบันทึก กรุณาตรวจแล้วลองอีกครั้ง");
  }
  if (protocol && r.status === 202) return undefined as T;
  const data = await r.json().catch(() => null);
  if (!r.ok || !data)
    throw new Problem(
      r.status,
      r.status >= 500
        ? "ระบบบันทึกข้อมูลไม่สำเร็จ ลองใหม่อีกครั้ง"
        : data?.message || "ไม่พบข้อมูล กรุณาโหลดใหม่",
      Number(r.headers.get("Retry-After")) || undefined,
    );
  return data as T;
}
type McpReply<T> = { result?: T; error?: unknown };
const protocol = "2025-11-25";
async function rpc<T>(
  c: OfficeContext,
  method: string,
  params: unknown,
  notify = false,
  thread?: string,
) {
  const result = await request<McpReply<T>>(
    "cohorts/" + encodeURIComponent(c.cohort) + "/mcp",
    c.grant,
    {
      jsonrpc: "2.0",
      ...(!notify ? { id: crypto.randomUUID() } : {}),
      method,
      params,
    },
    protocol,
    thread,
  );
  if (!notify && (!result?.result || result.error))
    throw new Error("ผู้ช่วยเปิดข้อมูลไม่ได้ โปรดตรวจสอบสิทธิ์แล้วลองอีกครั้ง");
  return result?.result;
}
export function sameScope(a: OfficeContext, b: OfficeContext) {
  return (
    a.id === b.id &&
    a.cohort === b.cohort &&
    a.grant === b.grant &&
    a.role === b.role
  );
}

export type LoginConfig = {
  review: boolean;
  staffProviderConfigured: boolean;
  managed?: boolean;
  sms?: boolean;
  google?: boolean;
  apple?: boolean;
  passkey?: boolean;
  cooldownSeconds?: number;
};
export type NamedInvite = {
  id: string;
  name: string;
  status: "pending" | "review" | "accepted" | "expired" | "revoked";
  issuedAt: string;
  expiresAt: string;
  verifiedAt?: string;
  acceptedAt?: string;
  email?: string;
  phone?: string;
  enrollment?: string;
  version: string;
};
export type InvitePreview = {
  cohortName: string;
  emailHint?: string;
  expiresAt: string;
  kind?: "named";
  nameHint?: string;
};
const namedPath = (c: OfficeContext) =>
  "cohorts/" + encodeURIComponent(c.cohort) + "/named-invitations";
const changeNamed = <T extends NamedInvite>(
  c: OfficeContext,
  invite: NamedInvite,
  action: "revoke" | "reissue" | "approve",
) =>
  request<T>(
    namedPath(c) + "/" + encodeURIComponent(invite.id) + "/" + action,
    c.grant,
    { version: invite.version },
  );

export type InvitationStatus = {
  status: "none" | "pending" | "accepted" | "expired" | "revoked";
  emailHint?: string;
  issuedAt?: string;
  expiresAt?: string;
  acceptedAt?: string;
};
const rosterPath = (c: OfficeContext, enrollment: string) =>
  `cohorts/${encodeURIComponent(c.cohort)}/invitations/${encodeURIComponent(enrollment)}`;
const profilePath = (c: OfficeContext) =>
  `cohorts/${encodeURIComponent(c.cohort)}/member-profile`;
export type StaffChallenge = {
  mfaRequired: true;
  enrollment?: { qrCode: string; secret: string };
};
type PublicKeyCredentialJSON = ReturnType<PublicKeyCredential["toJSON"]>;
type PasskeyEnrollment = {
  registerPasskey: true;
  options: PublicKeyCredentialCreationOptionsJSON;
};

export const api = {
  updateStaffProfile: (
    c: OfficeContext,
    name: string,
    avatarUploadId?: string | null,
  ) =>
    request<WorkSession>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/staff-profile",
      c.grant,
      {
        expectedUser: c.id,
        expectedName: c.name,
        name,
        ...(avatarUploadId !== undefined && {
          avatarUploadId,
          expectedAvatar: c.avatar ?? null,
        }),
      },
    ),
  requestCode: (scope: "admin" | "member", contact: string) =>
    request<{ localCode?: string; resendCooldownSeconds?: number }>(
      `auth/${scope}/request`,
      undefined,
      {
        contact,
      },
    ),
  verifyCode: (
    scope: "admin" | "member",
    contact: string,
    code: string,
    registerPasskey = false,
  ) =>
    request<WorkSession | StaffChallenge | PasskeyEnrollment>(
      `auth/${scope}/verify`,
      undefined,
      {
        contact,
        code,
        ...(scope === "member" && registerPasskey
          ? { registerPasskey: true }
          : {}),
      },
    ),
  verifyMfa: (code: string) =>
    request<WorkSession>("auth/admin/mfa", undefined, { code }),
  beginOAuth: (provider: "google" | "apple") =>
    request<{ url: string }>("auth/member/oauth", undefined, { provider }),
  requestPasskey: () =>
    request<{ options: PublicKeyCredentialRequestOptionsJSON }>(
      "auth/member/passkey/request",
      undefined,
      {},
    ),
  verifyPasskey: (credential: PublicKeyCredentialJSON) =>
    request<WorkSession>("auth/member/passkey/verify", undefined, {
      credential,
    }),
  registerPasskey: (
    payload: { credential: PublicKeyCredentialJSON } | { skip: true },
  ) => request<WorkSession>("auth/member/passkey/register", undefined, payload),
  memberProfile: <T>(c: OfficeContext) => request<T>(profilePath(c), c.grant),
  updateMemberProfile: <T>(c: OfficeContext, patch: object) =>
    request<T>(profilePath(c), c.grant, patch),
  invitation: (c: OfficeContext, enrollment: string) =>
    request<InvitationStatus>(rosterPath(c, enrollment), c.grant),
  issueInvitation: (c: OfficeContext, enrollment: string, email: string) =>
    request<InvitationStatus & { path: string }>(
      rosterPath(c, enrollment),
      c.grant,
      { email, personal: true },
    ),
  revokeInvitation: (c: OfficeContext, enrollment: string) =>
    request<InvitationStatus>(
      rosterPath(c, enrollment) + "/revoke",
      c.grant,
      {},
    ),
  namedReviewCount: (c: OfficeContext) =>
    request<{ count: number }>(namedPath(c) + "/waiting", c.grant),
  namedReview: (c: OfficeContext, id: string, version: string) =>
    request<NamedInvite>(
      namedPath(c) +
        "/" +
        encodeURIComponent(id) +
        "/review/" +
        encodeURIComponent(version),
      c.grant,
    ),
  namedInvites: (c: OfficeContext) =>
    request<NamedInvite[]>(namedPath(c), c.grant),
  createNamedInvite: (c: OfficeContext, name: string) =>
    request<NamedInvite & { path: string }>(namedPath(c), c.grant, { name }),
  reissueNamedInvite: (c: OfficeContext, i: NamedInvite) =>
    changeNamed<NamedInvite & { path: string }>(c, i, "reissue"),
  revokeNamedInvite: (c: OfficeContext, i: NamedInvite) =>
    changeNamed<NamedInvite>(c, i, "revoke"),
  approveNamedInvite: (c: OfficeContext, i: NamedInvite) =>
    changeNamed<NamedInvite>(c, i, "approve"),
  invitePreview: (token: string) =>
    request<InvitePreview>("welcome/preview", undefined, { token }),
  inviteCode: (token: string, email: string) =>
    request<{ localCode?: string; resendCooldownSeconds?: number }>(
      "welcome/request",
      undefined,
      { token, email },
    ),
  acceptInvite: (
    token: string,
    email: string,
    code: string,
    phone?: string,
    language?: "th" | "en" | "zh",
  ) =>
    request<WorkSession | { pendingReview: true }>(
      "welcome/verify",
      undefined,
      {
        language,
        token,
        email,
        code,
        phone,
      },
    ),
  authConfig: () => request<LoginConfig>("auth/config"),
  async assistantTools(c: OfficeContext) {
    const hello = await rpc<{ protocolVersion: string }>(c, "initialize", {
      protocolVersion: protocol,
      clientInfo: { name: "c2t-admin", version: "1.0.0" },
      capabilities: {},
    });
    if (hello?.protocolVersion !== protocol)
      throw new Error("เวอร์ชันผู้ช่วยไม่ตรงกัน");
    await rpc(c, "notifications/initialized", {}, true);
    const list = await rpc<{
      tools: {
        name: string;
        title: string;
        inputSchema?: { properties?: { model?: { enum?: string[] } } };
      }[];
    }>(c, "tools/list", {});
    if (!list) throw new Error("เปิดรายการคำสั่งไม่ได้");
    return list.tools.map(({ name, title, inputSchema }) => ({
      name,
      title,
      models: inputSchema?.properties?.model?.enum,
    }));
  },
  assistantThreads: (c: OfficeContext, before?: number) =>
    request<{ threads: AssistantThread[]; more: boolean }>(
      "cohorts/" +
        encodeURIComponent(c.cohort) +
        "/assistant/history" +
        (before ? "?before=" + before : ""),
      c.grant,
    ),
  assistantHistory: (c: OfficeContext, thread: string, before?: number) =>
    request<{ turns: AssistantTurn[]; more: boolean }>(
      "cohorts/" +
        encodeURIComponent(c.cohort) +
        "/assistant/history?thread=" +
        encodeURIComponent(thread) +
        (before ? "&before=" + before : ""),
      c.grant,
    ),
  assistantFollow: (
    c: OfficeContext,
    body: {
      thread?: string;
      kind: string;
      prompt: string;
      step: AssistantStep;
      course?: Record<string, string | string[]>;
    },
  ) =>
    request<AssistantTurn>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/assistant/follow-up",
      c.grant,
      body,
    ),
  async assist(
    c: OfficeContext,
    name: string,
    args: {
      question?: string;
      room?: string;
      model?: string;
      screen?: { view: string; id: string };
    },
    thread?: string,
  ) {
    const r = await rpc<{
      isError?: boolean;
      structuredContent?: AssistantResult;
      _meta?: Omit<AssistantTurn, "answer">;
    }>(c, "tools/call", { name, arguments: args }, false, thread);
    if (r?.isError || !r?.structuredContent)
      throw new Error("เปิดข้อมูลนี้ไม่ได้ โปรดตรวจสอบสิทธิ์และรายการที่เลือก");
    if (!r._meta?.thread)
      throw new Error("บันทึกประวัติไม่ได้ โปรดโหลดระบบเวอร์ชันล่าสุด");
    return { ...r._meta, answer: r.structuredContent };
  },
  tour: <T>(
    c: Pick<OfficeContext, "cohort" | "grant">,
    surface: "office" | "inbox" | "member",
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
  inspectChat: (c: OfficeContext, person: string, before?: number) =>
    request<ChatReview>(
      "cohorts/" + encodeURIComponent(c.cohort) + "/chat-review",
      c.grant,
      { person, before },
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
  accounts: () =>
    import.meta.env.MODE === "portal"
      ? Promise.reject(new Problem(403, "Forbidden"))
      : request<AccessProfile[]>("accounts"),
  me: () => request<WorkSession>("session"),
  login: (id: string) =>
    import.meta.env.MODE === "portal"
      ? Promise.reject(new Problem(403, "Forbidden"))
      : request<WorkSession>("session", undefined, { id }),
  logout: () => request("logout", undefined, {}),
  audience: (c: OfficeContext, event: string, cohorts: string[]) =>
    request<PublicationPreview>("cohorts/" + c.cohort + "/audience", c.grant, {
      event,
      cohorts,
    }),
  async load(context: OfficeContext) {
    const data = await request<OfficeData>(
      "cohorts/" + encodeURIComponent(context.cohort),
      context.grant,
    );
    // A shared cookie may have changed in another tab during this request.
    if (!data.context || !sameScope(context, data.context))
      throw new Problem(403, "บัญชีหรือสิทธิ์เปลี่ยนแล้ว กรุณาเปิดพื้นที่ทำงานใหม่");
    return data;
  },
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
  kind: "files" | "staff-avatars" = "files",
) {
  const response = await fetch(
    "/api/v1/office/cohorts/" +
      encodeURIComponent(cohort) +
      "/" +
      kind +
      "/" +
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
/** Fetch only visible private media. Cancel and release the URL on chat or grant change. */
export function watchOfficePreview(
  target: Element,
  { cohort, grant }: Pick<OfficeContext, "cohort" | "grant">,
  { id, mime }: Pick<OfficeAttachment, "id" | "mime">,
  display: (url: string) => void,
  fail: () => void,
) {
  const controller = new AbortController();
  const { signal } = controller;
  let url = "";
  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry?.isIntersecting || signal.aborted) return;
      observer.disconnect();
      void officeFileBlob(cohort, grant, id, signal)
        .then((blob) => {
          if (signal.aborted) return;
          if (
            blob.type !== mime ||
            !blob.size ||
            blob.size > materialMaxBytes(mime)
          )
            throw new Error("Invalid preview");
          url = URL.createObjectURL(blob);
          display(url);
        })
        .catch(() => {
          if (!signal.aborted) fail();
        });
    },
    { rootMargin: "180px" },
  );
  observer.observe(target);
  return () => {
    observer.disconnect();
    controller.abort();
    if (url) URL.revokeObjectURL(url);
  };
}
export function uploadOfficeMaterial(c: OfficeContext, file: File) {
  return uploadOfficeFile<OfficeAttachment>(c, file, "materials");
}
export function uploadOfficeMedia(
  c: OfficeContext,
  file: File,
  purpose: "chat" | "avatar" | "review" = "chat",
  signal?: AbortSignal,
) {
  return uploadOfficeFile<{ uploadId: string }>(
    c,
    file,
    "media/" + purpose,
    signal,
  );
}
async function uploadOfficeFile<T>(
  c: OfficeContext,
  file: File,
  route: string,
  signal?: AbortSignal,
) {
  const timeout = AbortSignal.timeout(300000);
  const name =
    route === "materials"
      ? file.name
      : file.name
          .normalize("NFC")
          .replace(/[^\p{L}\p{M}\p{N} _().-]/gu, "_")
          .trim();
  const response = await fetch(
    "/api/v1/office/cohorts/" + encodeURIComponent(c.cohort) + "/" + route,
    {
      method: "POST",
      headers: {
        ...reviewHeaders,
        "x-office-grant": c.grant,
        "content-type": "application/octet-stream",
        "x-c2t-file-name": encodeURIComponent(name),
        "x-c2t-actor": c.id,
      },
      body: file,
      signal: signal ? AbortSignal.any([timeout, signal]) : timeout,
    },
  );
  if (!response.ok) {
    throw new Problem(
      response.status,
      response.status === 400 || response.status === 413
        ? "ตรวจชื่อ ชนิดและขนาดไฟล์ " + file.name
        : response.status === 401 || response.status === 403
          ? "ไม่มีสิทธิ์แนบไฟล์ในรุ่นนี้ กรุณาตรวจบัญชี"
          : "อัปโหลดไม่สำเร็จ กรุณาลองใหม่อีกครั้ง",
    );
  }
  return (await response.json()) as T;
}

export async function officeMaterialBlob(
  c: OfficeContext,
  event: string,
  id: string,
  signal?: AbortSignal,
) {
  const response = await fetch(
    "/api/v1/office/cohorts/" +
      encodeURIComponent(c.cohort) +
      "/events/" +
      encodeURIComponent(event) +
      "/materials/" +
      encodeURIComponent(id),
    {
      headers: { ...reviewHeaders, "x-office-grant": c.grant },
      cache: "no-store",
      signal,
    },
  );
  if (!response.ok) throw new Problem(response.status, "File unavailable");
  return response.blob();
}

export async function saveOfficeFile(
  c: OfficeContext,
  file: { id: string; name: string },
  materialEvent?: string,
) {
  const data = materialEvent
    ? await officeMaterialBlob(c, materialEvent, file.id)
    : await officeFileBlob(c.cohort, c.grant, file.id);
  const url = URL.createObjectURL(data);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}
