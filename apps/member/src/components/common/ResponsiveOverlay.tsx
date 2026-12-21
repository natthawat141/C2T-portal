import { X } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { useIsDesktop } from "@/hooks/useMediaQuery";

export function ResponsiveOverlay({
  open,
  onOpenChange,
  title,
  description,
  returnFocusRef,
  closeLabel,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  closeLabel?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();

  function restoreFocus(event: Event) {
    if (!returnFocusRef?.current) return;
    event.preventDefault();
    returnFocusRef.current.focus({ preventScroll: true });
  }

  const closeButton = closeLabel && (
    <button
      type="button"
      aria-label={closeLabel}
      className="grid size-11 shrink-0 place-items-center self-start rounded-full bg-cuw-surface text-cuw-secondary active:bg-cuw-line"
      onClick={() => onOpenChange(false)}
    >
      <X size={20} aria-hidden />
    </button>
  );

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          onCloseAutoFocus={restoreFocus}
          showCloseButton={!closeLabel}
          className="sm:max-w-[460px] max-h-[90dvh] overflow-y-auto p-6 gap-4 rounded-2xl"
        >
          <DialogHeader>
            <div
              className={
                closeLabel
                  ? "flex items-center justify-between gap-3"
                  : undefined
              }
            >
              <DialogTitle className="text-[20px] leading-[28px] font-semibold text-cuw-navy">
                {title}
              </DialogTitle>
              {closeButton}
            </div>
            <DialogDescription
              className={
                description
                  ? "text-[13px] leading-[19px] text-muted-foreground"
                  : "sr-only"
              }
            >
              {description || title}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-4">{children}</div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent
        onCloseAutoFocus={restoreFocus}
        className={
          closeLabel
            ? "data-[vaul-drawer-direction=bottom]:max-h-[94dvh] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:rounded-t-3xl"
            : "max-h-[88dvh]"
        }
      >
        <DrawerHeader className="text-left pb-2">
          <div
            className={
              closeLabel ? "flex items-center justify-between gap-3" : undefined
            }
          >
            <DrawerTitle className="text-[20px] leading-[28px] font-semibold text-cuw-navy">
              {title}
            </DrawerTitle>
            {closeButton}
          </div>
          <DrawerDescription
            className={
              description
                ? "text-[13px] leading-[19px] text-muted-foreground"
                : "sr-only"
            }
          >
            {description || title}
          </DrawerDescription>
        </DrawerHeader>
        <div className="px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-1 overflow-y-auto flex flex-col gap-4">
          {children}
        </div>
      </DrawerContent>
    </Drawer>
  );
}
