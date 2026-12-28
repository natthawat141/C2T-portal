import { capabilities } from "@/api/capabilities";
import { lazy, Suspense, useRef, useState } from "react";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { Bell, ChevronRight, Settings, X } from "lucide-react";
import { useI18n } from "@/i18n";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import {
  Drawer,
  DrawerContent,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { memberCopy } from "@/i18n/member";
import { alertLabels } from "@/i18n/notifications";
import type { MessageAlerts } from "../hooks/useChatUnread";

const NotificationList = lazy(() => import("./NotificationList"));

export function NotificationSettingsLink() {
  const { language } = useI18n();
  if (capabilities.connected) return null;
  return (
    <ScheduleLink
      to="/account/settings#alerts"
      className="grid size-11 shrink-0 place-items-center rounded-full text-cuw-blue hover:bg-cuw-surface active:bg-cuw-blue-soft"
      aria-label={alertLabels[language].settings}
    >
      <Settings size={21} aria-hidden />
    </ScheduleLink>
  );
}

export function NotificationBell({ alerts }: { alerts: MessageAlerts }) {
  const { language, t } = useI18n();
  const [open, setOpen] = useState(false);
  const desktop = useIsDesktop();
  const close = useRef<HTMLButtonElement>(null);
  function focusClose(event: Event) {
    if (!close.current) return;
    event.preventDefault();
    close.current.focus({ preventScroll: true });
  }
  const copy = alertLabels[language];
  const hasUnread = alerts.noticeUnread || alerts.threads.length > 0;
  const trigger = (
    <button
      type="button"
      aria-label={copy.title}
      aria-description={
        alerts.noticeUnread
          ? copy.unreadUpdates
          : hasUnread
            ? copy.unread
            : undefined
      }
      className="relative grid size-11 place-items-center rounded-full text-cuw-secondary hover:bg-cuw-surface aria-expanded:bg-cuw-blue-soft aria-expanded:text-cuw-blue motion-safe:transition-transform motion-safe:active:scale-90"
    >
      <Bell size={22} aria-hidden />
      {hasUnread && (
        <span
          className="absolute top-2 right-2 size-3 rounded-full border-2 border-white bg-cuw-blue"
          aria-hidden
        />
      )}
    </button>
  );
  const heading = "min-w-0 flex-1 text-xl font-semibold text-cuw-navy";
  const content = (
    <>
      <div className="flex shrink-0 items-center gap-1 px-4 py-2">
        {desktop ? (
          <h2 className={heading}>{copy.title}</h2>
        ) : (
          <DrawerTitle className={heading}>{copy.title}</DrawerTitle>
        )}
        <NotificationSettingsLink />
        <button
          type="button"
          ref={close}
          onClick={() => setOpen(false)}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-cuw-blue-soft text-cuw-blue active:bg-cuw-line"
          aria-label={t.common.close}
        >
          <X size={21} aria-hidden />
        </button>
      </div>
      <div className="min-h-0 overflow-y-auto overscroll-contain px-4">
        <Suspense
          fallback={
            <LoadingPreview
              kind="schedule"
              label={memberCopy[language].loading}
            />
          }
        >
          <NotificationList alerts={alerts} compact />
        </Suspense>
      </div>
      <ScheduleLink
        to="/updates"
        className="mt-1 flex shrink-0 items-center justify-center gap-2 border-t border-cuw-line px-4 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] text-base font-semibold text-cuw-blue hover:bg-cuw-surface active:bg-cuw-blue-soft"
      >
        {copy.all}
        <ChevronRight size={18} aria-hidden />
      </ScheduleLink>
    </>
  );
  if (desktop)
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent
          onOpenAutoFocus={focusClose}
          aria-label={copy.title}
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="max-h-[min(42rem,var(--radix-popover-content-available-height))] w-[26rem] gap-0 overflow-hidden rounded-3xl p-0 pt-1 shadow-xl"
        >
          {content}
        </PopoverContent>
      </Popover>
    );
  return (
    <Drawer autoFocus open={open} onOpenChange={setOpen}>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent
        onOpenAutoFocus={focusClose}
        aria-describedby={undefined}
        className="member-panel"
      >
        {content}
      </DrawerContent>
    </Drawer>
  );
}
