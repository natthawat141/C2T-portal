import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from "react";
import { onboardingApi } from "@/api";
import type {
  CareerOption,
  GenderOption,
  Language,
  OnboardingDraft,
  OnboardingStep,
  VisibilityOption,
} from "../api/types";
import { useI18n } from "../i18n";
import { useSession } from "./session";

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
    visibility: "hidden",
    updatedAt: new Date().toISOString(),
  };
}

type DraftAction =
  | { type: "HYDRATE"; draft: OnboardingDraft }
  | { type: "SET_STEP"; step: OnboardingStep }
  | { type: "SET_FIELD"; patch: Partial<OnboardingDraft> }
  | { type: "SET_GENDER"; gender: GenderOption; genderSelfText?: string }
  | { type: "SET_CAREER"; career: CareerOption }
  | { type: "SET_VISIBILITY"; visibility: VisibilityOption }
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
    case "SET_VISIBILITY":
      return {
        ...state,
        visibility: action.visibility,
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
  hydrateDraft: (
    draft: OnboardingDraft | null | undefined,
    registeredName?: string,
  ) => void;
  setStep: (step: OnboardingStep) => void;
  updateFields: (patch: Partial<OnboardingDraft>) => void;
  setGender: (gender: GenderOption, genderSelfText?: string) => void;
  setCareer: (career: CareerOption) => void;
  setVisibility: (visibility: VisibilityOption) => void;
  saveAndExit: (step: OnboardingStep) => Promise<void>;
  resetDraft: () => void;
}

const OnboardingContext = createContext<OnboardingContextValue | null>(null);

export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { session, clearSession } = useSession();
  const { language } = useI18n();
  const [draft, dispatch] = useReducer(draftReducer, undefined, () =>
    session.existingDraft
      ? { ...session.existingDraft, preferredLanguage: language }
      : createInitialDraft(session.profile?.registeredName, language),
  );

  useEffect(() => {
    if (!session.contact || !session.verified || session.status !== "approved")
      return;
    if (session.onboardingCompleted) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      void onboardingApi.saveDraft(draft, controller.signal).catch(() => {
        // An explicit Save & exit or completion reports any failure to the member.
      });
    }, 400);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [
    draft,
    session.contact,
    session.verified,
    session.status,
    session.onboardingCompleted,
  ]);

  const hydrateDraft = useCallback(
    (existing: OnboardingDraft | null | undefined, registeredName?: string) => {
      if (existing) {
        dispatch({
          type: "HYDRATE",
          draft: { ...existing, preferredLanguage: language },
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

  const setVisibility = useCallback((visibility: VisibilityOption) => {
    dispatch({ type: "SET_VISIBILITY", visibility });
  }, []);

  const saveAndExit = useCallback(
    async (step: OnboardingStep) => {
      const snapshot = {
        ...draft,
        step,
        pausedAtStep: step,
        updatedAt: new Date().toISOString(),
      };
      await onboardingApi.saveDraft(snapshot);
      dispatch({ type: "HYDRATE", draft: snapshot });
      await clearSession();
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
      hydrateDraft,
      setStep,
      updateFields,
      setGender,
      setCareer,
      setVisibility,
      saveAndExit,
      resetDraft,
    }),
    [
      draft,
      hydrateDraft,
      setStep,
      updateFields,
      setGender,
      setCareer,
      setVisibility,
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
