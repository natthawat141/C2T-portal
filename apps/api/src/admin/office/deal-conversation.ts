import type {
  ChatPost,
  ChatThread,
  CommandResponse,
  Need,
  OfficeAttachment,
} from "@c2t/types/office";
import {
  canJoinDealChat,
  dealChatAccess,
  dealRoomScope,
  type DealMeta,
} from "./deal-access.js";
import { storeChatMedia } from "./attachments.js";
import { type Ctx, check, found, fresh, now, uid } from "./facts.js";
import type { Input } from "./input.js";

type Room = { id: string; deal: string; scope: string; sequence: number };
type Post = {
  id: string;
  room: string;
  sequence: number;
  role: string;
  name: string;
  at: string;
  text: string;
  quote?: string;
  file?: OfficeAttachment;
  stickerId?: string;
};

const marker = (c: Ctx, room: Room) => room.id + ":" + c.a.role;

async function currentRoom(c: Ctx, id: string) {
  const room = c.f.list<Room>("dealRoom").find((r) => r.id === id);
  check(room);
  const access = await dealChatAccess(c, room.deal);
  check(room.scope === access.chatScope);
  return room;
}

export async function checkConversationFile(
  c: Ctx,
  postId: string,
  fileId: string,
) {
  const post = c.f.get<Post>("dealPost", postId);
  check(post?.file?.id === fileId);
  await currentRoom(c, post.room);
}

// Never derive a room from a direct conversation. An assigned deal, its current
// participants and the member's active sharing permission are all required.
export async function dealConversation(
  c: Ctx,
  action: string,
  p: Input,
): Promise<CommandResponse> {
  let room: Room;
  const { f, a } = c;
  if (action === "conversation.open") {
    check(a.role === "R");
    const deal = p.id("deal");
    const access = await dealChatAccess(c, deal);
    fresh(
      access.version === p.num("version", 0, 1e9) &&
        p.id("owner") === access.owner,
      "ผู้รับหรือข้อมูลดีลเปลี่ยนแล้ว กรุณาตรวจอีกครั้ง",
    );
    fresh(
      f.get<Room>("dealRoom", deal)?.scope !== access.chatScope,
      "มีห้องคุยเรื่องนี้แล้ว โปรดเปิดห้องเดิม",
    );
    room = { id: "bd." + uid(), deal, scope: access.chatScope, sequence: 0 };
  } else {
    room = await currentRoom(c, p.id("room"));
    if (action === "conversation.read") {
      const post = f.get<Post>("dealPost", p.id("last"));
      check(post?.room === room.id);
      const key = marker(c, room);
      if ((f.get<number>("dealRead", key) ?? 0) < post.sequence)
        f.set("dealRead", key, post.sequence);
      return { message: "" };
    }
    check(action === "conversation.send");
  }
  const quote = p.id("quote", true);
  if (quote) check(f.get<Post>("dealPost", quote)?.room === room.id);
  const text = p.text(
    "text",
    3000,
    action !== "conversation.open" && (!!p.raw.file || !!p.raw.stickerId),
  );
  const id = uid();
  const media = await storeChatMedia(c, "conversation." + id, p);
  const sequence = room.sequence + 1;
  f.set<Post>("dealPost", id, {
    id,
    room: room.id,
    sequence,
    name: a.name,
    role: a.role,
    at: now(),
    quote,
    ...media,
    text: text || (media.stickerId ? "สติกเกอร์" : found(media.file).name),
  });
  f.set<Room>("dealRoom", room.deal, { ...room, sequence });
  f.set("dealRead", marker(c, room), sequence);
  return {
    id,
    message: action === "conversation.open" ? "เปิดห้องร่วมกับสมาชิกและ BD แล้ว" : "",
  };
}

type Party = { id: string; status: string; rmGrantId: string | null };
type DealRow = {
  id: string;
  enrollmentId: string;
  topic: string;
  ownerId: string | null;
  stage: string;
};

export function dealThreads(
  c: Ctx,
  people: ReadonlyMap<string, Party>,
  deals: DealRow[],
): ChatThread[] {
  const { f, a } = c;
  const postsByRoom = new Map<string, Post[]>();
  for (const post of f.list<Post>("dealPost")) {
    const list = postsByRoom.get(post.room) ?? [];
    list.push(post);
    postsByRoom.set(post.room, list);
  }
  const threads: ChatThread[] = [];
  for (const row of deals) {
    const room = f.get<Room>("dealRoom", row.id);
    if (!room) continue;
    const person = people.get(row.enrollmentId);
    const meta = f.get<DealMeta>("deal", row.id);
    const need = meta && f.get<Need>("need", meta.need);
    if (
      !row.ownerId ||
      !person?.rmGrantId ||
      !meta ||
      !need ||
      need.deal !== row.id ||
      need.person !== person.id ||
      room.scope !== dealRoomScope(meta, row.ownerId, person.rmGrantId) ||
      !canJoinDealChat(
        c,
        person,
        need,
        meta,
        row.ownerId,
        meta.stage ?? row.stage,
      )
    )
      continue;
    const messages = (postsByRoom.get(room.id) ?? []).sort(
      (x, y) => x.sequence - y.sequence,
    );
    const read = f.get<number>("dealRead", marker(c, room)) ?? 0;
    const posts = messages.map((post): ChatPost => {
      const quoted = post.quote
        ? f.get<Post>("dealPost", post.quote)
        : undefined;
      return {
        id: post.id,
        at: post.at,
        staff: post.role !== "M",
        self: post.role === a.role,
        name:
          post.name +
          (post.role === "R" ? " · RM" : post.role === "B" ? " · BD" : ""),
        text: post.text,
        file: post.file,
        stickerId: post.stickerId,
        quote:
          quoted?.room === room.id
            ? {
                id: quoted.id,
                text: quoted.text.slice(0, 150),
                name: quoted.name,
              }
            : undefined,
      };
    });
    const rm = c.staff.find((s) => s.id === person.rmGrantId)?.name;
    const bd = c.staff.find(
      (s) => s.account === row.ownerId && s.role === "B",
    )?.name;
    threads.push({
      id: room.id,
      kind: "deal",
      name: row.topic,
      dealId: a.role === "M" ? undefined : row.id,
      subtitle: [rm + " · RM", bd + " · BD"].join(" / "),
      size: 3,
      revision: room.sequence,
      posts,
      unread: messages.filter(
        (post) => post.sequence > read && post.role !== a.role,
      ).length,
      last: posts.at(-1)?.at ?? "",
      awaiting: false,
    });
  }
  return threads;
}
