import { type ReactNode, useRef } from "react";
import { ChevronRight, X } from "lucide-react";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";

// Use for secondary information that would move the current task off screen.
export function MemberPanel({
  title,
  leading,
  preview,
  children,
  className,
}: {
  title: string;
  leading: ReactNode;
  preview?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  const { t } = useI18n();
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <Drawer>
      <DrawerTrigger asChild>
        <button
          ref={trigger}
          type="button"
          className={cn("member-panel-trigger", className)}
        >
          {leading}
          <span className="me-auto">{title}</span>
          {preview}
          <ChevronRight size={18} aria-hidden />
        </button>
      </DrawerTrigger>
      <DrawerContent
        className="member-panel"
        onCloseAutoFocus={(event) => {
          if (!trigger.current) return;
          event.preventDefault();
          trigger.current.focus({ preventScroll: true });
        }}
      >
        <div className="flex shrink-0 items-center gap-2 px-5 pt-2 pb-3">
          <DrawerTitle className="flex-1 text-xl font-semibold text-cuw-navy">
            {title}
          </DrawerTitle>
          <DrawerClose
            className="grid size-11 shrink-0 place-items-center rounded-full bg-cuw-blue-soft text-cuw-blue active:bg-cuw-line"
            aria-label={t.common.close}
          >
            <X size={21} aria-hidden />
          </DrawerClose>
          <DrawerDescription className="sr-only">{title}</DrawerDescription>
        </div>
        <div className="member-panel-body">{children}</div>
      </DrawerContent>
    </Drawer>
  );
}
