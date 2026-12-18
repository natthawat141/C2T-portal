import { useNavigate } from "react-router";
import { AdaptivePortalLayout } from "@/components/layout/AdaptivePortalLayout";
import { DataPurposeContent } from "@/components/pickers/DataPurposeContent";
import { useI18n } from "@/i18n";

export default function DataPurposePage() {
  const { t } = useI18n();
  const navigate = useNavigate();

  return (
    <AdaptivePortalLayout
      variant="onboarding"
      navTitle={t.dataPurpose.navTitle}
      onBack={() => navigate("/onboarding/privacy")}
    >
      <h2 className="m-0 text-[24px] leading-[34px] font-semibold text-cuw-navy">
        {t.dataPurpose.title}
      </h2>
      <DataPurposeContent onClose={() => navigate("/onboarding/privacy")} />
    </AdaptivePortalLayout>
  );
}
