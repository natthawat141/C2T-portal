import { useMemberGroup } from "@/state/useMemberGroup";
import { motion, useReducedMotion } from "motion/react";
import { BookUser, Newspaper, UsersRound, type LucideIcon } from "lucide-react";
import { Segmented, SegmentedButton } from "konsta/react";
import { Link, useLocation } from "react-router";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import type { MemberTabPress } from "./useMemberTabs";

type SectionLink = {
  href: string;
  label: string;
  Icon: LucideIcon;
  active: boolean;
};

export function SectionNav({
  label,
  links,
  onSelect,
}: {
  label: string;
  links: SectionLink[];
  onSelect?: MemberTabPress;
}) {
  return (
    <Segmented
      strong
      component="nav"
      aria-label={label}
      className="member-segments"
      colors={{
        strongBgIos: "bg-transparent",
        strongHighlightBgIos: "bg-white",
      }}
    >
      {links.map(({ href, label: text, Icon, active }) => (
        <SegmentedButton
          component={Link}
          key={href}
          active={active}
          aria-current={active ? "page" : undefined}
          {...{
            role: "link",
            to: href,
            onClick: (event: React.MouseEvent<HTMLElement>) =>
              onSelect?.(event, href),
          }}
        >
          <Icon size={18} strokeWidth={active ? 1.85 : 1.65} aria-hidden />
          {text}
        </SegmentedButton>
      ))}
    </Segmented>
  );
}

// Keep the switcher mounted as members move between the three community views.
export function NetworkNav({ onSelect }: { onSelect: MemberTabPress }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const { pathname } = useLocation();
  const { group } = useMemberGroup();
  const reduce = useReducedMotion();
  const links = [
    {
      href: "/feed",
      label: copy.feed,
      Icon: Newspaper,
      active: pathname === "/feed",
    },
    {
      href: "/members",
      label: copy.members,
      Icon: BookUser,
      active: pathname === "/members",
    },
    {
      href: "/group",
      label: copy.group,
      Icon: UsersRound,
      active: pathname === "/group",
    },
  ].filter(
    (link) =>
      (link.href !== "/group" || group) &&
      !(import.meta.env.MODE === "portal" && link.href === "/feed"),
  );
  const current = links.find((link) => link.active);
  if (!current) return null;
  return (
    <header className="network-switcher">
      <h1 className="sr-only">{current.label}</h1>
      <nav
        aria-label={copy.community}
        className="mx-auto flex max-w-xl text-base font-medium text-cuw-secondary"
      >
        {links.map(({ href, label, active, Icon }) => (
          <Link
            key={href}
            to={href}
            onClick={(event) => onSelect(event, href)}
            aria-current={active ? "page" : undefined}
            className="relative flex min-h-12 min-w-0 flex-1 items-center justify-center px-1 py-2 text-center hover:bg-cuw-blue-soft aria-[current]:font-semibold aria-[current]:text-cuw-blue"
          >
            <Icon className="network-icon hidden" size={18} aria-hidden />
            {label}
            {active && (
              <motion.span
                aria-hidden
                layoutId={reduce ? undefined : "network-selected"}
                transition={{ type: "spring", stiffness: 480, damping: 38 }}
                className="absolute -bottom-px h-0.5 w-12 rounded-t-full bg-cuw-blue"
              />
            )}
          </Link>
        ))}
      </nav>
    </header>
  );
}
