import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { LoginHelpContent } from "@/components/pickers/LoginHelpContent";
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
