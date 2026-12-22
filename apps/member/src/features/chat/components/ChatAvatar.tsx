import { useAppearance } from "@/appearance/useAppearance";
import { GraduationCap, Megaphone, UsersRound } from "lucide-react";
import type { ChatThread } from "@/api/portal";
import samplePortrait from "@c2t/brand/rm-demo.jpg?inline";
import roundtable from "@c2t/brand/c2t-roundtable.webp";
import { isMemberDemo } from "@/api/memberPreview";
import { PersonAvatar } from "@/components/common/PersonAvatar";
import { cn } from "@/lib/utils";

export function ChatAvatar({
  thread,
  className,
}: {
  thread: ChatThread;
  className?: string;
}) {
  const modern = useAppearance() === "modern";
  const avatarClass = cn("chat-avatar", className);
  if (thread.kind === "direct" || thread.participant) {
    return (
      <PersonAvatar
        name={thread.title}
        src={thread.participant?.avatarUrl}
        className={avatarClass}
      />
    );
  }
  if (thread.kind === "concierge") {
    return (
      <PersonAvatar
        name="RM"
        fallback="RM"
        src={import.meta.env.DEV && isMemberDemo ? samplePortrait : undefined}
        className={avatarClass}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full",
        modern && "bg-cuw-surface text-cuw-ink",
        !modern &&
          thread.kind === "subgroup" &&
          "bg-linear-to-br from-[#368f96] to-[#155766] text-white",
        !modern &&
          thread.kind === "announcement" &&
          "bg-[#fbe6d1] text-[#9d491a]",
        !modern && thread.kind === "cohort" && "bg-cuw-blue-soft",
        avatarClass,
      )}
    >
      {thread.kind === "cohort" &&
        (modern ? (
          <GraduationCap className="size-[58%]" />
        ) : (
          <img
            alt=""
            src={roundtable}
            className="absolute inset-0 size-full origin-[55%_81%] scale-[1.75] object-cover object-right"
          />
        ))}
      {thread.kind === "subgroup" && (
        <UsersRound strokeWidth={1.8} className="size-[55%]" />
      )}
      {thread.kind === "announcement" && (
        <Megaphone strokeWidth={1.8} className="size-[53%] -rotate-12" />
      )}
    </span>
  );
}
