import { useEffect, useState } from "react";
import { Button, Stack, TextInput } from "@mantine/core";
import { KeyRound, Mail, ShieldCheck } from "lucide-react";
import type { LoginConfig, StaffChallenge } from "@c2t/api-client/office";
import { Disclosure } from "@/components/ui/Disclosure";
import { api, Problem } from "../services/http";
import { AppearanceButton } from "./AppearanceButton";
import { LocalRoles } from "./LocalRoles";

function Enrollment({
  enrollment,
}: {
  enrollment: NonNullable<StaffChallenge["enrollment"]>;
}) {
  return (
    <Stack gap="xs">
      {enrollment.qrCode.startsWith("data:image/svg+xml") && (
        <img
          className="totp-enrollment"
          width={172}
          height={172}
          alt="คิวอาร์โค้ดสำหรับตั้งค่าแอปยืนยันตัวตน"
          src={enrollment.qrCode}
        />
      )}
      <Disclosure summary="สแกนไม่ได้ ใช้คีย์ตั้งค่าแทน">
        <span>
          เพิ่มบัญชีใหม่ในแอปยืนยันตัวตน เลือกแบบกำหนดเวลา แล้วใส่คีย์นี้ เก็บคีย์ไว้เป็นความลับ
        </span>
        <code className="totp-key">{enrollment.secret}</code>
      </Disclosure>
    </Stack>
  );
}

type Props = {
  config?: LoginConfig;
  error: string;
  retry: () => void;
};

export function PortalSignIn({ config, error: startupError, retry }: Props) {
  const [contact, setContact] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"contact" | "email" | StaffChallenge>(
    "contact",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [wait, setWait] = useState(0);
  const mfa = typeof step === "object";
  const setup = mfa && step.enrollment;
  const title = setup
    ? "ตั้งค่าการยืนยันสองขั้นตอน"
    : mfa
      ? "ยืนยันด้วยแอป"
      : step === "email"
        ? "ตรวจอีเมลของคุณ"
        : "เข้าสู่ระบบเจ้าหน้าที่";
  const prompt = setup
    ? "สแกนคิวอาร์โค้ดด้วยแอปยืนยันตัวตน แล้วกรอกรหัสที่แอปแสดง"
    : mfa
      ? "เปิดแอปยืนยันตัวตนแล้วกรอกรหัสของบัญชี C2T"
      : step === "email"
        ? "หากบัญชีนี้มีสิทธิ์เข้าใช้งาน คุณจะได้รับรหัสที่ " +
          contact.trim() +
          " ใช้รหัสล่าสุดภายใน 5 นาที"
        : config?.managed
          ? "ใช้อีเมลที่ได้รับสิทธิ์และแอปยืนยันตัวตน"
          : "";
  useEffect(() => {
    if (!wait) return;
    const timeout = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timeout);
  }, [wait]);
  useEffect(() => {
    if (!mfa) return;
    const timeout = setTimeout(() => {
      setCode("");
      setStep("contact");
      setError("หมดเวลายืนยัน โปรดขอรหัสทางอีเมลอีกครั้ง");
    }, 300000);
    return () => clearTimeout(timeout);
  }, [mfa]);

  async function submit(resend = false) {
    if (busy || !config || ((resend || step === "contact") && wait > 0)) return;
    setBusy(true);
    setError("");
    try {
      if (step === "contact" || resend) {
        const result = await api.requestCode("admin", contact.trim());
        setWait(result.resendCooldownSeconds ?? config.cooldownSeconds ?? 30);
        setCode(
          import.meta.env.C2T_LOCAL_PICKER ? (result.localCode ?? "") : "",
        );
        setStep("email");
      } else if (step === "email") {
        const result = await api.verifyCode("admin", contact.trim(), code);
        setCode("");
        if ("mfaRequired" in result) {
          setStep(result);
        } else if ("contexts" in result && !config.managed) {
          retry();
        } else {
          throw new Error("Unexpected login result");
        }
      } else {
        await api.verifyMfa(code);
        setCode("");
        setStep("contact");
        retry();
      }
    } catch (reason) {
      setCode("");
      if (reason instanceof Problem && reason.status === 429) {
        setWait(reason.retryAfterSeconds ?? config.cooldownSeconds ?? 60);
        setError("ลองหลายครั้งเกินไป โปรดรอสักครู่แล้วลองใหม่");
      } else if (
        !(reason instanceof Problem) ||
        !reason.status ||
        reason.status >= 500
      ) {
        setError("เชื่อมต่อระบบยืนยันตัวตนไม่ได้ กรุณาลองอีกครั้ง");
      } else {
        setError(
          mfa
            ? "ตรวจรหัสล่าสุดในแอปแล้วลองอีกครั้ง หากเปลี่ยนโทรศัพท์ โปรดติดต่อผู้ดูแล"
            : "ตรวจอีเมลและรหัสล่าสุดอีกครั้ง หากยังเข้าไม่ได้ กรุณาติดต่อผู้ดูแล",
        );
      }
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    setStep("contact");
    setCode("");
    setWait(0);
    setError("");
  }
  return (
    <main className="login">
      <form
        className="signin portal-signin"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Stack gap="md">
          <div className="sign-title">
            <span className="product-mark" aria-hidden>
              C<span>2</span>T
            </span>
            <h1>{title}</h1>
            <span className="space" />
            <AppearanceButton />
          </div>
          {!config ? (
            <>
              <div role="alert" className="error">
                เชื่อมต่อระบบยืนยันตัวตนไม่ได้
              </div>
              <Button type="button" onClick={retry}>
                ลองใหม่
              </Button>
            </>
          ) : (
            <>
              {prompt && <p role="status">{prompt}</p>}
              {import.meta.env.C2T_LOCAL_PICKER && step === "contact" && (
                <LocalRoles login busy={busy} />
              )}
              {setup && <Enrollment enrollment={setup} />}
              {step === "contact" ? (
                <TextInput
                  key="contact"
                  required
                  label="อีเมลเจ้าหน้าที่"
                  size="md"
                  autoComplete="email"
                  type="email"
                  maxLength={254}
                  placeholder="name@example.com"
                  leftSection={<Mail size={18} />}
                  disabled={busy}
                  value={contact}
                  onChange={(e) => {
                    setContact(e.currentTarget.value);
                    setError("");
                  }}
                />
              ) : (
                <TextInput
                  key={mfa ? "mfa" : "email"}
                  required
                  label={mfa ? "รหัส 6 หลักจากแอป" : "รหัสยืนยัน 6 หลัก"}
                  size="md"
                  type="password"
                  leftSection={
                    mfa ? <ShieldCheck size={18} /> : <KeyRound size={18} />
                  }
                  autoFocus
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  pattern="[0-9]{6}"
                  readOnly={busy}
                  value={code}
                  onChange={(e) =>
                    setCode(e.currentTarget.value.replace(/\D/g, ""))
                  }
                />
              )}
              {(error || startupError) && (
                <div className="error" role="alert">
                  {error || startupError}
                </div>
              )}
              <Button
                type="submit"
                size="md"
                loading={busy}
                disabled={step === "contact" && wait > 0}
              >
                {step === "contact"
                  ? wait
                    ? `ขอรหัสในอีก ${wait} วินาที`
                    : "ขอรหัสยืนยัน"
                  : mfa || !config.managed
                    ? "เข้าสู่ระบบ"
                    : "ยืนยันอีเมล"}
              </Button>
              {step === "email" && (
                <Button
                  type="button"
                  variant="default"
                  disabled={busy || wait > 0}
                  onClick={() => void submit(true)}
                >
                  {wait ? `ขอรหัสใหม่ในอีก ${wait} วินาที` : "ขอรหัสใหม่"}
                </Button>
              )}
              {step !== "contact" && (
                <Button
                  type="button"
                  variant="subtle"
                  disabled={busy}
                  onClick={restart}
                >
                  {mfa ? "เริ่มเข้าสู่ระบบใหม่" : "เปลี่ยนอีเมล"}
                </Button>
              )}
            </>
          )}
        </Stack>
      </form>
    </main>
  );
}
