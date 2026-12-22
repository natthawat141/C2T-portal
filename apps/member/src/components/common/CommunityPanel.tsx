import type { ReactNode } from "react";

export function CommunityPanel({
  children,
  label,
}: {
  children: ReactNode;
  label?: string;
}) {
  return (
    <section
      aria-label={label}
      className="min-w-0 rounded-cuw-12 bg-white p-4 sm:p-6"
    >
      {children}
    </section>
  );
}
