import type { OfficeAttachment } from "./office.js";
export const chatStickerIds = [
  "hello",
  "thanks",
  "ok",
  "great",
  "welcome",
  "yes",
  "meet",
  "cheers",
  "agree",
  "done",
  "nice",
  "bye",
] as const;
export type ChatPost = {
  stickerId?: string;
  id: string;
  at: string;
  name: string;
  staff: boolean;
  self: boolean;
  system?: boolean;
  text: string;
  quote?: { id: string; name: string; text: string };
  file?: OfficeAttachment;
  hidden?: boolean;
  links?: { page: "cases" | "needs"; id: string }[];
  event?: string;
  mentioned?: boolean;
  author?: string;
};
/** Legacy attachment-only messages used a generated filename as their body. */
export function chatCaption(
  post: Pick<ChatPost, "file" | "text" | "stickerId">,
) {
  if (
    post.file &&
    (post.text === post.file.name || post.text === "ไฟล์แนบ · " + post.file.name)
  )
    return "";
  if (post.stickerId && post.text === "สติกเกอร์") return "";
  return post.text;
}
export function chatPreviewText(
  post: Pick<ChatPost, "file" | "text" | "stickerId">,
  labels = {
    sticker: "สติกเกอร์",
    photo: "รูปภาพ",
    clip: "วิดีโอ",
    document: "ไฟล์",
  },
) {
  const caption = chatCaption(post);
  if (post.stickerId)
    return [labels.sticker, caption].filter(Boolean).join(" · ");
  if (!post.file) return caption;
  const { mime, name } = post.file;
  const media = mime.startsWith("image/")
    ? labels.photo
    : mime.startsWith("video/")
      ? labels.clip
      : undefined;
  return [media || labels.document, caption || (!media && name)]
    .filter(Boolean)
    .join(" · ");
}
/** Only quote media still present in the reader's own view of this thread. */
export function chatMediaQuotes(
  posts: ChatPost[],
  labels?: Parameters<typeof chatPreviewText>[1],
) {
  const previews = new Map<string, string>();
  for (const post of posts) {
    if (!post.hidden && (post.file || post.stickerId)) {
      previews.set(post.id, chatPreviewText(post, labels).slice(0, 150));
    }
  }
  return previews;
}
export type RoomPerson = {
  id: string;
  name: string;
  staff?: boolean;
  mutedTo?: string;
  helper?: boolean;
  removed?: boolean;
  joined?: string;
  owner?: boolean;
};
export type ChatThread = {
  id: string;
  name: string;
  kind: "direct" | "main" | "class" | "circle" | "deal";
  dealId?: string;
  posts: ChatPost[];
  unread: number;
  awaiting: boolean;
  waitingSince?: string;
  last: string;
  subtitle: string;
  person?: string;
  manager?: string;
  backup?: string;
  captain?: string;
  managerName?: string;
  backupName?: string;
  members?: RoomPerson[];
  pinned?: ChatPost;
  readOnly?: string;
  eligible?: number;
  size?: number;
  invited?: boolean;
  control?: boolean;
  manage?: boolean;
  invitedPeople?: string[];
  owner?: boolean;
  revision: number;
  invitable?: RoomPerson[];
  muted?: boolean;
  restricted?: boolean;
  leaderUntil?: string;
  frozen?: boolean;
  active?: boolean;
};
export type RoomReport = {
  id: string;
  room: string;
  label: string;
  message: string;
  state: "pending" | "resolved" | "appeal";
  reason: string;
  at: string;
  result?: string;
  decision?: string;
  evidence?: string;
  author?: string;
  judge?: string;
  canReview?: boolean;
  canAppeal?: boolean;
  byMe?: boolean;
  ownPost?: boolean;
  appeal?: string;
  version: number;
};
export type ChatData = {
  threads: ChatThread[];
  reports: RoomReport[];
  contacts: RoomPerson[];
  agents: RoomPerson[];
  allowCircles: boolean;
};
