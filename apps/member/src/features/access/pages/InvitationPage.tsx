import { api, Problem } from "@c2t/api-client/office";
import { contactLimits } from "@c2t/types/contact-details";
import { ArrowRight, KeyRound, Mail, Phone } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { enterInvitedCohort, invitation } from "@/api/officeSession";
import { PortalLoading } from "@/components/common/SessionScreen";
import { EntryInput } from "@/components/profile/EntryInput";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";
import { WelcomeLayout } from "../components/WelcomeLayout";
import { useCodeCooldown } from "../useCodeCooldown";

type Invitation = Awaited<ReturnType<typeof api.invitePreview>>;

export function InvitationPage() {
  const { language } = useI18n();
  const t = translateGuide(language);
  const { wait, setWait, countdown } = useCodeCooldown();
  const [attempt, setAttempt] = useState(0);
  const [preview, setPreview] = useState<Invitation>();
  const [error, setError] = useState<number | "phone" | null>(
    invitation === "" ? 410 : null,
  );
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [issued, setIssued] = useState(false);
  const [busy, setBusy] = useState(false);
  const phoneField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);
  const blocked = error === 403 || error === 409 || error === 410;
  const limited = error === 429 && wait > 0;

  useEffect(() => {
    if (!invitation) return;
    let active = true;
    api.invitePreview(invitation).then(
      (data) => {
        if (active) setPreview(data);
      },
      (e: unknown) => {
        if (!active) return;
        if (e instanceof Problem && e.status === 429)
          setWait(e.retryAfterSeconds ?? 60);
        setError(e instanceof Problem ? e.status : 503);
      },
    );
    return () => {
      active = false;
    };
  }, [attempt, setWait]);

  if (invitation && !preview && error == null) return <PortalLoading />;

  async function submit(verify: boolean) {
    if (!invitation || busy || blocked || limited || (!verify && wait)) return;
    const number = phone.trim().replace(/[ ()-]/g, "");
    if (phone.trim() && !/^(?:\d{10}|\+[1-9]\d{7,14})$/.test(number)) {
      setError("phone");
      phoneField.current?.focus();
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (verify) {
        const session = await api.acceptInvite(
          invitation,
          email.trim(),
          code,
          number || undefined,
        );
        setCode("");
        enterInvitedCohort(session);
        return;
      }
      const challenge = await api.inviteCode(invitation, email.trim());
      setWait(challenge.resendCooldownSeconds ?? 30);
      setIssued(true);
      setCode(
        import.meta.env.MODE !== "portal" || import.meta.env.C2T_LOCAL_PICKER
          ? (challenge.localCode ?? "")
          : "",
      );
      codeField.current?.focus();
    } catch (e) {
      const status = e instanceof Problem ? e.status : 503;
      if (e instanceof Problem && status === 429)
        setWait(e.retryAfterSeconds ?? 60);
      if (verify) {
        setCode("");
        codeField.current?.focus();
      }
      setError(status);
    }
    setBusy(false);
  }

  const heading =
    error === 410
      ? t("ลิงก์เชิญนี้ใช้ไม่ได้แล้ว", "Invitation unavailable", "邀请链接已失效")
      : blocked
        ? t(
            "ตรวจสอบบัญชีกับทีม C2T",
            "Check your account with C2T",
            "请联系 C2T 核实账号",
          )
        : !invitation
          ? t("เปิดบัญชีผู้เรียน", "Activate your account", "激活学员账号")
          : issued
            ? t("ยืนยันอีเมลของคุณ", "Verify your email", "验证您的邮箱")
            : t("ยินดีต้อนรับสู่ C2T", "Welcome to C2T", "欢迎加入 C2T");
  const alert =
    error === "phone"
      ? t(
          "กรอกเบอร์ 10 หลัก หรือใส่รหัสประเทศ เช่น +66 81 234 5678",
          "Enter 10 local digits or include a country code, e.g. +66 81 234 5678.",
          "请输入 10 位本地号码或含国家代码的号码，如 +66 81 234 5678。",
        )
      : error === 401
        ? t(
            "รหัสไม่ถูกต้องหรือหมดอายุ ลองใช้รหัสล่าสุดหรือขอรหัสใหม่",
            "That code is incorrect or expired. Try your latest code or request another.",
            "验证码错误或已过期，请输入最新验证码或重新获取。",
          )
        : error === 422
          ? t(
              "ตรวจสอบอีเมลให้ตรงกับคำเชิญ หากต้องการเปลี่ยนอีเมล โปรดติดต่อทีม C2T",
              "Use the email on this invitation. To change it, contact the C2T team.",
              "请输入邀请对应的邮箱。如需更换，请联系 C2T 团队。",
            )
          : limited
            ? t(
                "ลองหลายครั้งเกินไป กรุณารอสักครู่",
                "Too many attempts. Please wait.",
                "操作频繁，请稍后重试。",
              )
            : error !== null && error !== 429
              ? t(
                  "เชื่อมต่อระบบไม่ได้ กรุณาลองใหม่อีกครั้ง",
                  "We couldn’t connect. Please try again.",
                  "暂时无法连接，请重试。",
                )
              : null;
  const signIn = t(
    "มีบัญชีแล้ว เข้าสู่ระบบ",
    "Already a member? Sign in",
    "已有账号？登录",
  );

  return (
    <WelcomeLayout heading={heading}>
      <div className="grid gap-2">
        <h1>{heading}</h1>
        {preview && !blocked && (
          <p className="text-lg font-medium text-cuw-blue">
            {preview.cohortName}
          </p>
        )}
      </div>
      {blocked || !invitation ? (
        <p
          role={blocked ? "alert" : undefined}
          className="leading-relaxed text-cuw-secondary"
        >
          {error === 410
            ? t(
                "ลิงก์อาจหมดอายุ ถูกยกเลิก หรือใช้เปิดบัญชีไปแล้ว หากยังไม่เคยเข้าใช้ ให้ขอลิงก์ใหม่จากทีม C2T",
                "This link may have expired, been cancelled or already been used. If you haven’t activated your account, ask C2T for a new link.",
                "此链接可能已过期、被取消或已使用。若您尚未激活账号，请向 C2T 团队索取新链接。",
              )
            : blocked
              ? t(
                  "ข้อมูลบัญชีไม่ตรงกับคำเชิญ โปรดติดต่อทีม C2T เพื่อตรวจสอบก่อนลองอีกครั้ง",
                  "The invitation doesn’t match your account. Contact the C2T team for help.",
                  "邀请信息与账号不符，请联系 C2T 团队核实。",
                )
              : t(
                  "เปิดลิงก์เชิญส่วนตัวที่ทีม C2T ส่งให้หลังอนุมัติการสมัคร แล้วยืนยันอีเมลด้วยรหัส 6 หลัก หากยังไม่ได้รับลิงก์ โปรดติดต่อทีมหลักสูตร",
                  "Open the personal invitation link sent by C2T after your enrolment is approved. Verify your email with a six-digit code. If you haven’t received a link, contact the programme team.",
                  "报名获批后，打开 C2T 团队发送的专属邀请链接，再输入六位验证码验证邮箱。如果尚未收到链接，请联系课程团队。",
                )}
        </p>
      ) : !preview ? (
        <>
          {alert && <p role="alert">{alert}</p>}
          <Button
            size="lg"
            disabled={limited}
            onClick={() => {
              setError(null);
              setAttempt(attempt + 1);
            }}
          >
            {limited
              ? t(
                  `ลองใหม่ในอีก ${wait} วินาที`,
                  `Retry in ${wait}s`,
                  `${wait} 秒后重试`,
                )
              : t("ลองใหม่", "Retry", "重试")}
          </Button>
        </>
      ) : (
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            void submit(issued);
          }}
        >
          {issued ? (
            <>
              <p
                role="status"
                className="text-base leading-relaxed text-cuw-secondary"
              >
                {import.meta.env.MODE === "office"
                  ? t(
                      "ระบบกรอกรหัสจำลองให้แล้ว ไม่มีการส่งอีเมลไปยัง",
                      "A test code has been filled in. No email was sent to",
                      "系统已自动填写测试验证码，未发送邮件至",
                    )
                  : t(
                      "กรอกรหัสที่ส่งไปยัง",
                      "Enter the code we sent to",
                      "请输入发送至以下邮箱的验证码",
                    )}{" "}
                <strong className="text-cuw-navy">{email.trim()}</strong>
              </p>
              <Field>
                <FieldLabel htmlFor="invite-code">
                  {t("รหัสยืนยัน 6 หลัก", "6-digit code", "六位验证码")}
                </FieldLabel>
                <EntryInput
                  key="code"
                  icon={KeyRound}
                  id="invite-code"
                  ref={codeField}
                  type="password"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  aria-invalid={error === 401 || undefined}
                  aria-describedby={alert ? "invite-error" : undefined}
                  maxLength={6}
                  autoFocus
                  required
                  readOnly={busy}
                  value={code}
                  onChange={(e) => {
                    setCode(e.currentTarget.value.replace(/\D/g, ""));
                    if (!limited) setError(null);
                  }}
                />
              </Field>
            </>
          ) : (
            <>
              <Field>
                <FieldLabel htmlFor="invite-email">
                  {t("อีเมลที่ใช้เปิดบัญชี", "Invited email address", "受邀邮箱")}
                </FieldLabel>
                <EntryInput
                  key="email"
                  icon={Mail}
                  id="invite-email"
                  type="email"
                  autoComplete="email"
                  required
                  readOnly={busy}
                  autoCapitalize="none"
                  spellCheck={false}
                  maxLength={254}
                  aria-invalid={error === 422 || undefined}
                  aria-describedby={
                    error === 422 ? "invite-hint invite-error" : "invite-hint"
                  }
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.currentTarget.value);
                    if (!limited) setError(null);
                  }}
                />
                <p id="invite-hint" className="text-sm text-cuw-secondary">
                  {t("คำเชิญสำหรับ", "Invitation for", "邀请邮箱")}{" "}
                  <strong className="text-cuw-navy">{preview.emailHint}</strong>
                </p>
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-phone">
                  {t(
                    "เบอร์โทรศัพท์ (ไม่บังคับ)",
                    "Phone number (optional)",
                    "电话号码（选填）",
                  )}
                </FieldLabel>
                <EntryInput
                  icon={Phone}
                  id="invite-phone"
                  ref={phoneField}
                  type="tel"
                  autoComplete="tel"
                  readOnly={busy}
                  maxLength={contactLimits.phone}
                  placeholder="+66 81 234 5678"
                  value={phone}
                  aria-describedby={
                    error === "phone"
                      ? "invite-phone-note invite-error"
                      : "invite-phone-note"
                  }
                  aria-invalid={error === "phone" || undefined}
                  onChange={(e) => {
                    setPhone(e.currentTarget.value);
                    if (!limited) setError(null);
                  }}
                />
                <p
                  id="invite-phone-note"
                  className="text-sm text-cuw-secondary"
                >
                  {t(
                    "เก็บเบอร์ไว้ในโปรไฟล์ส่วนตัว ใช้อีเมลเพื่อเข้าสู่ระบบ",
                    "Saved privately in your profile. Sign in with your email.",
                    "号码仅保存到个人资料中，请使用邮箱登录。",
                  )}
                </p>
              </Field>
            </>
          )}
          {alert && (
            <p id="invite-error" role="alert" className="text-cuw-red-text">
              {alert}
            </p>
          )}
          <Button
            type="submit"
            size="lg"
            disabled={busy || limited || (!issued && wait > 0)}
          >
            {busy && <Spinner />}
            {!issued && wait > 0
              ? countdown
              : issued
                ? t("ยืนยันและเปิดบัญชี", "Verify and activate", "验证并激活账号")
                : t("รับรหัสยืนยันทางอีเมล", "Get email code", "获取邮箱验证码")}
            {!busy && !limited && <ArrowRight aria-hidden />}
          </Button>
          {issued ? (
            <div className="grid grid-cols-1 gap-1">
              <Button
                type="button"
                variant="outline"
                disabled={busy || wait > 0}
                onClick={() => void submit(false)}
              >
                {wait
                  ? countdown
                  : t("ขอรหัสใหม่", "Resend code", "重新发送验证码")}
              </Button>
              <Button
                type="button"
                variant="link"
                disabled={busy}
                onClick={() => {
                  setIssued(false);
                  setCode("");
                  if (!limited) setError(null);
                }}
              >
                {t("แก้ไขข้อมูล", "Edit details", "修改信息")}
              </Button>
            </div>
          ) : (
            <p className="text-center text-sm leading-relaxed text-cuw-secondary">
              {t(
                "หากต้องการเปลี่ยนอีเมล กรุณาติดต่อทีม C2T",
                "To use a different email, contact the C2T team.",
                "如需更换邮箱，请联系 C2T 团队。",
              )}
            </p>
          )}
        </form>
      )}
      {!busy && (!issued || blocked) && (
        <Button
          asChild
          variant={preview && !blocked ? "link" : "outline"}
          size="lg"
        >
          <a
            href={
              import.meta.env.MODE === "office"
                ? "/login?method=email"
                : "/login"
            }
          >
            {signIn}
          </a>
        </Button>
      )}
    </WelcomeLayout>
  );
}
