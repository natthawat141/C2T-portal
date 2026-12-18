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
import { isLocalDemo } from "@/api/portal";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";

const PENDING_CONTACT_KEY = "cuw.pending-contact.v1";

interface SessionState {
  contact: string;
  contactMasked: string;
  verified: boolean;
  status: AccessStatus | null;
  profile: MemberProfile | null;
  onboardingCompleted: boolean;
  existingDraft: StatusCheckResult["existingDraft"];
}

const emptySession: SessionState = {
  contact: "",
  contactMasked: "",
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
  setPendingContact: (contact: string, contactMasked: string) => void;
  setVerifiedAccess: (payload: StatusCheckResult) => void;
  markOnboardingCompleted: (displayName: string, avatarUrl?: string) => void;
  seedDemoAccess: (
    status?: AccessStatus,
    opts?: { onboardingCompleted?: boolean; contact?: string; masked?: string },
  ) => Promise<StatusCheckResult>;
  clearSession: () => Promise<void>;
}

const SessionContext = createContext<SessionContextValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const [session, setSession] = useState(readPendingContact);
  const [restoreStatus, setRestoreStatus] = useState<
    "loading" | "ready" | "error"
  >("loading");
  const [restoreAttempt, setRestoreAttempt] = useState(0);
  const ready = restoreStatus === "ready";
  const { contact, contactMasked, verified } = session;

  useEffect(() => {
    const controller = new AbortController();
    void authApi
      .readSession(controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        if (result) setSession(verifiedState(result));
        setRestoreStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setRestoreStatus("error");
      });
    return () => controller.abort();
  }, [restoreAttempt]);

  useEffect(() => {
    if (!ready) return;
    try {
      if (!verified && contact) {
        sessionStorage.setItem(
          PENDING_CONTACT_KEY,
          JSON.stringify({ contact, contactMasked }),
        );
      } else {
        sessionStorage.removeItem(PENDING_CONTACT_KEY);
      }
    } catch {
      // OTP entry remains usable in the current page with storage disabled.
    }
  }, [ready, contact, contactMasked, verified]);

  const setPendingContact = useCallback(
    (contact: string, contactMasked: string) => {
      setSession({ ...emptySession, contact, contactMasked });
    },
    [],
  );

  const setVerifiedAccess = useCallback((payload: StatusCheckResult) => {
    setSession((previous) =>
      verifiedState({
        ...payload,
        contact: previous.contact,
        contactMasked: previous.contactMasked,
      }),
    );
  }, []);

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
      if (!isLocalDemo) {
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
      {ready && children}
      {restoreStatus === "loading" && (
        <div className="grid min-h-dvh place-items-center">
          <Spinner />
        </div>
      )}
      {restoreStatus === "error" && (
        <main className="grid min-h-dvh place-items-center p-6">
          <div className="flex max-w-sm flex-col items-center gap-4 text-center">
            <p role="alert">{t.common.requestError}</p>
            <Button
              onClick={() => {
                setRestoreStatus("loading");
                setRestoreAttempt((attempt) => attempt + 1);
              }}
            >
              {t.common.retry}
            </Button>
          </div>
        </main>
      )}
    </SessionContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used within SessionProvider");
  return ctx;
}
