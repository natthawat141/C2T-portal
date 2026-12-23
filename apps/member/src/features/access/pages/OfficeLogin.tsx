import { api } from "@c2t/api-client/office";
import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import type { AccessProfile } from "@c2t/types/office";
import { useSession } from "@/state/session";
import { PortalLoading } from "@/components/common/SessionScreen";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";

export default function OfficeLogin() {
  const { session } = useSession();
  const [choices, setChoices] = useState<AccessProfile[]>();
  const { language } = useI18n();
  const t = translateGuide(language);
  useEffect(() => {
    if (session.verified) return;
    api
      .accounts()
      .then((accounts) =>
        setChoices(
          accounts.filter((a) => a.role === "M" && /^c\d+-e\d+$/.test(a.id)),
        ),
      )
      .catch(() => setChoices([]));
  }, [session.verified]);
  if (session.verified) return <Navigate to="/home" replace />;
  if (!choices) return <PortalLoading />;
  return (
    <main className="mx-auto max-w-sm px-5 pt-14 text-cuw-navy">
      <h1 className="text-2xl font-semibold">
        {t("เลือกสมาชิกสาธิต", "Select a demo member", "选择演示会员")}
      </h1>
      <div className="mt-5 divide-y divide-slate-200">
        {choices.map((x) => (
          <a
            className="flex items-center justify-between py-4"
            key={x.id}
            href={"/home?as=" + encodeURIComponent(x.id)}
          >
            <strong>{x.name}</strong>
            <span className="text-sm text-slate-600">{x.id}</span>
          </a>
        ))}
        {!choices.length && (
          <p role="alert">
            {t(
              "โหลดบัญชีไม่ได้ กรุณาลองใหม่",
              "Unable to load accounts. Retry.",
              "无法加载账号，请重试。",
            )}
          </p>
        )}
      </div>
    </main>
  );
}
