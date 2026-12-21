import { useState, type ReactElement, type ReactNode } from "react";
import { X } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerTitle,
  DrawerTrigger,
} from "@/components/ui/drawer";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { useI18n } from "@/i18n";

// Match the switch from one full-screen room to the two-column chat workspace.
export function ComposerPicker({
  title,
  description,
  trigger,
  children,
}: {
  title: string;
  description: string;
  trigger: ReactElement;
  children: (close: () => void) => ReactNode;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const wide = useMediaQuery("(min-width: 1024px)");
  const Title = wide ? "h2" : DrawerTitle;
  const Description = wide ? "p" : DrawerDescription;
  const close = () => setOpen(false);
  const header = (
    <div className="flex shrink-0 items-center justify-between gap-3 px-5 py-3 lg:px-1 lg:py-0">
      <div className="min-w-0">
        <Title className="text-xl leading-7 font-semibold text-cuw-navy lg:text-lg">
          {title}
        </Title>
        <Description className="text-sm leading-5 text-cuw-secondary">
          {description}
        </Description>
      </div>
      <button
        type="button"
        className="grid size-11 shrink-0 place-items-center rounded-full bg-cuw-surface text-cuw-secondary hover:bg-cuw-blue-soft active:bg-cuw-line"
        aria-label={t.common.close}
        onClick={close}
      >
        <X aria-hidden size={20} />
      </button>
    </div>
  );

  if (wide) {
    return (
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>{trigger}</PopoverTrigger>
        <PopoverContent
          aria-label={title}
          side="top"
          align="start"
          collisionPadding={10}
          className="max-h-[var(--radix-popover-content-available-height)] w-[22rem] overflow-y-auto rounded-2xl p-3"
        >
          {header}
          {children(close)}
        </PopoverContent>
      </Popover>
    );
  }

  return (
    <Drawer open={open} onOpenChange={setOpen} autoFocus>
      <DrawerTrigger asChild>{trigger}</DrawerTrigger>
      <DrawerContent className="member-panel data-[vaul-drawer-direction=bottom]:mt-0">
        {header}
        <div className="member-panel-body">{children(close)}</div>
      </DrawerContent>
    </Drawer>
  );
}
