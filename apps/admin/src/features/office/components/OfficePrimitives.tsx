import { Button as MantineButton } from "@mantine/core";
import { Inbox, type LucideIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

export function Button({
  icon: Icon,
  children,
  kind = "",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  icon?: LucideIcon;
  kind?: "primary" | "danger" | "flat" | "quiet" | "";
}) {
  return (
    <MantineButton
      type="button"
      className={"btn " + kind + " " + className}
      {...props}
    >
      {Icon && <Icon size={15} aria-hidden />}
      {children}
    </MantineButton>
  );
}

export function Empty({
  title = "ยังไม่มีรายการ",
  hint,
  action,
  icon: Icon = Inbox,
}: {
  title?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="empty">
      <Icon size={27} />
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
