import { Avatar } from "@mantine/core";
import { UsersRound, MessagesSquare } from "lucide-react";
import type { TeamGroup, TeamPeer } from "@c2t/types/office";
import { StaffAvatar } from "./StaffAvatar";

export function TeamIdentity({
  target,
  size = 34,
}: {
  target: TeamPeer | TeamGroup;
  size?: number;
}) {
  if (!("kind" in target))
    return (
      <StaffAvatar name={target.name} avatar={target.avatar} size={size} />
    );
  const all = target.kind === "all";
  const Icon = all ? MessagesSquare : UsersRound;
  return (
    <Avatar aria-hidden radius="xl" color={all ? "blue" : "teal"} size={size}>
      <Icon size={size * 0.52} />
    </Avatar>
  );
}
