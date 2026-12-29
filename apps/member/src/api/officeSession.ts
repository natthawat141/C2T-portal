import { PortalApiError } from "@c2t/api-client";
import type { OfficeContext, OfficeData, WorkSession } from "@c2t/types/office";

export const officeMode =
  import.meta.env.MODE === "office" || import.meta.env.MODE === "portal";
let active: Promise<OfficeContext> | undefined;
let reading: Promise<OfficeData> | undefined;
let contexts: OfficeContext[] = [];
const choice = "c2t.member.enrollment";

// Consume the fragment before the router stores a location or restores an
// unrelated account. A refresh must start over from the original invitation.
export const invitation = (() => {
  if (!officeMode || !location.hash.startsWith("#invite=")) return null;
  const token = location.hash.slice("#invite=".length);
  history.replaceState(null, "", "/welcome");
  return /^[A-Za-z0-9_-]{43}$/.test(token) ? token : "";
})();

export function enterInvitedCohort(session: WorkSession) {
  const member = session.contexts[0];
  if (
    session.review !== (import.meta.env.MODE === "office") ||
    member?.role !== "M" ||
    !member.id
  )
    throw new PortalApiError(403);
  sessionStorage.setItem(choice, member.id);
  location.replace("/account/edit?welcome=1");
}

// The bell shares the scoped snapshot already refreshed by the inbox.
// Publish only the unread flag and never cache member data between sessions.
type NoticeListener = (unread: boolean) => void;
const noticeListeners = new Set<NoticeListener>();
export function subscribeOfficeNotices(listener: NoticeListener) {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}
function publishUnread(unread: boolean) {
  for (const listener of noticeListeners) listener(unread);
}
function resetMemberReads() {
  reading = undefined;
  publishUnread(false);
}

// Load the Office client before removing the demo selector. It allocates an
// isolated review cookie per tab, including when a link opens in the same browser.
async function identify() {
  const { api } = await import("@c2t/api-client/office");
  const url = new URL(location.href);
  const id =
    import.meta.env.MODE === "portal" ? null : url.searchParams.get("as");
  if (id !== null && !/^c\d+-e\d+$/.test(id)) throw new PortalApiError(403);
  const session: WorkSession = id ? await api.login(id) : await api.me();
  if (session.review !== (import.meta.env.MODE === "office"))
    throw new PortalApiError(403);
  contexts = session.contexts.filter((c) => c.role === "M");
  const selected = id || sessionStorage.getItem(choice);
  const member =
    contexts.find((c) => c.id === selected) ?? (!id ? contexts[0] : undefined);
  if (!member) throw new PortalApiError(403);
  sessionStorage.setItem(choice, member.id);
  if (id) {
    url.searchParams.delete("as");
    history.replaceState(history.state, "", url);
  }
  return member;
}

async function scoped<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    const { Problem } = await import("@c2t/api-client/office");
    if (!(e instanceof Problem)) throw e;
    if (e.status === 401) {
      active = undefined;
      resetMemberReads();
      window.dispatchEvent(new Event("c2t-session-expired"));
    }
    throw new PortalApiError(e.status, { detail: e.message });
  }
}
async function context() {
  if (!officeMode) throw new PortalApiError(403);
  return (active ??= identify().catch((e) => {
    active = undefined;
    throw e;
  }));
}
export function loadOfficeMember(): Promise<OfficeData> {
  // Share a read only while in flight, never retain a snapshot across mutations.
  if (reading) return reading;
  const read = scoped(async () => {
    const c = await context();
    const { api } = await import("@c2t/api-client/office");
    if (c.role !== "M") throw new PortalApiError(403);
    return api.load(c);
  })
    .then(
      (d) => {
        if (reading === read)
          publishUnread(
            d.notices.some(
              (n) => n.person === d.context.id && n.status === "sent",
            ),
          );
        return d;
      },
      (error: unknown) => {
        if (
          reading === read &&
          error instanceof PortalApiError &&
          [401, 403, 404].includes(error.status)
        )
          publishUnread(false);
        throw error;
      },
    )
    .finally(() => {
      if (reading === read) reading = undefined;
    });
  return (reading = read);
}
export async function postOfficeMember(
  data: OfficeData,
  action: string,
  payload: object,
  request: ReturnType<typeof crypto.randomUUID> = crypto.randomUUID(),
) {
  return scoped(async () => {
    const c = await context();
    if (
      data.context.id !== c.id ||
      data.context.grant !== c.grant ||
      data.context.cohort !== c.cohort ||
      !c.actions.includes(action)
    )
      throw new PortalApiError(403);
    const { api } = await import("@c2t/api-client/office");
    const result = await api.post(c, data.version, action, payload, request);
    reading = undefined;
    return result;
  });
}
export async function downloadOfficeMaterial(
  reference: string,
  signal?: AbortSignal,
) {
  return scoped(async () => {
    const c = await context();
    const [event, id] = reference.split("/");
    if (!event || !id || c.role !== "M") throw new PortalApiError(404);
    const { officeMaterialBlob } = await import("@c2t/api-client/office");
    return officeMaterialBlob(c, event, id, signal);
  });
}

export async function memberGuide<T>(mark?: unknown) {
  const c = await context();
  const { api } = await import("@c2t/api-client/office");
  return api.tour<T>(c, "member", mark);
}
export async function officeRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  if (options.signal?.aborted) throw options.signal.reason;
  if (path === "/session" && options.method === "DELETE") {
    const { api } = await import("@c2t/api-client/office");
    await api.logout();
    active = undefined;
    resetMemberReads();
    contexts = [];
    sessionStorage.removeItem(choice);
    return undefined as T;
  }
  if (path === "/cohorts") {
    const current = await context();
    return contexts.map((c) => ({
      id: c.id,
      label: c.cohort,
      current: c.id === current.id,
    })) as T;
  }
  if (path.startsWith("/cohorts/") && options.method === "POST") {
    const selected = contexts.find(
      (c) => path === "/cohorts/" + encodeURIComponent(c.id) + "/select",
    );
    if (!selected) throw new PortalApiError(403);
    resetMemberReads();
    active = Promise.resolve(selected);
    sessionStorage.setItem(choice, selected.id);
    return { onboardingCompleted: true } as T;
  }
  if (path.startsWith("/chat/")) {
    const { officeChatRequest } = await import("./officeChat");
    return officeChatRequest<T>(path, options);
  }
  if (path === "/community/profile") {
    return scoped(async () => {
      const c = await context();
      const { api } = await import("@c2t/api-client/office");
      options.signal?.throwIfAborted();
      if (c.role !== "M") throw new PortalApiError(403);
      if (!options.method || options.method === "GET")
        return api.memberProfile<T>(c);
      if (options.method !== "PUT" || typeof options.body !== "string")
        throw new PortalApiError(405);
      const saved = await api.updateMemberProfile<T>(
        c,
        JSON.parse(options.body),
      );
      reading = undefined;
      return saved;
    });
  }
  const { officePortalRequest } = await import("./officePortal");
  return officePortalRequest<T>(path, options);
}
