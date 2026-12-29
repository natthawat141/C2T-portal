import { api, Problem, type LoginConfig } from "@c2t/api-client/office";
import { useEffect, useState } from "react";
import { Navigate, useLocation } from "react-router";
import type { AccessProfile } from "@c2t/types/office";
import { enterInvitedCohort } from "@/api/officeSession";
import { useSession } from "@/state/session";
import { PortalLoading } from "@/components/common/SessionScreen";
import { useI18n } from "@/i18n";
import { Fingerprint, KeyRound, Mail, Smartphone } from "lucide-react";
import { WelcomeLayout } from "../components/WelcomeLayout";
import { InvitationPage } from "./InvitationPage";
import { useCodeCooldown } from "../useCodeCooldown";
import { EntryInput } from "@/components/profile/EntryInput";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Switch } from "@/components/ui/switch";
import { Spinner } from "@/components/ui/spinner";
import {
  passkeysSupported,
  registerPasskey,
  signInWithPasskey,
} from "../passkeys";
import { translateGuide } from "@/i18n/guide";

export default function OfficeLogin() {
  const { session } = useSession();
  const { pathname, search } = useLocation();
  const welcome = pathname === "/welcome";
  const emailSignIn =
    import.meta.env.MODE === "office" &&
    new URLSearchParams(search).get("method") === "email";
  const [choices, setChoices] = useState<AccessProfile[]>();
  const { language } = useI18n();
  const t = translateGuide(language);
  useEffect(() => {
    if (
      welcome ||
      emailSignIn ||
      session.verified ||
      import.meta.env.MODE === "portal"
    )
      return;
    api
      .accounts()
      .then((accounts) =>
        setChoices(
          accounts.filter((a) => a.role === "M" && /^c\d+-e\d+$/.test(a.id)),
        ),
      )
      .catch(() => setChoices([]));
  }, [session.verified, welcome, emailSignIn]);
  if (welcome) return <InvitationPage />;
  if (session.verified) return <Navigate to="/home" replace />;
  if (import.meta.env.MODE === "portal" || emailSignIn) return <MemberSignIn />;
  if (!choices) return <PortalLoading />;
  return (
    <main className="mx-auto max-w-sm px-5 pt-14 text-cuw-navy">
      <h1 className="text-2xl font-semibold">
        {t("เลือกสมาชิกสาธิต", "Select a demo member", "选择演示会员")}
      </h1>
      <Button asChild size="lg" className="mt-5 w-full">
        <a href="/login?method=email">
          <Mail aria-hidden />
          {t("เข้าสู่ระบบด้วยอีเมล", "Sign in with email", "使用邮箱登录")}
        </a>
      </Button>
      <p className="mt-2 text-sm leading-relaxed text-cuw-secondary">
        {t(
          "สำหรับผู้ที่เปิดบัญชีจากลิงก์เชิญแล้ว ระบบจะกรอกรหัสจำลองให้",
          "For accounts activated by invitation. A test code will be filled in automatically.",
          "仅供通过邀请激活的账号使用，系统将自动填写测试验证码。",
        )}
      </p>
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
  const { language } = useI18n();
  const t = translateGuide(language);
  const [config, setConfig] = useState<LoginConfig | null>();
  const [retry, setRetry] = useState(0);
  const [contact, setContact] = useState("");
  const [sms, setSms] = useState(false);
  const [issued, setIssued] = useState(false);
  const [code, setCode] = useState("");
  const { wait, setWait, countdown } = useCodeCooldown();
  const [savePasskey, setSavePasskey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(() =>
    new URLSearchParams(location.search).has("authError")
      ? t(
          "เข้าด้วยบัญชีนี้ไม่ได้ ลองใหม่หรือขอรหัสทางอีเมล",
          "Sign-in failed. Try again or request an email code.",
          "登录失败，请重试或通过邮箱获取验证码。",
        )
      : "",
  );

  useEffect(() => {
    let active = true;
    api
      .authConfig()
      .then((settings) => {
        if (active)
          setConfig(
            settings.review === (import.meta.env.MODE === "office")
              ? settings
              : null,
          );
      })
      .catch(() => {
        if (active) setConfig(null);
      });
    return () => {
      active = false;
    };
  }, [retry]);

  const passkey = !!config?.managed && !!config.passkey && passkeysSupported();
  const smsAvailable = config?.managed && config.sms;
  const providers = (["google", "apple"] as const).filter(
    (provider) => config?.managed && config[provider],
  );
  const heading = issued
    ? t("กรอกรหัสยืนยัน", "Enter your code", "输入验证码")
    : t("เข้าสู่ระบบสมาชิก", "Member sign in", "会员登录");
  const detail = issued
    ? t(
        "หากบัญชีนี้มีสิทธิ์เข้าใช้งาน คุณจะได้รับรหัสที่",
        "If your account has access, a code will be sent to",
        "如果您的账号已获授权，验证码将发送至",
      )
    : sms
      ? t(
          "ใช้เบอร์ที่ลงทะเบียนไว้ พร้อมรหัสประเทศ",
          "Use your registered number with its country code.",
          "请输入已登记的手机号和国家代码。",
        )
      : t(
          "รับรหัสยืนยันทางอีเมลที่คุณใช้เปิดบัญชี C2T",
          "Get a code at the email address you used to activate your C2T account.",
          "请使用激活 C2T 账号时的邮箱获取验证码。",
        );
  function restart(changeChannel = false) {
    setError("");
    setIssued(false);
    setCode("");
    setWait(0);
    setSavePasskey(false);
    if (changeChannel) {
      setContact("");
      setSms(!sms);
    }
  }

  async function perform(
    action: "request" | "verify" | "passkey" | "google" | "apple",
  ) {
    if (!config || busy || (action === "request" && wait)) return;
    setBusy(true);
    setError("");
    try {
      if (action === "request") {
        const challenge = await api.requestCode("member", contact.trim());
        setWait(
          challenge.resendCooldownSeconds ?? config.cooldownSeconds ?? 30,
        );
        setCode(
          import.meta.env.MODE === "office" || import.meta.env.C2T_LOCAL_PICKER
            ? (challenge.localCode ?? "")
            : "",
        );
        setIssued(true);
      } else if (action === "verify") {
        const result = await api.verifyCode(
          "member",
          contact.trim(),
          code,
          passkey && savePasskey,
        );
        setCode("");
        if ("registerPasskey" in result) {
          if (!passkey || !savePasskey)
            throw new Error("Unexpected registration");
          await registerPasskey(result.options);
        } else if (!("contexts" in result)) {
          throw new Error("Unexpected sign-in response");
        } else if (result.setupProfile) {
          enterInvitedCohort(result);
          return;
        }
        location.replace("/home");
      } else if (action === "passkey") {
        await signInWithPasskey();
        location.replace("/home");
      } else {
        const { url } = await api.beginOAuth(action);
        const redirect = new URL(url);
        if (
          redirect.protocol !== "https:" ||
          redirect.username ||
          redirect.password
        )
          throw new Error("Invalid provider URL");
        location.assign(redirect.href);
      }
    } catch (reason) {
      if (reason instanceof Problem && reason.status === 429) {
        setWait(reason.retryAfterSeconds ?? config.cooldownSeconds ?? 60);
        setError(
          t(
            "ลองหลายครั้งเกินไป โปรดรอสักครู่แล้วลองใหม่",
            "Too many attempts. Wait a moment and try again.",
            "操作频繁，请稍后重试。",
          ),
        );
      } else if (action === "passkey") {
        setError(
          t(
            "ยังไม่ได้เข้าสู่ระบบ ลองใช้พาสคีย์อีกครั้งหรือขอรหัสยืนยัน",
            "Sign-in was not completed. Retry your passkey or request a code.",
            "尚未登录。请重试通行密钥或获取验证码。",
          ),
        );
      } else if (
        reason instanceof Problem &&
        reason.status > 0 &&
        reason.status < 500
      ) {
        setCode("");
        setError(
          t(
            "ตรวจข้อมูลและรหัสล่าสุด หากยังเข้าไม่ได้ กรุณาติดต่อทีมดูแล",
            "Check your details and latest code. If this continues, contact the team.",
            "请核对账号和最新验证码。若仍无法登录，请联系工作人员。",
          ),
        );
      } else {
        setError(
          t(
            "เชื่อมต่อระบบยืนยันตัวตนไม่ได้ โปรดลองอีกครั้ง",
            "Sign-in unavailable. Please try again.",
            "暂时无法登录，请重试。",
          ),
        );
      }
    } finally {
      setBusy(false);
    }
  }

  if (config === undefined) return <PortalLoading />;
  return (
    <WelcomeLayout heading={heading}>
      <div className="c2t-login-intro flex flex-col gap-2">
        <h1>{heading}</h1>
        {config && (
          <p
            role="status"
            className="text-base leading-relaxed text-cuw-secondary"
          >
            {import.meta.env.MODE === "office"
              ? t(
                  "ใช้อีเมลที่เปิดบัญชีผ่านลิงก์เชิญ ระบบจะกรอกรหัสจำลองให้โดยไม่ส่งอีเมล",
                  "Use the email you activated by invitation. A test code is filled in automatically. No email is sent.",
                  "请输入通过邀请激活账号时使用的邮箱。系统会自动填写测试验证码，不会发送邮件。",
                )
              : detail}
            {issued && import.meta.env.MODE !== "office" && (
              <>
                {" "}
                <strong className="[overflow-wrap:anywhere] text-cuw-navy">
                  {contact.trim()}
                </strong>
                <br />
                {t(
                  "ใช้รหัสล่าสุดภายใน 5 นาที",
                  "Use the latest code within 5 minutes.",
                  "请在 5 分钟内输入最新验证码。",
                )}
              </>
            )}
          </p>
        )}
      </div>
      {!config ? (
        <div className="mt-6 grid gap-3">
          <p role="alert">
            {t(
              "โหลดช่องทางเข้าสู่ระบบไม่ได้",
              "Couldn't load sign-in options.",
              "无法加载登录方式。",
            )}
          </p>
          <Button
            type="button"
            onClick={() => {
              setConfig(undefined);
              setRetry((n) => n + 1);
            }}
          >
            {t("ลองใหม่", "Retry", "重试")}
          </Button>
        </div>
      ) : (
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void perform(issued ? "verify" : "request");
          }}
        >
          {issued ? (
            <Field>
              <FieldLabel htmlFor="member-otp">
                {t("รหัสยืนยัน 6 หลัก", "6-digit code", "六位验证码")}
              </FieldLabel>
              <EntryInput
                key="code"
                id="member-otp"
                icon={KeyRound}
                type="password"
                autoFocus
                required
                readOnly={busy}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                value={code}
                onChange={(e) =>
                  setCode(e.currentTarget.value.replace(/\D/g, ""))
                }
              />
            </Field>
          ) : (
            <Field>
              <FieldLabel htmlFor="member-login">
                {sms
                  ? t("เบอร์โทรศัพท์", "Phone number", "手机号")
                  : t("อีเมลเข้าสู่ระบบ", "Sign-in email", "登录邮箱")}
              </FieldLabel>
              <EntryInput
                key={sms ? "phone" : "email"}
                id="member-login"
                icon={sms ? Smartphone : Mail}
                type={sms ? "tel" : "email"}
                placeholder={sms ? "+66…" : "name@example.com"}
                required
                readOnly={busy}
                maxLength={sms ? 16 : 254}
                pattern={sms ? String.raw`\+[1-9][0-9]{7,14}` : undefined}
                autoCapitalize="none"
                spellCheck={false}
                autoComplete={sms ? "tel" : "email"}
                value={contact}
                onChange={(e) => {
                  setContact(e.currentTarget.value);
                  setError("");
                }}
              />
            </Field>
          )}
          {issued && passkey && (
            <div className="flex items-center justify-between gap-3">
              <label className="text-base text-cuw-navy" htmlFor="save-passkey">
                {t(
                  "สร้างพาสคีย์บนอุปกรณ์นี้",
                  "Create a passkey on this device",
                  "在此设备上创建通行密钥",
                )}
              </label>
              <Switch
                id="save-passkey"
                disabled={busy}
                checked={savePasskey}
                onCheckedChange={setSavePasskey}
              />
            </div>
          )}
          {error && (
            <p className="text-[var(--status-danger-text)]" role="alert">
              {error}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={busy || (!issued && wait > 0)}
          >
            {busy && <Spinner />}
            {issued
              ? t("เข้าสู่ระบบ", "Sign in", "登录")
              : wait
                ? countdown
                : t("ขอรหัสยืนยัน", "Request code", "获取验证码")}
          </Button>
          {issued ? (
            <div className="grid gap-1">
              <Button
                type="button"
                variant="outline"
                disabled={busy || wait > 0}
                onClick={() => void perform("request")}
              >
                {wait
                  ? countdown
                  : t("ขอรหัสใหม่", "Resend code", "重新发送验证码")}
              </Button>
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() => restart()}
              >
                {sms
                  ? t("เปลี่ยนเบอร์โทรศัพท์", "Change number", "更换手机号")
                  : t("เปลี่ยนอีเมล", "Change email", "更换邮箱")}
              </Button>
            </div>
          ) : (
            <>
              {smsAvailable && (
                <Button
                  type="button"
                  variant="link"
                  disabled={busy}
                  onClick={() => restart(true)}
                >
                  {sms
                    ? t("ใช้รหัสทางอีเมล", "Use an email code", "改用邮箱验证码")
                    : t("ใช้รหัสทาง SMS", "Use an SMS code", "改用短信验证码")}
                </Button>
              )}
              {(passkey || providers.length > 0) && (
                <div className="grid gap-3 border-t border-cuw-line pt-5">
                  {passkey && (
                    <Button
                      type="button"
                      variant="outline"
                      disabled={busy}
                      onClick={() => void perform("passkey")}
                    >
                      <Fingerprint aria-hidden />{" "}
                      {t("ใช้พาสคีย์", "Use a passkey", "使用通行密钥")}
                    </Button>
                  )}
                  {providers.map((provider) => {
                    const name = provider === "google" ? "Google" : "Apple";
                    return (
                      <Button
                        key={provider}
                        type="button"
                        variant="outline"
                        disabled={busy}
                        onClick={() => void perform(provider)}
                      >
                        {t(
                          `เข้าสู่ระบบด้วย ${name}`,
                          `Sign in with ${name}`,
                          `使用 ${name} 登录`,
                        )}
                      </Button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </form>
      )}
      {import.meta.env.MODE === "office" ? (
        <Button variant="link" asChild>
          <a href="/login">
            {t(
              "กลับไปเลือกสมาชิกสาธิต",
              "Back to demo members",
              "返回演示会员列表",
            )}
          </a>
        </Button>
      ) : (
        !issued && (
          <a
            className="inline-flex min-h-11 items-center justify-center gap-1.5 border-t border-cuw-line pt-4 text-center font-medium text-cuw-blue hover:underline"
            href="/welcome"
          >
            {t(
              "ผู้เรียนใหม่ · เปิดบัญชีด้วยลิงก์เชิญ",
              "New here? Activate with an invitation",
              "新学员？使用邀请链接激活账号",
            )}
          </a>
        )
      )}
    </WelcomeLayout>
  );
}
