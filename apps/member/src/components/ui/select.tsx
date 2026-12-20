import * as React from "react";
import { cn } from "cn";
import { Select as SelectPrimitive } from "radix-ui";
import {
  ChevronDownIcon,
  CheckIcon,
  ChevronUpIcon,
  type LucideIcon,
} from "lucide-react";
import "./select.css";

function Select({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Root>) {
  return <SelectPrimitive.Root data-slot="select" {...props} />;
}

function SelectGroup({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Group>) {
  return (
    <SelectPrimitive.Group
      data-slot="select-group"
      className={cn("scroll-my-1", className)}
      {...props}
    />
  );
}

function SelectValue({
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Value>) {
  return <SelectPrimitive.Value data-slot="select-value" {...props} />;
}

function SelectTrigger({
  className,
  size = "default",
  variant = "field",
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Trigger> & {
  size?: "sm" | "default";
  variant?: "field" | "filter";
}) {
  return (
    <SelectPrimitive.Trigger
      data-slot="select-trigger"
      data-size={size}
      data-variant={variant}
      className={cn(
        "flex min-w-0 max-w-full cursor-pointer items-center justify-between gap-2 py-2 text-start text-base leading-6 select-none disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        size === "sm" ? "min-h-11" : "min-h-12",
        variant === "filter"
          ? "rounded-full border border-[var(--border-control)] bg-white px-3 font-medium text-cuw-blue"
          : "cuw-form-control w-full px-4 font-normal",
        className,
      )}
      {...props}
    >
      {children}
      <SelectPrimitive.Icon asChild>
        <ChevronDownIcon
          className="c2t-select-chevron size-[18px] text-cuw-blue"
          strokeWidth={2}
        />
      </SelectPrimitive.Icon>
    </SelectPrimitive.Trigger>
  );
}

function SelectContent({
  className,
  children,
  position = "popper",
  align = "start",
  sideOffset = 6,
  collisionPadding = 12,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Content>) {
  return (
    <SelectPrimitive.Portal>
      <SelectPrimitive.Content
        data-slot="select-content"
        sideOffset={sideOffset}
        collisionPadding={collisionPadding}
        className={cn(
          "relative z-50 overflow-hidden rounded-2xl border border-cuw-line bg-popover p-1.5 text-cuw-navy",
          className,
        )}
        position={position}
        align={align}
        {...props}
      >
        <SelectScrollUpButton />
        <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
        <SelectScrollDownButton />
      </SelectPrimitive.Content>
    </SelectPrimitive.Portal>
  );
}

function SelectLabel({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Label>) {
  return (
    <SelectPrimitive.Label
      data-slot="select-label"
      className={cn("px-1.5 py-1 text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

function SelectItem({
  className,
  icon: Icon,
  children,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Item> & { icon?: LucideIcon }) {
  return (
    <SelectPrimitive.Item
      data-slot="select-item"
      className={cn(
        "relative flex min-h-12 w-full cursor-pointer items-center gap-3 rounded-[10px] py-2 ps-3 pe-11 text-base leading-6 [overflow-wrap:anywhere] outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...props}
    >
      <SelectPrimitive.ItemIndicator className="pointer-events-none absolute end-3 grid size-5 place-items-center rounded-full bg-cuw-blue text-white">
        <CheckIcon className="size-3.5" strokeWidth={2.75} aria-hidden />
      </SelectPrimitive.ItemIndicator>
      {Icon && <Icon aria-hidden className="size-5" />}
      <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
    </SelectPrimitive.Item>
  );
}

function SelectSeparator({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.Separator>) {
  return (
    <SelectPrimitive.Separator
      data-slot="select-separator"
      className={cn("pointer-events-none -mx-1 my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

function SelectScrollUpButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollUpButton>) {
  return (
    <SelectPrimitive.ScrollUpButton
      data-slot="select-scroll-up-button"
      className={cn(
        "z-10 flex cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <ChevronUpIcon />
    </SelectPrimitive.ScrollUpButton>
  );
}

function SelectScrollDownButton({
  className,
  ...props
}: React.ComponentProps<typeof SelectPrimitive.ScrollDownButton>) {
  return (
    <SelectPrimitive.ScrollDownButton
      data-slot="select-scroll-down-button"
      className={cn(
        "z-10 flex cursor-default items-center justify-center bg-popover py-1 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    >
      <ChevronDownIcon />
    </SelectPrimitive.ScrollDownButton>
  );
}

type Choice<T extends string> = {
  value: T;
  label: string;
  icon?: LucideIcon;
};

function ChoiceSelect<T extends string>({
  options,
  value,
  onValueChange,
  variant = "field",
  disabled,
  ...trigger
}: {
  options: readonly Choice<T>[];
  value: T;
  onValueChange: (value: T) => void;
} & Pick<
  React.ComponentProps<typeof SelectTrigger>,
  "id" | "aria-label" | "className" | "variant" | "disabled" | "size"
>) {
  const filter = variant === "filter";
  const current = options.find((option) => option.value === value);
  const Icon = current?.icon;
  return (
    <Select value={value} onValueChange={onValueChange} disabled={disabled}>
      <SelectTrigger variant={variant} {...trigger}>
        {Icon && (
          <Icon aria-hidden className="size-[18px] max-[359px]:hidden" />
        )}
        <SelectValue placeholder={current?.label} />
      </SelectTrigger>
      <SelectContent align={filter ? "end" : "start"} data-variant={variant}>
        {options.map(({ value, label, icon: Icon }) => (
          <SelectItem key={value} value={value} icon={Icon} textValue={label}>
            {label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export {
  ChoiceSelect,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectScrollDownButton,
  SelectScrollUpButton,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
};
