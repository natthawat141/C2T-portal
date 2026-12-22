import { useAppearance } from "@/appearance/useAppearance";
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
  const modern = useAppearance() === "modern";
  const color =
    Array.from(name).reduce((sum, char) => sum + char.charCodeAt(0), 0) %
    swatches.length;
  return (
    <Avatar aria-hidden="true" className={cn("size-14 text-lg", className)}>
      {src && <AvatarImage alt="" src={src} />}
      <AvatarFallback
        className={cn(
          "font-semibold text-[length:inherit]",
          modern ? "bg-cuw-surface text-cuw-ink" : swatches[color],
        )}
      >
        {fallback ?? initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
