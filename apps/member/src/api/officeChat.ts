import { PortalApiError } from "@c2t/api-client";
import { loadOfficeMember, postOfficeMember } from "./officeSession";
import { asMemberThread } from "./chatProjection";

// Home, notifications and settings share the member inbox projection.
// The conversation itself uses chat.send and room.send with the current grant.
export async function officeChatRequest<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const method = options.method ?? "GET";
  options.signal?.throwIfAborted();
  const data = await loadOfficeMember();
  options.signal?.throwIfAborted();
  const rooms = data.chat?.threads ?? [];
  if (path === "/chat/threads" && method === "GET") {
    return rooms.map(asMemberThread) as T;
  }
  if (path === "/chat/members" && method === "GET") {
    return (data.chat?.contacts ?? []).map(({ id, name }) => ({
      id,
      displayName: name,
    })) as T;
  }
  const mute = /^\/chat\/threads\/([^/]+)\/mute$/.exec(path);
  if (mute && method === "PUT") {
    const id = decodeURIComponent(mute[1]);
    const thread = rooms.find(
      (t) =>
        t.id === id && t.kind !== "direct" && t.kind !== "deal" && !t.invited,
    );
    if (!thread) throw new PortalApiError(403);
    const { muted } = JSON.parse(String(options.body));
    if (typeof muted !== "boolean") throw new PortalApiError(400);
    await postOfficeMember(data, "room.mute", { room: id, muted });
    return asMemberThread({ ...thread, muted }) as T;
  }
  throw new PortalApiError(404);
}
