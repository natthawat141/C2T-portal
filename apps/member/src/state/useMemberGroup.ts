import { createContext, useContext, useState } from "react";
import { communityApi, type MemberGroup } from "@/api/community";
import type { ChatThread } from "@/shared/models";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export function useGroupResource() {
  const resource = useProgrammeResource(communityApi.getGroup, true);
  const group =
    resource.result && "value" in resource.result
      ? resource.result.value
      : null;
  const [seenGroup, markSeen] = useState<string>();
  return { ...resource, group, seenGroup, markSeen };
}

export const MemberGroupContext = createContext<ReturnType<
  typeof useGroupResource
> | null>(null);

export function useMemberGroup() {
  const value = useContext(MemberGroupContext);
  if (!value) throw new Error("Member group context is missing");
  return value;
}

// Private chats created by members are independent of course team allocation.
export function visibleRooms(rooms: ChatThread[], group: MemberGroup | null) {
  return rooms.filter(
    (room) =>
      room.kind !== "subgroup" ||
      room.participants ||
      room.id === group?.chatThreadId,
  );
}
