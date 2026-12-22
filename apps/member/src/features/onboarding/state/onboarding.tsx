import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
  type ReactNode,
} from "react";
import { onboardingApi } from "@/api";
import type {
  CareerOption,
  GenderOption,
  Language,
  OnboardingDraft,
  OnboardingStep,
  SavedOnboardingDraft,
} from "@/api/types";
import { useI18n } from "@/i18n";
import { useSession } from "@/state/session";

function createInitialDraft(
  registeredName = "Alex Chen",
  preferredLanguage: Language = "en",
): OnboardingDraft {
  return {
    step: "basic",
    displayName: registeredName,
    gender: "unspecified",
    genderSelfText: "",
    location: "",
    preferredLanguage,
    career: "other",
    organization: "",
    position: "",
    industry: "",
    interestsTopics: "",
    networkingGoals: "",
    profileBio: "",
    visibility: "members_only",
    updatedAt: new Date().toISOString(),
  };
}

function restoreDraft(
  existing: SavedOnboardingDraft,
  preferredLanguage: Language,
): OnboardingDraft {
  return {
    ...existing,
    step: existing.step === "privacy" ? "review" : existing.step,
    pausedAtStep:
      existing.pausedAtStep === "privacy" ? "review" : existing.pausedAtStep,
    preferredLanguage,
  };
}

type DraftAction =
  | { type: "HYDRATE"; draft: OnboardingDraft }
  | { type: "SET_STEP"; step: OnboardingStep }
  | { type: "SET_FIELD"; patch: Partial<OnboardingDraft> }
  | { type: "SET_GENDER"; gender: GenderOption; genderSelfText?: string }
  | { type: "SET_CAREER"; career: CareerOption }
  | { type: "RESET"; registeredName?: string; preferredLanguage?: Language };

function draftReducer(
  state: OnboardingDraft,
  action: DraftAction,
): OnboardingDraft {
  switch (action.type) {
    case "HYDRATE":
      return action.draft;
    case "SET_STEP":
      return {
        ...state,
        step: action.step,
        pausedAtStep: state.pausedAtStep ? action.step : undefined,
        updatedAt: new Date().toISOString(),
      };
    case "SET_FIELD":
      return {
        ...state,
        ...action.patch,
        updatedAt: new Date().toISOString(),
      };
    case "SET_GENDER":
      return {
        ...state,
        gender: action.gender,
        genderSelfText:
          action.gender === "self"
            ? (action.genderSelfText ?? state.genderSelfText)
            : "",
        updatedAt: new Date().toISOString(),
      };
    case "SET_CAREER":
      return {
        ...state,
        career: action.career,
        updatedAt: new Date().toISOString(),
      };
    case "RESET":
      return createInitialDraft(
        action.registeredName,
        action.preferredLanguage,
      );
    default:
      return state;
  }
}

interface OnboardingContextValue {
  draft: OnboardingDraft;
  draftStatus: "idle" | "saving" | "saved" | "error";
  retryDraft: () => void;
  hydrateDraft: (
    draft: SavedOnboardingDraft | null | undefined,
    registeredName?: string,
  ) => void;
  setStep: (step: OnboardingStep) => void;
  updateFields: (patch: Partial<OnboardingDraft>) => void;
  setGender: (gender: GenderOption, genderSelfText?: string) => void;
  setCareer: (career: CareerOption) => void;
  saveAndExit: (
    step: OnboardingStep,
  ) => Promise<"saveError" | "signOutError" | null>;
  resetDraft: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { session, clearSession } = useSession();
  const { language } = useI18n();
  const [draft, dispatch] = useReducer(draftReducer, undefined, () =>
    session.existingDraft
      ? restoreDraft(session.existingDraft, language)
      : createInitialDraft(session.profile?.registeredName, language),
  );

  const [lastWrite, setLastWrite] = useState<{
    draft: OnboardingDraft;
    result: "saved" | "error";
  }>();
  const canSave =
    !!session.contact &&
    session.verified &&
    session.status === "approved" &&
    !session.onboardingCompleted;
  const draftStatus = !canSave
    ? "idle"
    : lastWrite?.draft === draft
      ? lastWrite.result
      : "saving";
  const retryDraft = useCallback(() => {
    dispatch({ type: "SET_FIELD", patch: {} });
  }, []);

  useEffect(() => {
    if (!canSave) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      const finish = (result: "saved" | "error") => {
        if (!controller.signal.aborted) setLastWrite({ draft, result });
      };
      void onboardingApi.saveDraft(draft, controller.signal).then(
        () => finish("saved"),
        () => finish("error"),
      );
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [draft, canSave]);

  const hydrateDraft = useCallback(
    (
      existing: SavedOnboardingDraft | null | undefined,
      registeredName?: string,
    ) => {
      if (existing) {
        dispatch({
          type: "HYDRATE",
          draft: restoreDraft(existing, language),
        });
        return;
      }
      dispatch({ type: "RESET", registeredName, preferredLanguage: language });
    },
    [language],
  );

  const setStep = useCallback((step: OnboardingStep) => {
    dispatch({ type: "SET_STEP", step });
  }, []);

  const updateFields = useCallback((patch: Partial<OnboardingDraft>) => {
    dispatch({ type: "SET_FIELD", patch });
  }, []);

  const setGender = useCallback(
    (gender: GenderOption, genderSelfText?: string) => {
      dispatch({ type: "SET_GENDER", gender, genderSelfText });
    },
    [],
  );

  const setCareer = useCallback((career: CareerOption) => {
    dispatch({ type: "SET_CAREER", career });
  }, []);

  const saveAndExit = useCallback<OnboardingContextValue["saveAndExit"]>(
    async (step: OnboardingStep) => {
      const snapshot = {
        ...draft,
        step,
        pausedAtStep: step,
        updatedAt: new Date().toISOString(),
      };
      try {
        await onboardingApi.saveDraft(snapshot);
      } catch {
        return "saveError";
      }
      dispatch({ type: "HYDRATE", draft: snapshot });
      setLastWrite({ draft: snapshot, result: "saved" });
      try {
        await clearSession();
      } catch {
        return "signOutError";
      }
      return null;
    },
    [draft, clearSession],
  );

  const resetDraft = useCallback(() => {
    dispatch({
      type: "RESET",
      registeredName: session.profile?.registeredName,
      preferredLanguage: language,
    });
  }, [session.profile?.registeredName, language]);

  const value = useMemo<OnboardingContextValue>(
    () => ({
      draft,
      draftStatus,
      retryDraft,
      hydrateDraft,
      setStep,
      updateFields,
      setGender,
      setCareer,
      saveAndExit,
      resetDraft,
    }),
    [
      draft,
      draftStatus,
      retryDraft,
      hydrateDraft,
      setStep,
      updateFields,
      setGender,
      setCareer,
      saveAndExit,
      resetDraft,
    ],
  );

  return (
    <OnboardingContext.Provider value={value}>
      {children}
    </OnboardingContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useOnboarding(): OnboardingContextValue {
  const ctx = useContext(OnboardingContext);
  if (!ctx)
    throw new Error("useOnboarding must be used within OnboardingProvider");
  return ctx;
}
