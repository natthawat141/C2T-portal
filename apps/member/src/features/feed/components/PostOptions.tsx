import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useState } from "react";
import { Link } from "react-router";
import { Ellipsis, Flag, Trash2, Pencil, UserRound } from "lucide-react";
import { communityApi, type FeedPost } from "@/api/community";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { socialCopy } from "@/i18n/social";
import { communityCopy, feedText } from "@/i18n/community";
import { SocialDialog, ReportDialog } from "@/components/common/SocialDialog";

export function PostOptions({
  entry,
  update,
  remove,
  disabled,
}: {
  entry: FeedPost;
  update: (post: FeedPost) => void;
  remove: () => void;
  disabled: boolean;
}) {
  const { language } = useI18n();
  const t = socialCopy[language];
  const [menu, setMenu] = useState<"menu" | "edit" | "delete" | "reportPost">();
  const [draft, setDraft] = useState("");
  const [status, setStatus] = useState<"idle" | "busy" | "error">("idle");
  const [discard, setDiscard] = useState(false);
  const changed = menu === "edit" && draft !== entry.text;
  const discardEdit = {
    en: "Discard changes to this post?",
    th: "ทิ้งการแก้ไขโพสต์นี้หรือไม่",
    zh: "放弃对此动态的修改吗？",
  }[language];
  useUnsavedChanges(changed, discardEdit);
  const close = () => {
    setDiscard(false);
    setMenu(undefined);
    setStatus("idle");
  };
  async function save() {
    setStatus("busy");
    try {
      if (menu === "delete") {
        await communityApi.deletePost(entry.id);
        remove();
      } else update(await communityApi.editPost(entry.id, draft.trim()));
      close();
    } catch {
      setStatus("error");
    }
  }
  const busy = status === "busy";
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="-mr-1 ml-auto size-11 shrink-0 rounded-full text-cuw-navy"
        aria-haspopup="dialog"
        aria-expanded={Boolean(menu)}
        aria-label={t.menu + " · " + entry.author}
        disabled={disabled}
        onClick={() => {
          setDraft(entry.text);
          setMenu("menu");
        }}
      >
        <Ellipsis className="size-6" aria-hidden />
      </Button>
      {discard ? (
        <SocialDialog
          title={discardEdit}
          close={() => setDiscard(false)}
          cancel={t.keepWriting}
        >
          <Button variant="destructive" onClick={close}>
            {
              { en: "Discard changes", th: "ทิ้งการแก้ไข", zh: "放弃修改" }[
                language
              ]
            }
          </Button>
        </SocialDialog>
      ) : menu === "reportPost" ? (
        <ReportDialog
          kind="feed"
          id={entry.id}
          name={entry.author}
          close={close}
        />
      ) : (
        menu && (
          <SocialDialog
            title={t[menu]}
            close={changed ? () => setDiscard(true) : close}
            busy={busy}
            cancel={menu === "delete" ? t.keep : undefined}
          >
            <p className="text-[15px] text-cuw-secondary">
              {entry.author} · {t[entry.audience]}
            </p>
            {menu === "menu" && (
              <>
                {entry.text && (
                  <p className="line-clamp-3">{feedText(entry, language)}</p>
                )}
                {entry.mine ? (
                  <>
                    <Button
                      variant="outline"
                      className="min-h-12 gap-2 text-base"
                      onClick={() => setMenu("edit")}
                    >
                      <Pencil aria-hidden className="size-5" />
                      {t.edit}
                    </Button>
                    <Button
                      variant="ghost"
                      className="min-h-12 gap-2 text-base text-cuw-red-text"
                      onClick={() => setMenu("delete")}
                    >
                      <Trash2 aria-hidden className="size-5" />
                      {t.delete}
                    </Button>
                  </>
                ) : (
                  <>
                    {entry.authorId && (
                      <Button
                        asChild
                        variant="outline"
                        className="min-h-12 gap-2 text-base"
                      >
                        <Link
                          to={`/members/${encodeURIComponent(entry.authorId)}`}
                        >
                          <UserRound aria-hidden className="size-5" />
                          {t.view}
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      className="min-h-12 gap-2 text-base"
                      onClick={() => setMenu("reportPost")}
                    >
                      <Flag aria-hidden className="size-5" />
                      {t.reportPost}
                    </Button>
                  </>
                )}
              </>
            )}
            {menu === "edit" && (
              <>
                <Textarea
                  rows={4}
                  className="max-h-64 text-base"
                  aria-label={t.edit}
                  maxLength={1000}
                  disabled={busy}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <Button
                  className="min-h-12 text-base"
                  disabled={busy || (!draft.trim() && !entry.hasPhoto)}
                  onClick={save}
                >
                  {t.save}
                </Button>
              </>
            )}
            {menu === "delete" && (
              <>
                <p>{t.deleteHint}</p>
                <Button
                  variant="destructive"
                  className="min-h-12 text-base"
                  disabled={busy}
                  onClick={save}
                >
                  {t.confirmDelete}
                </Button>
              </>
            )}
            {status === "error" && (
              <p role="alert" className="text-cuw-red-text">
                {communityCopy[language].saveError}
              </p>
            )}
          </SocialDialog>
        )
      )}
    </>
  );
}
