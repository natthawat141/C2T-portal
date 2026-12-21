import { useEffect, useRef } from "react";
import { ArrowRight, Clock3, RefreshCw, WifiOff } from "lucide-react";
import { useAppearance } from "@/appearance/useAppearance";
import wordmark from "@c2t/brand/c2t-wordmark.svg";
import bridge from "@/assets/art/c2t-bridge.webp";
import { useI18n } from "@/i18n";
import { memberCopy } from "@/i18n/member";
import { Button } from "@/components/ui/button";
import "./session-screen.css";

const messages = {
  th: {
    checking: "กำลังตรวจสอบการเข้าสู่ระบบ",
    expired: "ยืนยันตัวตนอีกครั้ง",
    signIn: "เข้าสู่ระบบอีกครั้ง",
    expiredInfo: "การเข้าสู่ระบบหมดอายุแล้ว",
    resume: "ใช้บัญชีเดิมเพื่อกลับไปยังหน้าที่เปิดไว้",
    error: "เชื่อมต่อไม่ได้ในขณะนี้",
    retry: "กรุณาตรวจสอบอินเทอร์เน็ต แล้วลองเชื่อมต่ออีกครั้ง",
  },
  en: {
    checking: "Checking your sign-in",
    expired: "Your session has expired",
    signIn: "Sign in again",
    expiredInfo: "Sign in again to continue.",
    resume: "Use the same account to return to your previous page.",
    error: "Unable to connect",
    retry: "Check your internet connection and try again.",
  },
  zh: {
    checking: "正在验证登录状态",
    expired: "登录已过期",
    signIn: "重新登录",
    expiredInfo: "请重新登录以继续。",
    resume: "使用原账号即可返回之前的页面。",
    error: "暂时无法连接",
    retry: "请检查网络连接后重试。",
  },
};

export function PortalLoading({ checking = false }: { checking?: boolean }) {
  const { language } = useI18n();
  return (
    <div className="c2t-loading" role="status">
      <img src={wordmark} alt="C2T" width={92} height={33} />
      <span className="c2t-loading-track" aria-hidden />
      {checking ? messages[language].checking : memberCopy[language].loading}
    </div>
  );
}

export function SessionScreen({
  reason,
  canResume = false,
  onAction,
}: {
  reason: "expired" | "error";
  canResume?: boolean;
  onAction: () => void;
}) {
  const { language, t } = useI18n();
  const message = messages[language];
  const expired = reason === "expired";
  const showArtwork = useAppearance() === "classic";
  const StatusIcon = expired ? Clock3 : WifiOff;
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [reason]);

  return (
    <main className="c2t-session" aria-labelledby="session-heading">
      <img className="c2t-session-logo" src={wordmark} alt="C2T" />
      {showArtwork ? (
        <img className="c2t-session-art" src={bridge} alt="" />
      ) : (
        <span className="c2t-session-icon" aria-hidden="true">
          <StatusIcon size={32} />
        </span>
      )}
      <div className="c2t-session-copy">
        <h1 id="session-heading" tabIndex={-1} ref={heading}>
          {message[reason]}
        </h1>
        <p id="session-description">
          {expired ? (
            <>
              {message.expiredInfo}
              {canResume && <span className="block">{message.resume}</span>}
            </>
          ) : (
            message.retry
          )}
        </p>
        <Button
          size="lg"
          className="min-h-13 w-full max-w-80 gap-3 rounded-xl text-base"
          onClick={onAction}
          aria-describedby="session-description"
        >
          {expired ? message.signIn : t.common.retry}
          {expired ? <ArrowRight aria-hidden /> : <RefreshCw aria-hidden />}
        </Button>
      </div>
    </main>
  );
}
