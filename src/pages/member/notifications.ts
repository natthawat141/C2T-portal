import { useSyncExternalStore } from "react";
import type { ChatThread } from "@/api/portal";
import { useSession } from "@/state/session";

export const alertLabels = {
  en: {
    title: "Notifications",
    concierge: "Member team",
    messages: "Friends & groups",
    schedule: "Classes & events",
    news: "Club announcements",
    hide: "Hide message previews",
    settings: "Notification settings",
    empty: "No unread messages",
    save: "Save on this device",
    saved: "Saved on this device",
    due: "Closes",
    offline: "You’re offline. Reconnect to refresh your information.",
    expired: "Your session has expired. Please sign in again.",
    login: "Sign in",
  },
  th: {
    title: "การแจ้งเตือน",
    concierge: "ทีมดูแลสมาชิก",
    messages: "เพื่อนและกลุ่ม",
    schedule: "ตารางเรียนและกิจกรรม",
    news: "ข่าวสารคลับ",
    hide: "ซ่อนตัวอย่างข้อความ",
    settings: "ตั้งค่าการแจ้งเตือน",
    empty: "ไม่มีข้อความที่ยังไม่ได้อ่าน",
    save: "บันทึกบนอุปกรณ์นี้",
    saved: "บันทึกในอุปกรณ์นี้แล้ว",
    due: "ปิดรับ",
    offline: "ออฟไลน์อยู่ เชื่อมต่ออินเทอร์เน็ตเพื่อดูข้อมูลล่าสุด",
    expired: "หมดเวลาใช้งาน กรุณาเข้าสู่ระบบอีกครั้ง",
    login: "เข้าสู่ระบบ",
  },
  zh: {
    title: "通知",
    concierge: "会员服务团队",
    messages: "朋友和群组",
    schedule: "课程与活动",
    news: "俱乐部公告",
    hide: "隐藏消息预览",
    settings: "通知设置",
    empty: "暂无未读消息",
    save: "在本设备保存",
    saved: "已在本设备保存",
    due: "截止",
    offline: "网络已断开，请重新连接以刷新信息。",
    expired: "会话已过期，请重新登录。",
    login: "登录",
  },
};
const defaults = {
  concierge: true,
  messages: true,
  schedule: true,
  news: false,
  hide: true,
};
export type AlertPrefs = typeof defaults;
export function enabled(thread: ChatThread, prefs: AlertPrefs) {
  return (
    !thread.muted &&
    prefs[
      thread.kind === "concierge"
        ? "concierge"
        : thread.kind === "announcement"
          ? "news"
          : "messages"
    ]
  );
}
function subscribe(fn: () => void) {
  window.addEventListener("storage", fn);
  window.addEventListener("c2t-alerts", fn);
  return () => {
    window.removeEventListener("storage", fn);
    window.removeEventListener("c2t-alerts", fn);
  };
}
export function useAlerts() {
  const { session } = useSession();
  const key = "c2t.alerts." + session.profile?.memberId;
  const data = useSyncExternalStore(subscribe, () => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const prefs = { ...defaults };
  try {
    const parsed = JSON.parse(data ?? "{}");
    for (const k of Object.keys(defaults) as (keyof AlertPrefs)[])
      if (typeof parsed[k] === "boolean") prefs[k] = parsed[k];
  } catch {
    /* Ignore damaged local preferences. */
  }
  return {
    prefs,
    save: (next: AlertPrefs) => {
      localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event("c2t-alerts"));
    },
  };
}
