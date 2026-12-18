import { Link } from "react-router";
import { ChevronDown, Check } from "lucide-react";
import { socialCopy } from "@/i18n/social";
import { SocialDialog } from "./SocialDialog";
import { PostOptions } from "./PostOptions";
import type { Audience } from "@/api/community";
import { useRef, useState, type FormEvent } from "react";
import {
  Heart,
  ImagePlus,
  LockKeyhole,
  MessageCircle,
  Send,
  ThumbsUp,
  X,
} from "lucide-react";
import {
  communityApi,
  type FeedPost,
  type FeedReaction,
} from "@/api/community";
import wordmark from "@/assets/brand/c2t-wordmark.svg";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { communityCopy, feedText, formatCommunityDate } from "@/i18n/community";
import { initials } from "@/lib/initials";
import { cn } from "@/lib/utils";
import { useSession } from "@/state/session";
import { NetworkNav } from "./CommunityContent";
import { FeedPhoto } from "./FeedPhoto";
import { prepareFeedPhoto } from "./prepareFeedPhoto";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

const avatarColors = [
  "bg-[#fae8df] text-[#843b25]",
  "bg-[#dbece7] text-[#21574d]",
  "bg-[#eee6f5] text-[#5f4076]",
  "bg-[#fff0cd] text-[#765018]",
];

function FeedAvatar({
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

const reactions = ["like", "love", "applause"] as const;

function ReactionIcon({ type }: { type: FeedReaction }) {
  if (type === "applause")
    return (
      <span aria-hidden="true" className="text-[19px] leading-none">
        👏
      </span>
    );
  if (type === "love")
    return (
      <Heart
        aria-hidden="true"
        className="size-5 fill-[#d84e63] text-[#d84e63]"
      />
    );
  return (
    <ThumbsUp
      aria-hidden="true"
      className="size-5 text-cuw-blue group-aria-pressed/button:fill-cuw-blue"
    />
  );
}

export function FeedEntry({
  post,
  remove = () => {},
}: {
  post: FeedPost;
  remove?: () => void;
}) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const t = socialCopy[language];
  const [entry, setEntry] = useState(post);
  const [showComments, setShowComments] = useState(false);
  const [comment, setComment] = useState("");
  const [mutation, setMutation] = useState<"like" | "comment" | null>(null);
  const [error, setError] = useState(false);
  const { session } = useSession();
  const viewer = session.profile;
  const viewerName = viewer?.displayName || viewer?.registeredName || "";
  const visibleComments = showComments
    ? entry.comments
    : entry.comments.slice(-2);
  const commentField = useRef<HTMLTextAreaElement>(null);

  async function react(type: FeedReaction) {
    setError(false);
    setMutation("like");
    try {
      setEntry(
        await communityApi.setLiked(entry.id, entry.reaction !== type, type),
      );
    } catch {
      setError(true);
    } finally {
      setMutation(null);
    }
  }

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = comment.trim();
    if (!text || mutation) return;
    setError(false);
    setMutation("comment");
    try {
      setEntry(await communityApi.postComment(entry.id, text));
      setComment("");
    } catch {
      setError(true);
    } finally {
      setMutation(null);
    }
  }

  return (
    <article
      aria-label={entry.author}
      className="min-w-0 border-t-[6px] border-cuw-surface bg-white"
    >
      <header className="flex items-center gap-3 px-4 pt-4 sm:px-5">
        <FeedAvatar
          name={entry.author}
          src={entry.mine ? viewer?.avatarUrl : entry.avatarUrl}
          team={entry.id === "programme-news"}
        />
        <div className="min-w-0">
          <p className="text-base font-semibold text-cuw-navy [overflow-wrap:anywhere]">
            {entry.mine || entry.authorId ? (
              <Link
                className="hover:underline"
                to={
                  entry.mine
                    ? "/account"
                    : "/members/" + encodeURIComponent(entry.authorId!)
                }
              >
                {entry.author}
              </Link>
            ) : (
              entry.author
            )}
          </p>
          <div className="flex flex-wrap items-center gap-x-2 text-[13px] text-cuw-secondary">
            <time dateTime={entry.createdAt}>
              {formatCommunityDate(entry.createdAt, language, {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </time>
            <span className="inline-flex items-center gap-1">
              <LockKeyhole aria-hidden="true" className="size-3.5" />
              {t[entry.audience]}
              {entry.editedAt && " · " + t.edited}
            </span>
          </div>
        </div>
        <PostOptions
          entry={entry}
          update={setEntry}
          remove={remove}
          disabled={mutation !== null}
        />
      </header>
      {entry.text && (
        <p className="px-4 py-3 text-base leading-[1.65] whitespace-pre-wrap text-cuw-ink [overflow-wrap:anywhere] sm:px-5">
          {feedText(entry, language)}
        </p>
      )}
      {entry.hasPhoto && (
        <div className={cn(!entry.text && "mt-3")}>
          <FeedPhoto id={entry.id} author={entry.author} />
        </div>
      )}
      <div className="mx-2 flex flex-wrap items-center justify-between gap-y-1 border-t border-cuw-line py-1.5 sm:mx-4">
        <div className="flex flex-wrap items-center gap-0.5">
          {reactions.map((type) => {
            const active = entry.reaction === type;
            const count = entry.reactionCounts[type];
            return (
              <Button
                key={type}
                type="button"
                variant="ghost"
                disabled={mutation !== null}
                onClick={() => react(type)}
                title={copy[type]}
                aria-label={`${type === "like" && active ? copy.unlike : copy[type]} · ${count}`}
                aria-pressed={active}
                className="min-h-11 min-w-11 gap-1 rounded-full px-2 text-[15px] tabular-nums aria-pressed:bg-cuw-blue-soft aria-pressed:font-semibold aria-pressed:text-cuw-blue aria-pressed:ring-1 aria-pressed:ring-cuw-blue/40 sm:gap-2 sm:px-3"
              >
                <ReactionIcon type={type} />
                <span className="hidden sm:inline">{copy[type]}</span>
                {count > 0 && count}
              </Button>
            );
          })}
        </div>
        <Button
          type="button"
          variant="ghost"
          aria-label={`${copy.comments} · ${entry.comments.length}`}
          aria-expanded={showComments}
          aria-controls={`comments-${entry.id}`}
          className="min-h-11 gap-1.5 rounded-full px-2 text-[15px] sm:px-3"
          onClick={() => {
            setShowComments(!showComments);
            if (!showComments)
              requestAnimationFrame(() => commentField.current?.focus());
          }}
        >
          <MessageCircle aria-hidden="true" className="size-5" />
          <span className="hidden sm:inline">{copy.comment}</span>
          <span className="sm:hidden">{copy.comments}</span>
          {entry.comments.length > 0 && entry.comments.length}
        </Button>
      </div>
      <div
        id={`comments-${entry.id}`}
        hidden={!showComments && visibleComments.length === 0}
        className="space-y-3 border-t border-cuw-line px-3 py-3 sm:px-5"
      >
        {visibleComments.length > 0 && (
          <ul className="space-y-2.5">
            {visibleComments.map((item) => (
              <li key={item.id} className="flex min-w-0 items-start gap-2.5">
                <FeedAvatar
                  name={item.author}
                  src={item.mine ? viewer?.avatarUrl : item.avatarUrl}
                  small
                />
                <div className="min-w-0 rounded-[18px] bg-[var(--surface-subtle)] px-3.5 py-2 text-[15px] leading-[1.6] [overflow-wrap:anywhere]">
                  <p className="font-semibold text-cuw-navy">
                    {item.authorId ? (
                      <Link
                        to={
                          item.mine
                            ? "/account"
                            : "/members/" + encodeURIComponent(item.authorId)
                        }
                      >
                        {item.author}
                      </Link>
                    ) : (
                      item.author
                    )}
                  </p>
                  <p className="whitespace-pre-wrap text-cuw-ink">
                    {feedText(item, language)}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
        {showComments && (
          <form onSubmit={submitComment} className="flex items-center gap-2">
            <FeedAvatar name={viewerName} src={viewer?.avatarUrl} small />
            <Textarea
              ref={commentField}
              aria-label={copy.writeComment}
              placeholder={copy.writeComment}
              maxLength={600}
              required
              value={comment}
              disabled={mutation === "comment"}
              onChange={(event) => setComment(event.target.value)}
              rows={1}
              className="max-h-48 min-h-11 min-w-0 flex-1 scroll-mb-28 rounded-[22px] border-transparent bg-[var(--surface-subtle)] px-3 py-2 text-base placeholder:text-cuw-secondary"
            />
            <Button
              type="submit"
              size="icon"
              aria-label={
                mutation === "comment" ? copy.commentPosting : copy.postComment
              }
              className="size-11 shrink-0 rounded-full"
              disabled={mutation !== null || !comment.trim()}
            >
              <Send aria-hidden="true" className="size-5" />
            </Button>
          </form>
        )}
      </div>
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-cuw-red-text">
          {copy.saveError}
        </p>
      )}
    </article>
  );
}

function Composer({ onPublished }: { onPublished: (post: FeedPost) => void }) {
  const { language } = useI18n();
  const copy = communityCopy[language];
  const { session } = useSession();
  const profile = session.profile;
  const name = profile?.displayName || profile?.registeredName || "";
  const t = socialCopy[language];
  const [audience, setAudience] = useState<Audience>("club");
  const [dialog, setDialog] = useState<"audience" | "discard">();
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<string>();
  const [status, setStatus] = useState<
    "idle" | "preparing" | "posting" | "saveError" | "photoError"
  >("idle");
  const picker = useRef<HTMLInputElement>(null);
  const busy = status === "posting" || status === "preparing";

  function clearDraft() {
    setPhoto(undefined);
    setDraft("");
    setAudience("club");
    setStatus("idle");
    setDialog(undefined);
  }
  async function pick(file: File) {
    setStatus("preparing");
    try {
      setPhoto(await prepareFeedPhoto(file));
      setStatus("idle");
    } catch {
      setStatus("photoError");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (busy || (!text && !photo)) return;
    setStatus("posting");
    try {
      onPublished(await communityApi.publishPost(text, photo, audience));
      clearDraft();
    } catch {
      setStatus("saveError");
    }
  }

  return (
    <section aria-label={copy.sharePost} className="bg-white pt-3.5 pb-2.5">
      <form onSubmit={submit} className="space-y-2.5">
        <div className="flex items-start gap-2.5 px-4 sm:px-5">
          <FeedAvatar name={name} src={profile?.avatarUrl} />
          <Textarea
            aria-label={copy.postText}
            placeholder={copy.prompt}
            value={draft}
            maxLength={1000}
            disabled={status === "posting"}
            onChange={(event) => setDraft(event.target.value)}
            rows={1}
            className="max-h-64 min-h-11 min-w-0 flex-1 rounded-[22px] border-transparent bg-[var(--surface-subtle)] py-2 text-base placeholder:text-cuw-secondary"
          />
          {(draft || photo) && (
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="size-11 rounded-full"
              aria-label={t.discard}
              disabled={busy}
              onClick={() => setDialog("discard")}
            >
              <X />
            </Button>
          )}
        </div>
        {photo && (
          <div className="relative overflow-hidden bg-cuw-surface">
            <img
              src={photo}
              alt={copy.photoPreview}
              className="max-h-72 w-full object-contain"
            />
            <Button
              type="button"
              variant="outline"
              size="icon"
              aria-label={copy.removePhoto}
              className="absolute top-2 right-2 size-11 rounded-full"
              disabled={busy}
              onClick={() => {
                setPhoto(undefined);
                setStatus("idle");
              }}
            >
              <X className="size-5" />
            </Button>
          </div>
        )}
        {status === "preparing" && (
          <p role="status" className="px-4 text-sm text-cuw-secondary">
            {copy.preparingPhoto}
          </p>
        )}
        {(status === "saveError" || status === "photoError") && (
          <p role="alert" className="px-4 text-sm text-cuw-red-text">
            {copy[status]}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-between gap-1 px-2 sm:px-4">
          <input
            ref={picker}
            type="file"
            hidden
            accept="image/jpeg,image/png,image/webp"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void pick(file);
            }}
          />
          <Button
            variant="ghost"
            type="button"
            disabled={busy}
            className="min-h-11 gap-1.5 rounded-full px-1 text-sm text-cuw-navy sm:px-2"
            onClick={() => picker.current?.click()}
          >
            <ImagePlus aria-hidden="true" className="size-5 text-cuw-green" />
            {copy.photo}
          </Button>
          <Button
            type="button"
            aria-label={t.audience + " · " + t[audience]}
            disabled={busy}
            onClick={() => setDialog("audience")}
            variant="ghost"
            className="min-h-11 gap-1 rounded-full px-1 text-[13px] text-cuw-secondary"
          >
            <LockKeyhole aria-hidden="true" className="size-3.5" />
            {t[audience]}
            <ChevronDown />
          </Button>
          <Button
            type="submit"
            aria-label={status === "posting" ? copy.publishing : copy.publish}
            className="min-h-11 rounded-full px-3 text-[15px] sm:px-6"
            disabled={busy || (!draft.trim() && !photo)}
          >
            {status === "posting" ? copy.publishing : copy.post}
          </Button>
        </div>
      </form>
      {dialog === "discard" && (
        <SocialDialog
          title={t.discard}
          close={() => setDialog(undefined)}
          cancel={t.keepWriting}
        >
          <p>{t.discardHint}</p>
          <Button variant="destructive" onClick={clearDraft}>
            {t.discard}
          </Button>
        </SocialDialog>
      )}
      {dialog === "audience" && (
        <SocialDialog title={t.audience} close={() => setDialog(undefined)}>
          {(["club", "friends"] as const).map((item) => (
            <Button
              key={item}
              variant="ghost"
              aria-pressed={item === audience}
              className="h-auto justify-between py-3 text-start whitespace-normal aria-pressed:bg-cuw-blue-soft"
              onClick={() => {
                setAudience(item);
                setDialog(undefined);
              }}
            >
              <span>
                {t[item]}
                <span className="block text-sm font-normal text-cuw-secondary">
                  {item === "club" ? t.clubHint : t.friendsHint}
                </span>
              </span>
              {item === audience && <Check />}
            </Button>
          ))}
        </SocialDialog>
      )}
    </section>
  );
}

function FeedTimeline({ initialPosts }: { initialPosts: FeedPost[] }) {
  const { language } = useI18n();
  const [posts, setPosts] = useState(initialPosts);
  return (
    <div className="min-w-0">
      <Composer
        onPublished={(post) => setPosts((current) => [post, ...current])}
      />
      {posts.length > 0 ? (
        posts.map((post) => (
          <FeedEntry
            key={post.id}
            post={post}
            remove={() =>
              setPosts((current) =>
                current.filter((item) => item.id !== post.id),
              )
            }
          />
        ))
      ) : (
        <div className="px-4 py-6">
          <p className="text-base text-cuw-secondary">
            {communityCopy[language].noPosts}
          </p>
        </div>
      )}
    </div>
  );
}

export function FeedPage() {
  const { language } = useI18n();
  const resource = useProgrammeResource(communityApi.listPosts);
  return (
    <>
      <NetworkNav title={communityCopy[language].feed} />
      <div className="mx-auto w-full max-w-[660px]">
        <ResourceBody resource={resource}>
          {(posts) => <FeedTimeline initialPosts={posts} />}
        </ResourceBody>
      </div>
    </>
  );
}
