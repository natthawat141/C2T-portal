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
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  returnFocusRef?: RefObject<HTMLElement | null>;
  children: ReactNode;
}) {
  const isDesktop = useIsDesktop();

  function restoreFocus(event: Event) {
    if (!returnFocusRef?.current) return;
    event.preventDefault();
    returnFocusRef.current.focus({ preventScroll: true });
  }

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          onCloseAutoFocus={restoreFocus}
          className="sm:max-w-[460px] p-6 gap-4 rounded-2xl"
        >
          <DialogHeader>
            <DialogTitle className="text-[20px] leading-[28px] font-semibold text-cuw-navy">
              {title}
            </DialogTitle>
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
      <DrawerContent onCloseAutoFocus={restoreFocus} className="max-h-[88dvh]">
        <DrawerHeader className="text-left pb-2">
          <DrawerTitle className="text-[20px] leading-[28px] font-semibold text-cuw-navy">
            {title}
          </DrawerTitle>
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
