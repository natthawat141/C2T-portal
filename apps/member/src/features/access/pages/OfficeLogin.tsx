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
    if (session.verified || import.meta.env.MODE === "portal") return;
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
  if (import.meta.env.MODE === "portal") return <MemberSignIn />;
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

function MemberSignIn() {
  const { language } = useI18n(),
    t = translateGuide(language);
  const [contact, setContact] = useState(""),
    [code, setCode] = useState(""),
    [issued, setIssued] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <main className="mx-auto max-w-sm px-5 pt-14 text-cuw-navy">
      <h1 className="text-2xl font-semibold">
        {t("เข้าสู่ระบบสมาชิก", "Member sign in", "会员登录")}
      </h1>
      <form
        className="mt-6 grid gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            if (!issued) {
              const challenge = await api.requestCode("member", contact.trim());
              setCode(challenge.localCode ?? "");
              setIssued(true);
            } else {
              await api.verifyCode("member", contact.trim(), code);
              location.replace("/home");
            }
          } catch {
            setError(
              t(
                "โปรดตรวจอีเมลและรหัส หรือรอ 30 วินาทีก่อนขอใหม่",
                "Check your email and code, or wait 30 seconds to retry.",
                "请核对邮箱和验证码，或等待30秒重试。",
              ),
            );
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          {t("อีเมลที่ลงทะเบียน", "Registered email", "注册邮箱")}
          <input
            className="mt-2 w-full rounded-lg border border-cuw-line p-3"
            required
            readOnly={issued}
            type="email"
            autoComplete="email"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
          />
        </label>
        {issued && (
          <label>
            {t("รหัสยืนยัน 6 หลัก", "6-digit code", "六位验证码")}
            <input
              className="mt-2 w-full rounded-lg border border-cuw-line p-3"
              type="password"
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.target.value)}
            />
          </label>
        )}
        {error && <p role="alert">{error}</p>}
        <button
          className="rounded-lg bg-cuw-navy p-3 text-white"
          type="submit"
          disabled={busy}
        >
          {issued
            ? t("เข้าสู่ระบบ", "Sign in", "登录")
            : t("ขอรหัสยืนยัน", "Request code", "获取验证码")}
        </button>
        {issued && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setIssued(false);
              setCode("");
            }}
          >
            {t(
              "เปลี่ยนอีเมลหรือขอรหัสใหม่",
              "Change email or request another code",
              "更换邮箱或重新获取验证码",
            )}
          </button>
        )}
      </form>
    </main>
  );
}
