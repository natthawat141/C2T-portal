import wordmark from "@c2t/brand/c2t-wordmark.svg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import { PersonAvatar } from "@/components/common/PersonAvatar";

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
  const size = small ? "size-9 text-sm" : "size-11 text-base";
  if (!team) return <PersonAvatar name={name} src={src} className={size} />;
  return (
    <Avatar className={size}>
      <AvatarImage
        src={wordmark}
        className="bg-cuw-blue-soft object-contain p-1.5"
        alt=""
      />
      <AvatarFallback className="text-sm font-semibold">
        {initials(name)}
      </AvatarFallback>
    </Avatar>
  );
}
