import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "@/features/onboarding/public";
import { LoginHelpContent } from "../components/LoginHelpContent";
import { useI18n } from "@/i18n";

export default function LoginHelpPage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <AdaptivePortalLayout
      variant="access"
      navTitle={t.loginHelp.navTitle}
      onBack={() => navigate(-1)}
    >
      <LoginHelpContent onClose={() => navigate("/login")} />
    </AdaptivePortalLayout>
  );
}
