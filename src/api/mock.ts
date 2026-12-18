import memberAvatar from "../assets/samples/member-avatar.png";
import type {
  AccessStatus,
  AuthApi,
  MemberProfile,
  OnboardingApi,
  OnboardingDraft,
  RequestOtpResponse,
  SaveOnboardingResult,
  StatusCheckResult,
  VerifyOtpResult,
} from "./types";

const DRAFT_PREFIX = "cuw.onboarding.draft.v1:";
const COMPLETED_PREFIX = "cuw.onboarding.completed.v1:";
const SAVEFAIL_PREFIX = "cuw.onboarding.savefail.once.v1:";

const delay = (ms: number) =>
  new Promise<void>((resolve) => {
    window.setTimeout(resolve, ms);
  });

function normalizeContact(contact: string): string {
  return contact.trim().toLowerCase();
}

function maskContact(contact: string): string {
  const trimmed = contact.trim();
  if (trimmed.includes("@")) {
    const [local, domain] = trimmed.split("@");
    const first = local.slice(0, 1) || "m";
    return `${first}•••@${domain}`;
  }
  if (trimmed.length <= 4) return trimmed;
  return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
}

function resolveStatusFromContact(contact: string): AccessStatus {
  const key = normalizeContact(contact);
  if (key.includes("pending")) return "pending";
  if (key.includes("none")) return "not_invited";
  if (key.includes("suspended")) return "suspended";
  return "approved";
}

function buildMockProfile(): MemberProfile {
  return {
    memberId: "CUW-01-001",
    registeredName: "Alex Chen",
    cohortLabel: "01",
    tierLabel: "Founding Edition",
    avatarUrl: memberAvatar,
  };
}

export function readDraftSync(contact: string): OnboardingDraft | null {
  try {
    const raw = window.localStorage.getItem(
      `${DRAFT_PREFIX}${normalizeContact(contact)}`,
    );
    if (!raw) return null;
    return JSON.parse(raw) as OnboardingDraft;
  } catch {
    return null;
  }
}

export function writeDraftSync(contact: string, draft: OnboardingDraft): void {
  try {
    window.localStorage.setItem(
      `${DRAFT_PREFIX}${normalizeContact(contact)}`,
      JSON.stringify(draft),
    );
  } catch {
    // Ignore storage quota errors in demo mode
  }
}

export function isOnboardingCompletedSync(contact: string): boolean {
  try {
    return (
      window.localStorage.getItem(
        `${COMPLETED_PREFIX}${normalizeContact(contact)}`,
      ) === "1"
    );
  } catch {
    return false;
  }
}

export const mockAuthApi: AuthApi = {
  async requestOtp(contact: string): Promise<RequestOtpResponse> {
    await delay(350);
    return {
      contact: contact.trim(),
      contactMasked: maskContact(contact),
      resendCooldownSeconds: 30,
    };
  },

  async verifyOtp(contact: string, code: string): Promise<VerifyOtpResult> {
    await delay(420);
    if (code.trim() !== "123456") {
      return { ok: false, reason: "invalid_otp" };
    }

    const status = resolveStatusFromContact(contact);
    if (status !== "approved") {
      return { ok: true, status };
    }

    return {
      ok: true,
      status,
      profile: buildMockProfile(),
      existingDraft: readDraftSync(contact),
      onboardingCompleted: isOnboardingCompletedSync(contact),
    };
  },

  async checkStatus(contact: string): Promise<StatusCheckResult> {
    await delay(400);
    const status = resolveStatusFromContact(contact);
    if (status === "approved") {
      return { status, profile: buildMockProfile() };
    }
    return { status };
  },
};

export const mockOnboardingApi: OnboardingApi = {
  async loadDraft(contact: string): Promise<OnboardingDraft | null> {
    await delay(150);
    return readDraftSync(contact);
  },

  async saveDraft(contact: string, draft: OnboardingDraft): Promise<void> {
    await delay(250);
    writeDraftSync(contact, draft);
  },

  async saveOnboarding(
    contact: string,
    _draft: OnboardingDraft,
  ): Promise<SaveOnboardingResult> {
    await delay(550);
    const normalized = normalizeContact(contact);

    if (normalized.includes("savefail")) {
      const failKey = `${SAVEFAIL_PREFIX}${normalized}`;
      const alreadyFailed = window.sessionStorage.getItem(failKey) === "1";
      if (!alreadyFailed) {
        window.sessionStorage.setItem(failKey, "1");
        return { ok: false, reason: "save_failed" };
      }
    }

    try {
      window.localStorage.setItem(`${COMPLETED_PREFIX}${normalized}`, "1");
      window.localStorage.removeItem(`${DRAFT_PREFIX}${normalized}`);
      window.sessionStorage.removeItem(`${SAVEFAIL_PREFIX}${normalized}`);
    } catch {
      // Ignore storage errors
    }

    return { ok: true, completedAt: new Date().toISOString() };
  },
};
