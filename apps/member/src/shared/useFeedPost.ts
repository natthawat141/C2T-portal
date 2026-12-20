import { useRef, useState } from "react";
import type { FeedPost, FeedReaction } from "./models";

type FeedActions = {
  setLiked: (
    id: string,
    liked: boolean,
    type: FeedReaction,
  ) => Promise<FeedPost>;
  postComment: (id: string, text: string) => Promise<FeedPost>;
};

// Compute the optimistic preview without modifying the last confirmed post.
function withReaction(post: FeedPost, type: FeedReaction): FeedPost {
  const reaction = post.reaction === type ? undefined : type;
  const counts = { ...post.reactionCounts };
  if (post.reaction) counts[post.reaction]--;
  if (reaction) counts[reaction]++;
  return {
    ...post,
    reaction,
    reactionCounts: counts,
    liked: Boolean(reaction),
    likeCount: counts.like + counts.love + counts.applause,
  };
}

export function useFeedPost(post: FeedPost, api: FeedActions) {
  const [entry, setEntry] = useState(post);
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState<FeedReaction | "comment">();
  const [error, setError] = useState<"reaction" | "comment">();
  const locked = useRef(false);

  async function save(action: FeedReaction | "comment") {
    const text = comment.trim();
    if (locked.current || (action === "comment" && !text)) return;
    locked.current = true;
    setError(undefined);
    setPending(action);
    try {
      if (action === "comment") {
        setEntry(await api.postComment(entry.id, text));
        setComment("");
      } else {
        setEntry(
          await api.setLiked(entry.id, entry.reaction !== action, action),
        );
      }
    } catch {
      setError(action === "comment" ? "comment" : "reaction");
    } finally {
      setPending(undefined);
      locked.current = false;
    }
  }

  return {
    entry:
      pending && pending !== "comment" ? withReaction(entry, pending) : entry,
    update: setEntry,
    comment,
    setComment,
    pending,
    error,
    save,
  };
}
