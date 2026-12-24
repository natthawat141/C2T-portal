import type { AccessStatus, Language } from "@c2t/types";
export type { AccessStatus, Language } from "@c2t/types";

export type GenderOption = "unspecified" | "male" | "female" | "self";

export type CareerOption =
  | "owner"
  | "executive"
  | "government"
  | "military"
  | "police"
  | "professional"
  | "other";

export type VisibilityOption = "members_only" | "hidden";

export type OnboardingStep = "basic" | "work" | "interests" | "review";

export interface MemberProfile {
  preferredLanguage?: Language;
  enrollmentId?: string;
  memberId: string;
  registeredName: string;
  displayName?: string;
  cohortLabel: string;
  tierLabel: string;
  avatarUrl: string;
}

export interface OnboardingDraft {
  contactDetails?: import("@c2t/types/contact-details").ContactDetails;
  avatarUrl?: string;
  step: OnboardingStep;
  displayName: string;
  birthDate?: string;
  gender: GenderOption;
  genderSelfText: string;
  location: string;
  preferredLanguage: Language;
  career: CareerOption;
  organization: string;
  position: string;
  industry: string;
  interestsTopics: string;
  networkingGoals: string;
  profileBio: string;
  visibility: VisibilityOption;
  pausedAtStep?: OnboardingStep;
  updatedAt: string;
}

// Drafts saved before the four-step flow can still refer to the retired step.
export type SavedOnboardingDraft = Omit<
  OnboardingDraft,
  "step" | "pausedAtStep"
> & {
  step: OnboardingStep | "privacy";
  pausedAtStep?: OnboardingStep | "privacy";
};

export interface RequestOtpResponse {
  contact: string;
  contactMasked: string;
  resendCooldownSeconds: number;
}

export type VerifyOtpResult =
  | {
      ok: true;
      status: AccessStatus;
      profile?: MemberProfile;
      existingDraft?: SavedOnboardingDraft | null;
      onboardingCompleted?: boolean;
    }
  | {
      ok: false;
      reason: "invalid_otp";
    };

export interface StatusCheckResult {
  status: AccessStatus;
  profile?: MemberProfile;
  existingDraft?: SavedOnboardingDraft | null;
  onboardingCompleted?: boolean;
}

export interface SessionResponse extends StatusCheckResult {
  contact: string;
  contactMasked: string;
}

export type SaveOnboardingResult =
  | {
      ok: true;
      completedAt: string;
    }
  | {
      ok: false;
      reason: "save_failed";
    };

export interface AuthApi {
  requestOtp(contact: string): Promise<RequestOtpResponse>;
  verifyOtp(contact: string, code: string): Promise<VerifyOtpResult>;
  checkStatus(contact: string): Promise<StatusCheckResult>;
}

export interface OnboardingApi {
  loadDraft(contact: string): Promise<SavedOnboardingDraft | null>;
  saveDraft(contact: string, draft: OnboardingDraft): Promise<void>;
  saveOnboarding(
    contact: string,
    draft: OnboardingDraft,
  ): Promise<SaveOnboardingResult>;
}
