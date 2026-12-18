import { useState } from "react";
import { Link } from "react-router";
import { Ellipsis, Flag, Trash2, Pencil, UserRound } from "lucide-react";
import { communityApi, type FeedPost } from "@/api/community";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { socialCopy } from "@/i18n/social";
import { communityCopy, feedText } from "@/i18n/community";
import { SocialDialog, ReportDialog } from "./SocialDialog";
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
  const close = () => {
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
        className="ml-auto size-11 shrink-0 rounded-full"
        aria-label={t.menu + " · " + entry.author}
        disabled={disabled}
        onClick={() => {
          setDraft(entry.text);
          setMenu("menu");
        }}
      >
        <Ellipsis />
      </Button>
      {menu === "reportPost" ? (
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
            close={close}
            busy={busy}
            cancel={menu === "delete" ? t.keep : undefined}
          >
            <p className="text-sm text-cuw-secondary">
              {entry.author} · {t[entry.audience]}
            </p>
            {menu === "menu" && (
              <>
                {entry.text && (
                  <p className="line-clamp-3">{feedText(entry, language)}</p>
                )}
                {entry.mine ? (
                  <>
                    <Button variant="outline" onClick={() => setMenu("edit")}>
                      <Pencil />
                      {t.edit}
                    </Button>
                    <Button
                      variant="ghost"
                      className="text-cuw-red-text"
                      onClick={() => setMenu("delete")}
                    >
                      <Trash2 />
                      {t.delete}
                    </Button>
                  </>
                ) : (
                  <>
                    {entry.authorId && (
                      <Button asChild variant="outline">
                        <Link
                          to={`/members/${encodeURIComponent(entry.authorId)}`}
                        >
                          <UserRound />
                          {t.view}
                        </Link>
                      </Button>
                    )}
                    <Button
                      variant="outline"
                      onClick={() => setMenu("reportPost")}
                    >
                      <Flag />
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
                  className="text-base"
                  aria-label={t.edit}
                  maxLength={1000}
                  disabled={busy}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                />
                <Button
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
                <Button variant="destructive" disabled={busy} onClick={save}>
                  {t.confirmDelete}
                </Button>
              </>
            )}
            {status === "error" && (
              <p role="alert">{communityCopy[language].saveError}</p>
            )}
          </SocialDialog>
        )
      )}
    </>
  );
}
