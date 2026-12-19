import { useSyncExternalStore } from "react";
import type { ChatThread } from "@/api/portal";
import { useSession } from "@/state/session";

export const alertLabels = {
  en: {
    title: "Notifications",
    unread: "Unread messages",
    action: "Waiting for your reply",
    rsvp: "RSVP requested",
    upcoming: "Upcoming",
    all: "All notifications",
    clear: "You’re all caught up",
    clearHint: "No new messages or requests.",
    back: "Back to Home",
    concierge: "Member team",
    messages: "Friends & groups",
    schedule: "Classes & events",
    news: "Club announcements",
    hide: "Hide message previews",
    settings: "Notification settings",
    save: "Save on this device",
    saved: "Saved on this device",
    due: "Closes",
    offline: "You’re offline. Reconnect to refresh your information.",
  },
  th: {
    title: "การแจ้งเตือน",
    unread: "ข้อความที่ยังไม่ได้อ่าน",
    action: "รอคุณตอบ",
    rsvp: "รอตอบรับ",
    upcoming: "นัดหมายถัดไป",
    all: "ดูการแจ้งเตือนทั้งหมด",
    clear: "ไม่มีการแจ้งเตือนใหม่",
    clearHint: "ไม่มีข้อความใหม่หรือรายการรอตอบ",
    back: "กลับหน้าหลัก",
    concierge: "ทีมดูแลสมาชิก",
    messages: "เพื่อนและกลุ่ม",
    schedule: "ตารางเรียนและกิจกรรม",
    news: "ข่าวสารคลับ",
    hide: "ซ่อนตัวอย่างข้อความ",
    settings: "ตั้งค่าการแจ้งเตือน",
    save: "บันทึกบนอุปกรณ์นี้",
    saved: "บันทึกในอุปกรณ์นี้แล้ว",
    due: "ปิดรับ",
    offline: "ออฟไลน์อยู่ เชื่อมต่ออินเทอร์เน็ตเพื่อดูข้อมูลล่าสุด",
  },
  zh: {
    title: "通知",
    unread: "未读消息",
    action: "待回复",
    rsvp: "回复邀请",
    upcoming: "近期安排",
    all: "查看全部通知",
    clear: "暂无新通知",
    clearHint: "暂无新消息或待回复事项",
    back: "返回首页",
    concierge: "会员服务团队",
    messages: "朋友和群组",
    schedule: "课程与活动",
    news: "俱乐部公告",
    hide: "隐藏消息预览",
    settings: "通知设置",
    save: "在本设备保存",
    saved: "已在本设备保存",
    due: "截止",
    offline: "网络已断开，请重新连接以刷新信息。",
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
