import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";
import { Slot } from "radix-ui";

const buttonVariants = cva(
  "group/button inline-flex shrink-0 cursor-pointer items-center justify-center rounded-cuw-control border border-transparent bg-clip-padding text-base font-medium whitespace-normal transition-colors duration-150 select-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_[data-icon='inline-end']]:transition-transform motion-safe:group-hover/button:[&_[data-icon='inline-end']]:translate-x-0.5",
  {
    variants: {
      variant: {
        default: "cuw-btn-primary font-semibold",
        outline: "cuw-btn-outline",
        secondary:
          "bg-[#F1F4F8] text-cuw-navy hover:bg-[#E5EBF2] aria-expanded:bg-[#E5EBF2] aria-expanded:text-cuw-navy",
        ghost:
          "text-slate-600 hover:bg-[#F1F4F8] hover:text-cuw-navy aria-expanded:bg-[#F1F4F8] aria-expanded:text-cuw-navy",
        destructive:
          "bg-destructive/10 text-destructive hover:bg-destructive/20",
        link: "cuw-btn-link",
      },
      size: {
        default:
          "min-h-11 py-2 gap-1.5 px-4 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-7 gap-1 rounded-[6px] px-2.5 text-xs in-data-[slot=button-group]:rounded-[6px] has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2 [&_svg:not([class*='size-'])]:size-3",
        sm: "min-h-10 max-sm:min-h-11 gap-1.5 px-3 text-sm in-data-[slot=button-group]:rounded-[8px] has-data-[icon=inline-end]:pr-2.5 has-data-[icon=inline-start]:pl-2.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "min-h-12 gap-2 px-5 text-base has-data-[icon=inline-end]:pr-4 has-data-[icon=inline-start]:pl-4",
        icon: "size-11",
        "icon-xs":
          "size-7 rounded-[6px] in-data-[slot=button-group]:rounded-[6px] [&_svg:not([class*='size-'])]:size-3",
        "icon-sm": "size-8 in-data-[slot=button-group]:rounded-[8px]",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot.Root : "button";

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
