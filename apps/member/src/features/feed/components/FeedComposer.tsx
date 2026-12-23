import type { OfficeFeedScope } from "@/api/officePortal";
import { apiRequest } from "@/api/portal";
import { Input } from "@/components/ui/input";
import { ChoiceSelect } from "@/components/ui/select";
import { useRef, useState } from "react";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import {
  Check,
  ChevronDown,
  Crop,
  ImagePlus,
  LockKeyhole,
  X,
} from "lucide-react";
import { communityApi, type Audience, type FeedPost } from "@/api/community";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { communityCopy } from "@/i18n/community";
import { socialCopy } from "@/i18n/social";
import { useSession } from "@/state/session";
import { FeedAvatar } from "./FeedAvatar";
import { PhotoCropDialog } from "@/components/common/PhotoCropDialog";
import {
  cropTypes,
  profileOrPostPhoto,
  type PhotoSelection,
} from "@/components/common/photoCrop";
import { AppButton } from "@/shared/ui/AppButton";
import { useFeedViewport } from "../hooks/useFeedViewport";

const composerCopy = {
  th: {
    title: "สร้างโพสต์",
    subject: "หัวข้อโพสต์",
    prompt: "วันนี้อยากแบ่งปันอะไร",
    add: "เพิ่มรูปภาพ",
    change: "เปลี่ยนรูปภาพ",
  },
  en: {
    title: "Create post",
    subject: "Post title",
    prompt: "What would you like to share?",
    add: "Add photo",
    change: "Change photo",
  },
  zh: {
    title: "创建动态",
    subject: "动态标题",
    prompt: "今天想分享些什么？",
    add: "添加图片",
    change: "更换图片",
  },
};

function AudiencePicker({
  value,
  onChange,
  disabled,
}: {
  value: Audience;
  onChange: (value: Audience) => void;
  disabled: boolean;
}) {
  const { language } = useI18n();
  const t = socialCopy[language];
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          aria-label={t.audience + " · " + t[value]}
          disabled={disabled}
          variant="secondary"
          className="min-h-11 gap-2 rounded-full px-3 text-[15px] text-cuw-blue"
        >
          <LockKeyhole aria-hidden className="size-4" />
          {t[value]}
          <ChevronDown aria-hidden className="size-4" />
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        showCloseButton={false}
        className="max-h-[88dvh] gap-2 overflow-y-auto p-5 text-base text-cuw-navy max-md:top-auto max-md:bottom-0 max-md:max-w-none max-md:translate-y-0 max-md:rounded-b-none max-md:rounded-t-3xl max-md:pb-[max(1.25rem,env(safe-area-inset-bottom))]"
      >
        <DialogTitle className="mb-2 text-lg leading-relaxed font-semibold">
          {t.audience}
        </DialogTitle>
        {(["club", "friends"] as const).map((item) => (
          <DialogClose key={item} asChild>
            <Button
              variant="ghost"
              aria-pressed={item === value}
              className="h-auto justify-between rounded-xl px-3 py-3 text-start text-base whitespace-normal aria-pressed:bg-cuw-blue-soft aria-pressed:text-cuw-blue"
              onClick={() => onChange(item)}
            >
              <span>
                {t[item]}
                <span className="block text-[15px] font-normal text-cuw-secondary">
                  {item === "club" ? t.clubHint : t.friendsHint}
                </span>
              </span>
              {item === value && <Check aria-hidden className="size-5" />}
            </Button>
          </DialogClose>
        ))}
        <DialogClose asChild>
          <Button variant="ghost" className="min-h-11 text-base">
            {t.cancel}
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function FeedComposer({
  onPublished,
  scope,
  refresh,
}: {
  onPublished: (post: FeedPost) => void;
  scope?: OfficeFeedScope;
  refresh: () => void;
}) {
  const { language, t: ui } = useI18n();
  const copy = communityCopy[language];
  const labels = composerCopy[language];
  const t = socialCopy[language];
  const { session } = useSession();
  const profile = session.profile;
  const name = profile?.displayName || profile?.registeredName || "";
  const [open, setOpen] = useState(false);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [audience, setAudience] = useState<Audience>("club");
  const [title, setTitle] = useState("");
  const [target, setTarget] = useState("cohort");
  const subject = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [photo, setPhoto] = useState<{
    data: string;
    selection: PhotoSelection;
  }>();
  const [selection, setSelection] = useState<PhotoSelection>();
  const [status, setStatus] = useState<
    "idle" | "posting" | "saveError" | "photoError"
  >("idle");
  const picker = useRef<HTMLInputElement>(null);
  const photoButton = useRef<HTMLButtonElement>(null);
  const openedWithPhoto = useRef(false);
  const editor = useRef<HTMLTextAreaElement>(null);
  const panel = useFeedViewport();
  const busy = status === "posting" || !!selection;
  const limit = scope ? 2000 : 1000;
  const hasDraft = scope
    ? Boolean(
        title.trim() &&
        draft.trim() &&
        (target === "cohort" || target === scope.team?.id),
      )
    : Boolean(draft.trim() || photo);
  const changed = Boolean(
    draft.trim() ||
    title.trim() ||
    photo ||
    audience !== "club" ||
    target !== "cohort",
  );
  useUnsavedChanges(open && (changed || busy), t.discardHint);

  function clearDraft() {
    setOpen(false);
    setConfirmDiscard(false);
    setPhoto(undefined);
    setDraft("");
    setTitle("");
    setTarget("cohort");
    setAudience("club");
    setStatus("idle");
  }

  function changeOpen(next: boolean) {
    if (next) {
      openedWithPhoto.current = false;
      setOpen(true);
    } else if (!busy) {
      if (changed) setConfirmDiscard(true);
      else clearDraft();
    }
  }

  function pick(file: File) {
    if (busy) return;
    if (!open) {
      openedWithPhoto.current = true;
      setOpen(true);
    }
    if (
      !file.size ||
      file.size > 10 * 1024 * 1024 ||
      !cropTypes.includes(file.type)
    ) {
      setStatus("photoError");
      return;
    }
    setStatus("idle");
    setSelection({ source: file });
  }

  async function submit() {
    if (busy || !hasDraft || confirmDiscard) return;
    setStatus("posting");
    try {
      if (scope) {
        await apiRequest("/community/office-feed", {
          method: "POST",
          body: JSON.stringify({
            title: title.trim(),
            text: draft.trim(),
            audience: target,
          }),
        });
        clearDraft();
        refresh();
      } else {
        onPublished(
          await communityApi.publishPost(draft.trim(), photo?.data, audience),
        );
        clearDraft();
      }
    } catch {
      setStatus("saveError");
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <section
        aria-label={copy.sharePost}
        className="feed-prompt flex items-center gap-2.5 bg-white px-4 py-4 sm:px-5"
      >
        <FeedAvatar name={name} src={profile?.avatarUrl} />
        <DialogTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            aria-label={copy.postText}
            className="h-12 min-w-0 flex-1 justify-start gap-2.5 rounded-full bg-[var(--surface-subtle)] px-4 text-base text-cuw-secondary hover:bg-cuw-blue-soft active:bg-cuw-blue-soft"
          >
            <span className="truncate">
              <span className="min-[390px]:hidden">{copy.postText}…</span>
              <span className="hidden min-[390px]:inline">{copy.prompt}</span>
            </span>
          </Button>
        </DialogTrigger>
        {!scope && (
          <>
            <Button
              variant="ghost"
              type="button"
              aria-label={copy.photo}
              title={copy.photo}
              ref={photoButton}
              className="h-12 min-w-11 rounded-full px-2 text-base text-cuw-green hover:bg-cuw-green-soft sm:px-3"
              onClick={() => picker.current?.click()}
            >
              <ImagePlus aria-hidden className="size-6" />
              <span className="hidden sm:inline">{copy.photo}</span>
            </Button>
            <input
              ref={picker}
              type="file"
              hidden
              accept={cropTypes.join(",")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) pick(file);
              }}
            />
          </>
        )}
      </section>

      <DialogContent
        ref={panel}
        showCloseButton={false}
        aria-describedby={undefined}
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          if (openedWithPhoto.current) (event.target as HTMLElement).focus();
          else if (scope) subject.current?.focus();
          else editor.current?.focus();
        }}
        onCloseAutoFocus={(event) => {
          if (openedWithPhoto.current) {
            event.preventDefault();
            photoButton.current?.focus();
          }
        }}
        className="top-[var(--editor-top,0px)] flex h-[var(--editor-height,100dvh)] max-w-none translate-y-0 flex-col gap-0 overflow-hidden rounded-none p-0 text-base text-cuw-navy sm:max-w-none md:top-1/2 md:h-auto md:max-h-[90dvh] md:max-w-[560px] md:-translate-y-1/2 md:rounded-2xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
          className="feed-editor flex min-h-0 flex-1 flex-col"
        >
          <header className="flex shrink-0 items-center gap-[8px] border-b border-cuw-line pt-[max(0.625rem,env(safe-area-inset-top))] pr-[16px] pb-[10px] pl-[8px] md:pl-3">
            <DialogClose asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="size-[44px] rounded-full text-cuw-navy"
                aria-label={changed ? t.discard : t.cancel}
                disabled={busy}
              >
                <X aria-hidden className="size-6" />
              </Button>
            </DialogClose>
            <DialogTitle className="min-w-0 flex-1 text-[clamp(18px,1.125rem,21px)] leading-relaxed font-semibold md:text-xl">
              {labels.title}
            </DialogTitle>
            <div className="grid min-w-[80px] shrink-0">
              <AppButton
                compact
                label={copy.post}
                onPress={submit}
                busy={status === "posting"}
                accessibilityLabel={
                  status === "posting" ? copy.publishing : copy.publish
                }
                disabled={busy || !hasDraft}
              />
            </div>
          </header>
          {(status === "saveError" || status === "photoError") && (
            <p
              role="alert"
              className="bg-cuw-red-soft px-5 py-3 text-base text-cuw-red-text"
            >
              {copy[status]}
            </p>
          )}
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain px-4 py-4 md:px-6">
            <div className="flex items-center gap-3">
              <FeedAvatar name={name} src={profile?.avatarUrl} />
              <div className="min-w-0 space-y-1">
                <p className="font-semibold [overflow-wrap:anywhere]">{name}</p>
                {scope ? (
                  <ChoiceSelect
                    aria-label={t.audience}
                    value={target}
                    variant="filter"
                    className="min-h-11 max-w-full"
                    disabled={busy}
                    options={[
                      {
                        value: "cohort",
                        label: t.cohort + " " + scope.cohortLabel,
                      },
                      ...(scope.team
                        ? [
                            {
                              value: scope.team.id,
                              label: copy.group + " · " + scope.team.title,
                            },
                          ]
                        : []),
                    ]}
                    onValueChange={setTarget}
                  />
                ) : (
                  <AudiencePicker
                    value={audience}
                    onChange={setAudience}
                    disabled={busy}
                  />
                )}
              </div>
            </div>
            {scope && (
              <Input
                ref={subject}
                disabled={busy}
                value={title}
                placeholder={labels.subject}
                aria-label={labels.subject}
                maxLength={120}
                required
                onChange={(event) => setTitle(event.target.value)}
                className="shrink-0 text-base"
              />
            )}
            <textarea
              ref={editor}
              aria-label={copy.postText}
              placeholder={labels.prompt}
              value={draft}
              maxLength={limit}
              required={!!scope}
              disabled={status === "posting"}
              onChange={(event) => setDraft(event.target.value)}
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
              rows={4}
              className="block min-h-28 w-full flex-1 resize-none border-0 bg-transparent px-1 py-2 text-xl leading-relaxed text-cuw-navy caret-cuw-blue outline-none placeholder:text-cuw-secondary focus-visible:shadow-[inset_0_-2px_var(--control-focus)] md:min-h-44"
            />
            {photo && (
              <div className="relative shrink-0 overflow-hidden rounded-xl bg-cuw-surface">
                <img
                  src={photo.data}
                  alt={copy.photoPreview}
                  className="max-h-72 w-full object-contain"
                />
                <Button
                  type="button"
                  variant="outline"
                  className="absolute top-2 left-2 min-h-11 gap-2 rounded-full bg-white px-3"
                  disabled={busy}
                  onClick={() => setSelection(photo.selection)}
                >
                  <Crop aria-hidden className="size-5" />
                  {ui.photo.crop}
                </Button>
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
                    editor.current?.focus();
                  }}
                >
                  <X aria-hidden className="size-5" />
                </Button>
              </div>
            )}
          </div>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-cuw-line px-3 pt-2 pb-[max(.5rem,env(safe-area-inset-bottom))] md:px-5">
            {!scope && (
              <Button
                variant="ghost"
                type="button"
                disabled={busy}
                className="min-h-12 gap-2 rounded-full px-2 text-base text-cuw-navy"
                onClick={() => picker.current?.click()}
              >
                <ImagePlus aria-hidden className="size-6 text-cuw-green" />
                {photo ? labels.change : labels.add}
              </Button>
            )}
            {(scope || draft.length >= limit - 100) && (
              <span className="tabular-nums text-cuw-secondary">
                {draft.length} / {limit}
              </span>
            )}
          </div>
        </form>
        {selection && (
          <PhotoCropDialog
            selection={selection}
            onCancel={() => {
              setSelection(undefined);
              if (openedWithPhoto.current && !changed) setOpen(false);
            }}
            onApply={(crop) => {
              setPhoto({
                data: profileOrPostPhoto(crop, "post"),
                selection: crop.selection,
              });
              setSelection(undefined);
              setStatus("idle");
            }}
          />
        )}
        <Dialog open={confirmDiscard} onOpenChange={setConfirmDiscard}>
          <DialogContent
            showCloseButton={false}
            className="max-h-[88dvh] overflow-y-auto p-5 text-base text-cuw-navy"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              editor.current?.focus();
            }}
          >
            <DialogTitle className="text-lg leading-relaxed font-semibold">
              {t.discard}
            </DialogTitle>
            <DialogDescription className="text-base">
              {t.discardHint}
            </DialogDescription>
            <DialogClose asChild>
              <Button className="min-h-12 text-base">{t.keepWriting}</Button>
            </DialogClose>
            <Button
              variant="destructive"
              className="min-h-12 text-base"
              onClick={clearDraft}
            >
              {t.discard}
            </Button>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
}
