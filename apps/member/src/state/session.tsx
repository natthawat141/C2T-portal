import { enrollmentWarning } from "@/i18n/enrollment";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  authApi,
  type AccessStatus,
  type MemberProfile,
  type SessionResponse,
  type StatusCheckResult,
} from "@/api";
import { AppearanceProvider } from "@/appearance/AppearanceProvider";
import { startPortalRead } from "@/api/startPortalRead";
import { clearSupportRecovery } from "@/features/support/public";
import { clearChatRecovery } from "@/features/chat/public";
import { bindMemberEnrollment } from "@c2t/api-client";
import { useI18n } from "@/i18n";
import { toast } from "sonner";
import { isLocalDemo } from "@/api/portal";
import { useLocation, useNavigate, type Path } from "react-router";
import {
  PortalLoading,
  SessionScreen,
} from "@/components/common/SessionScreen";

const PENDING_CONTACT_KEY = "cuw.pending-contact.v1";

interface SessionState {
  contact: string;
  contactMasked: string;
  resendAt: number;
  verified: boolean;
  status: AccessStatus | null;
  profile: MemberProfile | null;
  onboardingCompleted: boolean;
  existingDraft: StatusCheckResult["existingDraft"];
}

const emptySession: SessionState = {
  contact: "",
  contactMasked: "",
  resendAt: 0,
  verified: false,
  status: null,
  profile: null,
  onboardingCompleted: false,
  existingDraft: null,
};

function readPendingContact(): SessionState {
  try {
    const stored: unknown = JSON.parse(
      sessionStorage.getItem(PENDING_CONTACT_KEY) ?? "null",
    );
    if (
      !stored ||
      typeof stored !== "object" ||
      !("contact" in stored) ||
      !("contactMasked" in stored)
    ) {
      return emptySession;
    }
    if (
      typeof stored.contact !== "string" ||
      typeof stored.contactMasked !== "string"
    )
      return emptySession;
    return {
      ...emptySession,
      contact: stored.contact,
      contactMasked: stored.contactMasked,
      resendAt:
        "resendAt" in stored && typeof stored.resendAt === "number"
          ? stored.resendAt
          : 0,
    };
  } catch {
    return emptySession;
  }
}

function verifiedState(result: SessionResponse): SessionState {
  const profile = result.profile;
  return {
    ...emptySession,
    contact: result.contact,
    contactMasked: result.contactMasked,
    verified: true,
    status: result.status,
    profile: profile ?? null,
    onboardingCompleted: Boolean(result.onboardingCompleted),
    existingDraft: result.existingDraft,
  };
}

interface SessionContextValue {
  session: SessionState;
  setPendingContact: (
    contact: string,
    contactMasked: string,
    cooldownSeconds?: number,
  ) => void;
  setVerifiedAccess: (payload: StatusCheckResult) => Path | undefined;
  markOnboardingCompleted: (displayName: string, avatarUrl?: string) => void;
  seedDemoAccess: (
    status?: AccessStatus,
    opts?: { onboardingCompleted?: boolean; contact?: string; masked?: string },
  ) => Promise<StatusCheckResult>;
  clearSession: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const { language } = useI18n();
  const { pathname, search, hash } = useLocation();
  const [destination, setDestination] = useState<{
    memberId: string;
    path: Path;
  } | null>(null);
  const [session, setSession] = useState(readPendingContact);
  const [restoreStatus, setRestoreStatus] = useState<
    "loading" | "ready" | "error" | "expired"
  >("loading");
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const ready = restoreStatus === "ready";
  const { contact, contactMasked, verified, resendAt } = session;

  useEffect(() => {
    return startPortalRead(
      authApi.readSession,
      (result) => {
        bindMemberEnrollment(result?.profile?.enrollmentId);
        if (result) setSession(verifiedState(result));
        setRestoreStatus("ready");
      },
      () => setRestoreStatus("error"),
    );
  }, [restoreAttempt]);

  useEffect(() => {
    if (!ready) return;
    if (!verified || session.status !== "approved") {
      clearChatRecovery();
      clearSupportRecovery();
    }
    try {
      if (!verified && contact) {
        sessionStorage.setItem(
          PENDING_CONTACT_KEY,
          JSON.stringify({ contact, contactMasked, resendAt }),
        );
      } else {
        sessionStorage.removeItem(PENDING_CONTACT_KEY);
      }
    } catch {
      // OTP entry remains usable in the current page with storage disabled.
    }
  }, [ready, contact, contactMasked, verified, resendAt, session.status]);

  useEffect(() => {
    const memberId = session.profile?.memberId;
    if (!ready || !verified || !memberId || session.status !== "approved")
      return;
    const changed = () => {
      const cohort = session.profile?.cohortLabel ?? "";
      toast.warning(enrollmentWarning(language, cohort), {
        id: "cohort-changed",
        duration: 9000,
      });
    };
    const expire = () => {
      bindMemberEnrollment(undefined);
      // Only retain a local route in memory, never the page contents or a form submission.
      setDestination(
        session.onboardingCompleted && !pathname.startsWith("/onboarding/")
          ? { memberId, path: { pathname, search, hash } }
          : null,
      );
      setSession(emptySession);
      clearChatRecovery();
      clearSupportRecovery();
      setRestoreStatus("expired");
    };
    window.addEventListener("c2t-session-expired", expire, { once: true });
    window.addEventListener("c2t-enrollment-changed", changed);
    return () => {
      window.removeEventListener("c2t-session-expired", expire);
      window.removeEventListener("c2t-enrollment-changed", changed);
    };
  }, [
    language,
    session.profile?.cohortLabel,
    ready,
    verified,
    session.profile?.memberId,
    session.status,
    session.onboardingCompleted,
    pathname,
    search,
    hash,
  ]);

  const setPendingContact = useCallback(
    (contact: string, contactMasked: string, cooldownSeconds = 0) => {
      setSession({
        ...emptySession,
        contact,
        contactMasked,
        resendAt: Date.now() + cooldownSeconds * 1000,
      });
    },
    [],
  );

  const setVerifiedAccess = useCallback(
    (payload: StatusCheckResult) => {
      bindMemberEnrollment(payload.profile?.enrollmentId);
      setDestination(null);
      setSession((previous) =>
        verifiedState({
          ...payload,
          contact: previous.contact,
          contactMasked: previous.contactMasked,
        }),
      );
      if (
        destination &&
        payload.status === "approved" &&
        payload.onboardingCompleted &&
        payload.profile?.memberId === destination.memberId
      )
        return destination.path;
    },
    [destination],
  );

  const markOnboardingCompleted = useCallback(
    (displayName: string, avatarUrl?: string) => {
      setSession((previous) => ({
        ...previous,
        profile: previous.profile
          ? {
              ...previous.profile,
              displayName,
              avatarUrl: avatarUrl ?? previous.profile.avatarUrl,
            }
          : null,
        onboardingCompleted: true,
        existingDraft: null,
      }));
    },
    [],
  );

  const seedDemoAccess = useCallback<SessionContextValue["seedDemoAccess"]>(
    async (status = "approved", opts) => {
      if (import.meta.env.MODE === "portal" || !isLocalDemo) {
        throw new Error("Demo access is unavailable");
      }
      const fallbackContact = {
        approved: "alex@demo.com",
        pending: "pending@demo",
        not_invited: "none@demo",
        suspended: "suspended@demo",
      };
      const pending = await authApi.requestOtp(
        opts?.contact ?? fallbackContact[status],
      );
      const result = await authApi.verifyOtp(pending.contact, "123456");
      if (!result.ok) throw new Error("Could not open the demo session");
      const details = {
        ...result,
        onboardingCompleted:
          opts?.onboardingCompleted ?? result.onboardingCompleted,
      };
      setSession(
        verifiedState({
          ...details,
          contact: pending.contact,
          contactMasked: pending.contactMasked,
        }),
      );
      return details;
    },
    [],
  );

  const clearSession = useCallback(async () => {
    await authApi.clearSession();
    bindMemberEnrollment(undefined);
    setDestination(null);
    setSession(emptySession);
  }, []);

  const value = useMemo<SessionContextValue>(
    () => ({
      session,
      setPendingContact,
      setVerifiedAccess,
      markOnboardingCompleted,
      seedDemoAccess,
      clearSession,
    }),
    [
      session,
      setPendingContact,
      setVerifiedAccess,
      markOnboardingCompleted,
      seedDemoAccess,
      clearSession,
    ],
  );

  return (
    <SessionContext.Provider value={value}>
      <AppearanceProvider
        memberId={
          ready && session.status === "approved"
            ? session.profile?.memberId
            : undefined
        }
      >
        {ready && children}
        {restoreStatus === "loading" && <PortalLoading checking />}
        {restoreStatus === "expired" && (
          <SessionScreen
            canResume={!!destination}
            reason="expired"
            onAction={() => {
              navigate("/login", { replace: true });
              setRestoreStatus("ready");
            }}
          />
        )}
        {restoreStatus === "error" && (
          <SessionScreen
            reason="error"
            onAction={() => {
              setRestoreStatus("loading");
              setRestoreAttempt((attempt) => attempt + 1);
            }}
          />
        )}
      </AppearanceProvider>
    </SessionContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
