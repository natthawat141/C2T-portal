import { useContext, useState } from "react";
import { Navigate, useNavigate } from "react-router";
import { ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { authApi, onboardingApi } from "@/api";
import { SelectThemeContext } from "@/appearance/useAppearance";
import { Button } from "@/components/ui/button";
import { PreferenceScreen, useOnboarding } from "@/features/onboarding/public";
import { useI18n } from "@/i18n";
import { ThemeContext } from "@/shared/ui/appearance";
import { useSession } from "@/state/session";

const labels = {
  en: {
    title: "Explore C2T",
    hint: "Use sample data only. Refreshing resets the demo.",
    home: "Open member home",
    setup: "Try first-time setup",
    change: "Change language and theme",
  },
  th: {
    title: "ทดลองใช้ C2T",
    hint: "ใช้ข้อมูลตัวอย่างเท่านั้น ข้อมูลจะเริ่มใหม่เมื่อรีเฟรชหน้าเว็บ",
    home: "เปิดหน้าหลักตัวอย่าง",
    setup: "ลองตั้งค่าโปรไฟล์ครั้งแรก",
    change: "เปลี่ยนภาษาและธีม",
  },
  zh: {
    title: "体验 C2T",
    hint: "请仅使用示例数据。刷新页面会重置演示数据。",
    home: "查看会员首页",
    setup: "体验首次设置",
    change: "更改语言和主题",
  },
};

export default function PreviewEntry() {
  const { t, language } = useI18n();
  const { setPendingContact, setVerifiedAccess } = useSession();
  const { draft } = useOnboarding();
  const theme = useContext(ThemeContext);
  const controls = useContext(SelectThemeContext);
  const navigate = useNavigate();
  const [opening, setOpening] = useState(false);
  const copy = labels[language];

  // Returning visitors to the previous preview chose only a language.
  if (!controls?.hasSelection)
    return <Navigate to={"/login/language?themeFor=" + language} replace />;

  async function enter(firstVisit: boolean) {
    if (import.meta.env.MODE !== "worker-preview" || opening) return;
    setOpening(true);
    try {
      const pending = await authApi.requestOtp(
        firstVisit ? "new@c2t.test" : "alex@c2t.test",
      );
      setPendingContact(pending.contact, pending.contactMasked);
      if (firstVisit) {
        navigate("/verify");
        return;
      }
      const access = await authApi.verifyOtp(pending.contact, "123456");
      if (!access.ok) throw new Error("Sample account unavailable");
      if (!access.onboardingCompleted) {
        const profile = await onboardingApi.saveOnboarding({
          ...draft,
          preferredLanguage: language,
          displayName: "Alex Chen",
        });
        if (!profile.ok) throw new Error("Sample profile unavailable");
      }
      setVerifiedAccess({ ...access, onboardingCompleted: true });
      navigate("/home", { replace: true });
    } catch {
      toast.error(t.common.requestError);
    } finally {
      setOpening(false);
    }
  }

  return (
    <PreferenceScreen language={language} theme={theme} title={copy.title}>
      <div className="first-themes flex flex-col gap-3">
        <p className="mb-3 text-base text-cuw-secondary">{copy.hint}</p>
        <Button size="lg" disabled={opening} onClick={() => enter(false)}>
          {copy.home}
          <ArrowRight aria-hidden />
        </Button>
        <Button
          size="lg"
          variant="outline"
          disabled={opening}
          onClick={() => enter(true)}
        >
          {copy.setup}
        </Button>
        <Button
          variant="link"
          disabled={opening}
          onClick={() => navigate("/login/language")}
        >
          {copy.change}
        </Button>
      </div>
    </PreferenceScreen>
  );
}
