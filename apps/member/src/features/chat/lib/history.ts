import { chatApi, type ChatMessage, type ChatMessagePage } from "@/api/portal";

export function mergeById(previous: ChatMessage[], updates: ChatMessage[]) {
  const map = new Map(previous.map((item) => [item.id, item]));
  for (const item of updates) map.set(item.id, item);
  return [...map.values()];
}

// A poll may be many pages ahead of the screen. Commit the entire gap together,
// otherwise an interrupted fetch can leave an invisible hole behind the cursor.
export async function loadMessageWindow(
  threadId: string,
  previous: ChatMessage[],
  signal: AbortSignal,
): Promise<ChatMessagePage> {
  const newest = await chatApi.listMessages(threadId, undefined, signal);
  const hidden = new Set(newest.hiddenIds);
  const anchor =
    previous
      .slice()
      .reverse()
      .find((item) => !hidden.has(item.id))?.id ?? newest.firstUnreadId;
  const pages = [newest.items];
  let page = newest;
  const visited = new Set<string>();
  while (
    anchor &&
    page.nextCursor &&
    !page.items.some((item) => item.id === anchor)
  ) {
    if (visited.has(page.nextCursor))
      throw new Error("Repeated history cursor");
    visited.add(page.nextCursor);
    page = await chatApi.listMessages(threadId, page.nextCursor, signal);
    pages.push(page.items);
  }
  return {
    ...newest,
    items: pages.reverse().flat(),
    nextCursor: page.nextCursor,
    hiddenIds: page.hiddenIds,
    recalledIds: page.recalledIds,
  };
}
