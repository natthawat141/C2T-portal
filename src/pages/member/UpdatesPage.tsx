import { ArrowLeft } from "lucide-react";
import { Link, useOutletContext } from "react-router";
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
  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-6 text-cuw-navy">
      <header className="sticky top-0 z-10 flex items-center -mx-2 gap-1 bg-white/95 py-2 backdrop-blur-md lg:top-16 lg:py-4">
        <Link
          to="/home"
          aria-label={labels.back}
          className="grid size-11 place-items-center rounded-full text-cuw-blue active:bg-cuw-blue-soft"
        >
          <ArrowLeft aria-hidden size={21} />
        </Link>
        <h1 className="flex-1 text-[22px] font-semibold">{labels.title}</h1>
        <NotificationSettingsLink />
      </header>
      <NotificationList alerts={messageAlerts} />
    </div>
  );
}
