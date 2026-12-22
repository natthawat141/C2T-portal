import { useState } from "react";
import { Link } from "react-router";
import { Heart, LockKeyhole, ThumbsUp } from "lucide-react";
import {
  communityApi,
  type FeedPost,
  type FeedReaction,
} from "@/api/community";
import { Button } from "@/components/ui/button";
import { LoadingPreview } from "@/shared/ui/LoadingPreview";
import { memberCopy } from "@/i18n/member";
import { FeedComments } from "../components/FeedComments";
import { useFeedPost } from "@/shared/useFeedPost";
import { socialCopy } from "@/i18n/social";
import { useI18n } from "@/i18n";
import { communityCopy, feedText, formatCommunityDate } from "@/i18n/community";
import { cn } from "@/lib/utils";
import { useSession } from "@/state/session";
import { FeedAvatar } from "../components/FeedAvatar";
import { FeedComposer } from "../components/FeedComposer";
import { PostOptions } from "../components/PostOptions";
import { FeedPhoto } from "../components/FeedPhoto";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

const reactions = ["like", "love", "applause"] as const;

function ReactionIcon({ type }: { type: FeedReaction }) {
  if (type === "applause")
    return (
      <span aria-hidden="true" className="text-[21px] leading-none">
        👏
      </span>
    );
  if (type === "love")
    return (
      <Heart
        aria-hidden="true"
        className="size-[22px] text-[#c03851] group-aria-pressed/button:fill-[#d84e63]"
      />
    );
  return (
    <ThumbsUp
      aria-hidden="true"
      className="size-[22px] text-cuw-blue group-aria-pressed/button:fill-cuw-blue"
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
  const postState = useFeedPost(post, communityApi);
  const { entry, pending, save, update } = postState;
  const { session } = useSession();
  const viewer = session.profile;
  const profileUrl = entry.mine
    ? "/account"
    : entry.authorId
      ? "/members/" + encodeURIComponent(entry.authorId)
      : undefined;
  const authorClass = "flex min-h-11 min-w-0 flex-1 items-center gap-3";
  const byline = (
    <>
      <FeedAvatar
        name={entry.author}
        src={entry.mine ? viewer?.avatarUrl : entry.avatarUrl}
        team={entry.id === "programme-news"}
      />
      <div className="min-w-0">
        <p className="text-base leading-snug font-semibold text-cuw-navy group-hover/author:underline [overflow-wrap:anywhere]">
          {entry.author}
        </p>
        <div className="flex flex-wrap items-center gap-x-2 text-sm leading-relaxed text-cuw-secondary">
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
          </span>
          {entry.editedAt && <span>{t.edited}</span>}
        </div>
      </div>
    </>
  );
  return (
    <article
      aria-label={entry.author}
      className="network-post relative min-w-0 bg-white before:absolute before:inset-x-4 before:top-0 before:h-px before:bg-cuw-line"
    >
      <header className="flex items-start gap-2 px-4 pt-5 sm:px-5">
        {profileUrl ? (
          <Link
            className={cn(authorClass, "group/author rounded-lg")}
            to={profileUrl}
          >
            {byline}
          </Link>
        ) : (
          <div className={authorClass}>{byline}</div>
        )}
        <PostOptions
          entry={entry}
          update={update}
          remove={remove}
          disabled={!!pending}
        />
      </header>
      {entry.text && (
        <p className="px-4 py-3 text-[17px] leading-[1.55] whitespace-pre-wrap text-cuw-ink [overflow-wrap:anywhere] sm:px-5">
          {feedText(entry, language)}
        </p>
      )}
      {entry.hasPhoto && (
        <div className={cn(!entry.text && "mt-3")}>
          <FeedPhoto id={entry.id} author={entry.author} />
        </div>
      )}
      <FeedComments post={postState}>
        <div className="flex flex-wrap items-center gap-1">
          {reactions.map((type) => {
            const active = entry.reaction === type;
            const count = entry.reactionCounts[type];
            return (
              <Button
                key={type}
                type="button"
                variant="ghost"
                aria-disabled={!!pending}
                onClick={() => save(type)}
                title={copy[type]}
                aria-label={`${type === "like" && active ? copy.unlike : copy[type]} · ${count}`}
                aria-pressed={active}
                className="min-h-11 min-w-11 gap-1 rounded-full px-1.5 text-base text-cuw-secondary tabular-nums aria-disabled:cursor-wait aria-pressed:bg-cuw-blue-soft aria-pressed:font-semibold aria-pressed:text-cuw-blue motion-safe:transition motion-safe:active:scale-90 min-[380px]:px-2.5 sm:gap-2 sm:px-3"
              >
                <ReactionIcon type={type} />
                <span className="hidden sm:inline">{copy[type]}</span>
                {count > 0 && count}
              </Button>
            );
          })}
        </div>
      </FeedComments>
    </article>
  );
}

function FeedTimeline({ initialPosts }: { initialPosts: FeedPost[] }) {
  const { language } = useI18n();
  const [posts, setPosts] = useState(initialPosts);
  return (
    <div className="network-feed min-w-0">
      <FeedComposer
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
    <div className="mx-auto w-full max-w-[660px]">
      <ResourceBody
        resource={resource}
        loadingPreview={
          <LoadingPreview kind="feed" label={memberCopy[language].loading} />
        }
      >
        {(posts) => <FeedTimeline initialPosts={posts} />}
      </ResourceBody>
    </div>
  );
}
