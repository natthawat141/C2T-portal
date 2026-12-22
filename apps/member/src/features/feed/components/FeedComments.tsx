import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { Link } from "react-router";
import type { FeedComment } from "@/api/community";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import { useIsDesktop } from "@/hooks/useMediaQuery";
import { useI18n } from "@/i18n";
import { communityCopy, feedText, formatCommunityDate } from "@/i18n/community";
import { useSession } from "@/state/session";
import { FeedAvatar } from "./FeedAvatar";
import { useFeedViewport } from "../hooks/useFeedViewport";
import type { useFeedPost } from "@/shared/useFeedPost";

function Comment({ item }: { item: FeedComment }) {
  const { language } = useI18n();
  const { session } = useSession();
  const profile = item.mine
    ? "/account"
    : item.authorId
      ? "/members/" + encodeURIComponent(item.authorId)
      : undefined;
  return (
    <li className="relative flex min-w-0 items-start gap-2.5">
      <FeedAvatar
        name={item.author}
        src={item.mine ? session.profile?.avatarUrl : item.avatarUrl}
        small
      />
      <div className="min-w-0 rounded-[20px] bg-cuw-surface px-3.5 py-2 text-base leading-[1.55] [overflow-wrap:anywhere]">
        <div className="flex flex-wrap items-center gap-x-2">
          <span className="font-semibold text-cuw-navy">
            {profile ? (
              <Link
                className="-my-2 flex min-h-11 min-w-11 items-center hover:underline after:absolute after:top-0 after:left-0 after:size-11"
                to={profile}
              >
                {item.author}
              </Link>
            ) : (
              item.author
            )}
          </span>
          <time
            dateTime={item.createdAt}
            className="text-sm text-cuw-secondary"
          >
            {formatCommunityDate(item.createdAt, language, {
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </time>
        </div>
        <p className="whitespace-pre-wrap text-cuw-ink">
          {feedText(item, language)}
        </p>
      </div>
    </li>
  );
}

export function FeedComments({
  post,
  children,
}: {
  post: ReturnType<typeof useFeedPost>;
  children: ReactNode;
}) {
  const { entry, comment, setComment, pending, save, error } = post;
  const { t, language } = useI18n();
  const copy = communityCopy[language];
  const { session } = useSession();
  const viewer = session.profile;
  const viewerName = viewer?.displayName || viewer?.registeredName || "";
  const [open, setOpen] = useState(false);
  const host = useRef<HTMLDivElement>(null);
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const scrollArea = useRef<HTMLDivElement>(null);
  const panel = useFeedViewport();
  const desktop = useIsDesktop();
  const total = entry.comments.length;
  const latest = entry.comments.at(-1);
  const sending = pending === "comment";
  useUnsavedChanges(
    Boolean(comment.trim()),
    {
      en: "Discard the comment you have not posted?",
      th: "ทิ้งความคิดเห็นที่ยังไม่ได้ส่งหรือไม่",
      zh: "放弃尚未发布的评论吗？",
    }[language],
  );

  useEffect(() => {
    if (!open) return;
    if (desktop) {
      input.current?.focus({ preventScroll: true });
      input.current?.scrollIntoView({ block: "nearest" });
    } else if (scrollArea.current) {
      scrollArea.current.scrollTop = scrollArea.current.scrollHeight;
    }
  }, [open, desktop, total]);

  function showComments(next: boolean) {
    setContainer(next ? host.current : null);
    setOpen(next);
  }

  const discussion = (open || container) && (
    <>
      <div
        ref={scrollArea}
        className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-4 py-3 sm:px-5"
      >
        {total ? (
          <ul
            className="space-y-4"
            aria-live="polite"
            aria-relevant="additions"
          >
            {entry.comments.map((item) => (
              <Comment key={item.id} item={item} />
            ))}
          </ul>
        ) : (
          <p className="grid h-full place-items-center py-3 text-base text-cuw-secondary">
            {copy.noComments}
          </p>
        )}
      </div>
      <div className="shrink-0 border-t border-cuw-line px-3 pt-2.5 pb-[max(.625rem,env(safe-area-inset-bottom))] sm:px-5">
        {error === "comment" && (
          <p role="alert" className="pb-2 text-base text-cuw-red-text">
            {copy.saveError}
          </p>
        )}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void save("comment");
          }}
          className="flex items-end gap-2"
        >
          <div className="py-1.5">
            <FeedAvatar name={viewerName} src={viewer?.avatarUrl} small />
          </div>
          <Textarea
            ref={input}
            aria-label={copy.writeComment}
            placeholder={copy.writeComment}
            maxLength={600}
            required
            value={comment}
            readOnly={sending}
            onChange={(event) => setComment(event.target.value)}
            onKeyDown={(event) => {
              if (
                (event.ctrlKey || event.metaKey) &&
                event.key === "Enter" &&
                !event.nativeEvent.isComposing
              ) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
            rows={1}
            className="max-h-[min(9rem,30dvh)] min-h-12 min-w-0 flex-1 scroll-mb-28 rounded-[24px] border-transparent bg-[var(--surface-subtle)] px-3.5 py-2.5 text-base placeholder:text-cuw-secondary"
          />
          <Button
            type="submit"
            size="icon"
            aria-label={sending ? copy.commentPosting : copy.postComment}
            className="size-12 shrink-0 rounded-full"
            disabled={!!pending || !comment.trim()}
          >
            {sending ? (
              <Spinner aria-hidden className="size-5" />
            ) : (
              <Send aria-hidden className="size-5" />
            )}
          </Button>
        </form>
      </div>
    </>
  );

  return (
    <div ref={host}>
      <div className="post-actions mx-2 flex flex-wrap items-center justify-between gap-y-1 border-t border-cuw-line py-1.5 sm:mx-4">
        {children}
        <Button
          ref={trigger}
          type="button"
          variant="ghost"
          aria-label={copy.comments + " · " + total}
          aria-expanded={open}
          aria-haspopup={desktop ? undefined : "dialog"}
          aria-controls={open ? "comments-" + entry.id : undefined}
          className="min-h-11 min-w-11 gap-1.5 rounded-full px-1.5 text-[15px] text-cuw-blue aria-expanded:bg-cuw-blue-soft min-[380px]:px-2.5 sm:px-3 sm:text-base"
          onClick={() => showComments(!open)}
        >
          <MessageCircle aria-hidden className="size-[22px]" />
          <span className="hidden sm:inline">{copy.comment}</span>
          <span className="sm:hidden">{copy.comments}</span>
          {total > 0 && total}
        </Button>
      </div>
      {(error === "reaction" || (error === "comment" && !open)) && (
        <p role="alert" className="px-4 pb-3 text-base text-cuw-red-text">
          {copy.saveError}
        </p>
      )}
      {latest && !(desktop && open) && (
        <button
          type="button"
          className="flex min-h-11 w-full items-start gap-2.5 px-4 pt-1 pb-4 text-left text-base leading-[1.6] hover:bg-cuw-surface sm:px-5"
          onClick={() => showComments(true)}
        >
          <FeedAvatar
            name={latest.author}
            src={latest.mine ? viewer?.avatarUrl : latest.avatarUrl}
            small
          />
          <span className="line-clamp-2 min-w-0 self-center rounded-[20px] bg-cuw-surface px-3.5 py-2 text-cuw-ink [overflow-wrap:anywhere]">
            <strong className="mr-2 font-semibold text-cuw-navy">
              {latest.author}
            </strong>
            {feedText(latest, language)}
          </span>
        </button>
      )}
      {desktop
        ? open && (
            <div
              id={"comments-" + entry.id}
              className="border-t border-cuw-line"
            >
              {discussion}
            </div>
          )
        : container && (
            <Drawer
              container={container}
              open={open}
              onOpenChange={setOpen}
              repositionInputs={false}
            >
              <DrawerContent
                ref={panel}
                id={"comments-" + entry.id}
                aria-describedby={undefined}
                className="min-h-[min(20rem,var(--editor-height,100dvh))] data-[vaul-drawer-direction=bottom]:bottom-[var(--editor-bottom,0px)] data-[vaul-drawer-direction=bottom]:mt-0 data-[vaul-drawer-direction=bottom]:max-h-[min(80dvh,var(--editor-height,100dvh))] data-[vaul-drawer-direction=bottom]:rounded-t-3xl [&>div:first-child]:mt-2.5 [&>div:first-child]:w-12 [&>div:first-child]:bg-cuw-line"
                onCloseAutoFocus={(event) => {
                  event.preventDefault();
                  // The sheet also unmounts when switching to an inline desktop discussion.
                  if (open) return;
                  setContainer(null);
                  trigger.current?.focus({ preventScroll: true });
                }}
              >
                <header className="flex shrink-0 items-center justify-between border-b border-cuw-line py-1 pr-2 pl-4">
                  <DrawerTitle className="text-lg font-semibold text-cuw-navy">
                    {copy.comments} · {total}
                  </DrawerTitle>
                  <DrawerClose asChild>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t.common.close}
                      className="size-11 rounded-full text-cuw-navy"
                    >
                      <X aria-hidden className="size-6" />
                    </Button>
                  </DrawerClose>
                </header>
                {discussion}
              </DrawerContent>
            </Drawer>
          )}
    </div>
  );
}
