import { browserFixtures, send } from "#c2t-transport";

interface ApiProblem {
  type?: string;
  title?: string;
  detail?: string;
  code?: string;
}

export class PortalApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(status: number, problem?: ApiProblem) {
    super(problem?.detail ?? problem?.title ?? `Request failed (${status})`);
    this.name = "PortalApiError";
    this.status = status;
    this.code = problem?.code;
  }
}

export const sqliteMode =
  import.meta.env.DEV && import.meta.env.MODE === "sqlite";
const configuredBase = import.meta.env.VITE_API_BASE_URL?.trim();
const base = (configuredBase || "/api/v1").replace(/\/+$/, "");
export const isLocalDemo =
  (import.meta.env.DEV || browserFixtures) &&
  !configuredBase &&
  import.meta.env.VITE_ENABLE_MOCK_API !== "false";
// Each browser tab binds only its verified identity. Never read this value
// from a cross-tab store or replace it from a background list response.
let tabEnrollment: string | undefined;
export function bindMemberEnrollment(id: string | undefined) {
  tabEnrollment = id;
}
let inMemoryDemoId: string | undefined;

function getDemoClientId(): string {
  const key = "cuw.portal.demo-client-id";
  try {
    const stored = window.sessionStorage.getItem(key);
    if (stored) return stored;
    const id = crypto.randomUUID();
    window.sessionStorage.setItem(key, id);
    return id;
  } catch {
    return (inMemoryDemoId ??= crypto.randomUUID());
  }
}

export async function request(path: string, options: RequestInit = {}) {
  const headers = new Headers(options.headers);
  const enrollment =
    !isLocalDemo &&
    !path.startsWith("/admin/") &&
    !path.startsWith("/auth/") &&
    path !== "/session"
      ? tabEnrollment
      : undefined;
  if (enrollment) headers.set("X-C2T-Enrollment", enrollment);
  if (isLocalDemo) {
    headers.set("X-CUW-Demo-Client", getDemoClientId());
  }
  const response = await send(`${base}${path}`, {
    ...options,
    credentials: "include",
    headers,
  });

  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/session" &&
      !path.startsWith("/auth/") &&
      !path.startsWith("/admin/") &&
      typeof window !== "undefined" &&
      !options.signal?.aborted
    )
      window.dispatchEvent(new Event("c2t-session-expired"));
    let problem: ApiProblem | undefined;
    if (response.headers.get("Content-Type")?.includes("json")) {
      problem = (await response.json().catch(() => undefined)) as
        ApiProblem | undefined;
    }
    if (
      problem?.code === "ENROLLMENT_CHANGED" &&
      enrollment &&
      enrollment === tabEnrollment &&
      options.method &&
      options.method !== "GET" &&
      !options.signal?.aborted &&
      typeof window !== "undefined"
    ) {
      window.dispatchEvent(new Event("c2t-enrollment-changed"));
    }
    throw new PortalApiError(response.status, problem);
  }

  return response;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  const response = await request(path, { ...options, headers });
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function sendGuide<T>(path: string, mark?: unknown) {
  return apiRequest<T>(
    path,
    mark === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(mark),
        },
  );
}
