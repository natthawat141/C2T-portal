import { ScheduleBack } from "./ScheduleLink";
import { useScheduleScroll } from "./ScheduleScroll";
import { useOutletContext } from "react-router";
import { useI18n } from "@/i18n";
import { NotificationSettingsLink } from "./NotificationBell";
import NotificationList from "./NotificationList";
import { alertLabels } from "./notifications";
import type { MessageAlerts } from "./useChatUnread";

export default function UpdatesPage() {
  const { language } = useI18n();
  const { messageAlerts } = useOutletContext<{
    messageAlerts: MessageAlerts;
  }>();
  const labels = alertLabels[language];
  useScheduleScroll();
  return (
    <div className="member-updates mx-auto w-full max-w-2xl px-4 pb-6 text-cuw-navy">
      <header className="sticky top-0 z-10 flex items-center -mx-2 gap-1 bg-white/95 py-2 backdrop-blur-md lg:top-16 lg:py-4">
        <ScheduleBack iconOnly label={labels.back} fallback="/home" />
        <h1 className="flex-1 text-[22px] font-semibold">{labels.title}</h1>
        <NotificationSettingsLink />
      </header>
      <NotificationList alerts={messageAlerts} />
    </div>
  );
}
