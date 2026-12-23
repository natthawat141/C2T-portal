import { Accordion } from "@mantine/core";
import { useState, type ReactNode } from "react";

export function Disclosure({
  summary,
  children,
  open = false,
  onToggle,
  className,
}: {
  summary: ReactNode;
  children: ReactNode;
  open?: boolean;
  onToggle?: (expanded: boolean) => void;
  className?: string;
}) {
  const [state, set] = useState({ open, expanded: open });
  if (state.open !== open) set({ open, expanded: open });
  return (
    <Accordion
      className={className}
      variant="default"
      value={state.expanded ? "more" : null}
      onChange={(value) => {
        set({ open, expanded: !!value });
        onToggle?.(!!value);
      }}
    >
      <Accordion.Item value="more">
        <Accordion.Control>{summary}</Accordion.Control>
        <Accordion.Panel>{children}</Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}
