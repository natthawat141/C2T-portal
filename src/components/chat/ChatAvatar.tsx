import { Megaphone, UsersRound } from "lucide-react";
import type { ChatThread } from "@/api/portal";
import roundtable from "@/assets/art/c2t-roundtable.webp";
import { isMemberDemo } from "@/api/memberPreview";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";

const swatches = [
  "bg-[#dce7ff] text-[#24488c]",
  "bg-[#e8e2ff] text-[#594395]",
  "bg-[#d6efeb] text-[#165d5d]",
  "bg-[#f8e3e4] text-[#8a3a50]",
  "bg-[#f9e7cf] text-[#7d4c1f]",
];

export function PersonAvatar({
  name,
  fallback,
  src,
  className,
}: {
  name: string;
  fallback?: string;
  src?: string;
  className?: string;
}) {
  const color =
    Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
    swatches.length;
  return (
    <Avatar aria-hidden="true" className={cn("size-14 text-lg", className)}>
      {src && <AvatarImage alt="" src={src} />}
      <AvatarFallback
        className={cn("font-semibold text-[length:inherit]", swatches[color])}
      >
        {fallback ?? initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}

export function ChatAvatar({
  thread,
  className,
}: {
  thread: ChatThread;
  className?: string;
}) {
  if (thread.kind === "direct" || thread.participant) {
    return (
      <PersonAvatar
        name={thread.title}
        src={thread.participant?.avatarUrl}
        className={className}
      />
    );
  }
  if (thread.kind === "concierge") {
    return (
      <PersonAvatar
        name="RM"
        fallback="RM"
        // Use Vite's dev path so production builds never emit this sample portrait.
        src={
          isMemberDemo
            ? import.meta.env.BASE_URL + "src/assets/samples/rm-demo.jpg"
            : undefined
        }
        className={className}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid size-14 shrink-0 place-items-center overflow-hidden rounded-full",
        thread.kind === "subgroup" &&
          "bg-linear-to-br from-[#368f96] to-[#155766] text-white",
        thread.kind === "announcement" && "bg-[#fbe6d1] text-[#9d491a]",
        thread.kind === "cohort" && "bg-cuw-blue-soft",
        className,
      )}
    >
      {thread.kind === "cohort" && (
        <img
          alt=""
          src={roundtable}
          className="absolute inset-0 size-full origin-[55%_81%] scale-[1.75] object-cover object-right"
        />
      )}
      {thread.kind === "subgroup" && (
        <UsersRound strokeWidth={1.8} className="size-[55%]" />
      )}
      {thread.kind === "announcement" && (
        <Megaphone strokeWidth={1.8} className="size-[53%] -rotate-12" />
      )}
    </span>
  );
}
