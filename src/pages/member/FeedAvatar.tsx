import wordmark from "@/assets/brand/c2t-wordmark.svg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";

const avatarColors = [
  "bg-[#fae8df] text-[#843b25]",
  "bg-[#dbece7] text-[#21574d]",
  "bg-[#eee6f5] text-[#5f4076]",
  "bg-[#fff0cd] text-[#765018]",
];

export function FeedAvatar({
  name,
  src,
  small = false,
  team = false,
}: {
  name: string;
  src?: string;
  small?: boolean;
  team?: boolean;
}) {
  const tint = avatarColors[(name.charCodeAt(0) || 0) % avatarColors.length];
  return (
    <Avatar className={small ? "size-9" : "size-11"}>
      {team ? (
        <AvatarImage
          src={wordmark}
          className="bg-cuw-blue-soft object-contain p-1.5"
          alt=""
        />
      ) : (
        src && <AvatarImage src={src} alt="" />
      )}
      <AvatarFallback className={cn("text-sm font-semibold", tint)}>
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
