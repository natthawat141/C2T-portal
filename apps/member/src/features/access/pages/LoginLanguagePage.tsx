import { useNavigate } from "react-router";
import { useSession } from "@/state/session";
import { PreferencesPage } from "@/features/onboarding/public";

export default function LoginLanguagePage() {
  const navigate = useNavigate();
  const { session } = useSession();
  const target =
    session.status === "approved"
      ? session.onboardingCompleted
        ? "/account"
        : "/welcome"
      : "/login";
  return <PreferencesPage onDone={() => navigate(target, { replace: true })} />;
}
