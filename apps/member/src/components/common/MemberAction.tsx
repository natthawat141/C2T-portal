import { Button } from "konsta/react";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { ScheduleLink } from "@/components/layout/ScheduleLink";

// The route link keeps its href, history and native keyboard behavior.
export function MemberAction({
  to,
  children,
  appointment = false,
  secondary = false,
}: {
  to: string;
  children: ReactNode;
  appointment?: boolean;
  secondary?: boolean;
}) {
  return (
    <Button
      component={appointment ? ScheduleLink : Link}
      {...{ role: "link", to }}
      inline
      large
      rounded
      tonal={secondary}
      className={
        secondary ? "member-action member-action-soft" : "member-action"
      }
    >
      {children}
    </Button>
  );
}
