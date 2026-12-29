import { sqliteMode, apiRequest, PortalApiError } from "./portal";
import { invitation } from "./officeSession";
import type {
  OnboardingDraft,
  RequestOtpResponse,
  SaveOnboardingResult,
  SavedOnboardingDraft,
  SessionResponse,
  StatusCheckResult,
  VerifyOtpResult,
} from "./types";

function write<T>(path: string, method: "POST" | "PUT", body: unknown) {
  return apiRequest<T>(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// Do not put development codes into the session store or browser history.
let testChallenge: { contact: string; code: string } | undefined;
export const authApi = {
  ...(import.meta.env.MODE === "portal"
    ? {}
    : {
        localCode(contact: string) {
          return testChallenge?.contact === contact
            ? testChallenge.code
            : undefined;
        },
      }),
  async requestOtp(contact: string) {
    if (import.meta.env.MODE === "portal") throw new PortalApiError(403);
    const { localCode, ...result } = await write<
      RequestOtpResponse & { localCode?: string }
    >("/auth/otp/request", "POST", { contact });
    testChallenge =
      sqliteMode && localCode
        ? { contact: result.contact, code: localCode }
        : undefined;
    return result;
  },
  async verifyOtp(contact: string, code: string) {
    const result = await write<VerifyOtpResult>("/auth/otp/verify", "POST", {
      contact,
      code,
    });
    if (result.ok) testChallenge = undefined;
    return result;
  },
  checkStatus() {
    return apiRequest<StatusCheckResult>("/auth/access-status");
  },
  async readSession(signal?: AbortSignal): Promise<SessionResponse | null> {
    if (invitation !== null) return null;
    try {
      return await apiRequest<SessionResponse>("/session", { signal });
    } catch (error) {
      if (error instanceof PortalApiError && error.status === 401) return null;
      throw error;
    }
  },
  clearSession() {
    return apiRequest<void>("/session", { method: "DELETE" });
  },
};

export const onboardingApi = {
  loadDraft(signal?: AbortSignal) {
    return apiRequest<SavedOnboardingDraft | null>("/onboarding/draft", {
      signal,
    });
  },
  saveDraft(draft: OnboardingDraft, signal?: AbortSignal) {
    return apiRequest<void>("/onboarding/draft", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(draft),
      signal,
    });
  },
  saveOnboarding(draft: OnboardingDraft) {
    return write<SaveOnboardingResult>("/onboarding/complete", "POST", draft);
  },
};
