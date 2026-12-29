import { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";

export function useCodeCooldown() {
  const t = translateGuide(useI18n().language);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (!wait) return;
    const timeout = setTimeout(() => setWait(wait - 1), 1000);
    return () => clearTimeout(timeout);
  }, [wait]);
  const countdown = t(
    `ขอรหัสใหม่ในอีก ${wait} วินาที`,
    `Resend in ${wait}s`,
    `${wait} 秒后重新发送`,
  );
  return { wait, setWait, countdown };
}
