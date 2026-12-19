import { apiRequest, PortalApiError } from "./portal";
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

export const authApi = {
  requestOtp(contact: string) {
    return write<RequestOtpResponse>("/auth/otp/request", "POST", { contact });
  },
  verifyOtp(contact: string, code: string) {
    return write<VerifyOtpResult>("/auth/otp/verify", "POST", {
      contact,
      code,
    });
  },
  checkStatus() {
    return apiRequest<StatusCheckResult>("/auth/access-status");
  },
  async readSession(signal?: AbortSignal): Promise<SessionResponse | null> {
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
