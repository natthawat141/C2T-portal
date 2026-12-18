import { useId, useState } from "react";
import { BellOff, ChevronRight, PenLine, Pin } from "lucide-react";
import { chatApi, type ChatThread } from "@/api/portal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";

export function ChatPreferences({
  thread,
  onUpdate,
}: {
  thread: ChatThread;
  onUpdate: (updated: ChatThread) => void;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function save(request: () => Promise<ChatThread>, finishEdit = false) {
    setPending(true);
    setFailed(false);
    try {
      onUpdate(await request());
      if (finishEdit) setDraft(undefined);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  const controls = [
    {
      key: "pin",
      label: copy.pin,
      icon: Pin,
      checked: thread.pinned,
      set: chatApi.setPinned,
    },
    {
      key: "mute",
      label: copy.mute,
      icon: BellOff,
      checked: thread.muted,
      set: chatApi.setMuted,
    },
  ];
  return (
    <div className="text-base font-medium text-cuw-navy">
      {controls.map(({ key, label, icon: Icon, checked, set }) => (
        <div
          key={key}
          className="flex items-center justify-between gap-2 border-b border-cuw-line"
        >
          <label
            htmlFor={id + key}
            className="flex min-h-14 flex-1 cursor-pointer items-center gap-3"
          >
            <Icon
              aria-hidden="true"
              className="size-5 shrink-0 text-cuw-blue"
            />
            {label}
          </label>
          <Switch
            id={id + key}
            disabled={pending}
            checked={checked}
            className="mr-1 scale-125 data-unchecked:bg-slate-400"
            onCheckedChange={(value) => void save(() => set(thread.id, value))}
          />
        </div>
      ))}
      {thread.kind === "direct" &&
        (draft === undefined ? (
          <button
            type="button"
            className="flex min-h-14 w-full items-center gap-3 border-b border-cuw-line text-start"
            onClick={() => {
              setDraft(thread.nickname ?? "");
              setFailed(false);
            }}
          >
            <PenLine className="size-5 text-cuw-blue" aria-hidden="true" />
            {thread.nickname ? copy.editNickname : copy.setNickname}
            <ChevronRight className="ml-auto size-4" aria-hidden="true" />
          </button>
        ) : (
          <form
            className="space-y-3 border-b border-cuw-line py-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (!pending && draft.trim())
                void save(
                  () => chatApi.setNickname(thread.id, draft.trim()),
                  true,
                );
            }}
          >
            <label className="block" htmlFor={id + "nickname"}>
              {copy.nickname}
            </label>
            <Input
              autoFocus
              id={id + "nickname"}
              aria-describedby={id + "hint"}
              dir="auto"
              maxLength={40}
              placeholder={thread.title}
              value={draft}
              disabled={pending}
              onChange={(e) => setDraft(e.target.value)}
              className="rounded-xl text-base"
            />
            <p
              id={id + "hint"}
              className="text-sm font-normal text-cuw-secondary"
            >
              {copy.nicknameHint}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                className="min-h-11 flex-1 rounded-xl text-base"
                variant="outline"
                disabled={pending}
                onClick={() => {
                  setDraft(undefined);
                  setFailed(false);
                }}
              >
                {copy.cancel}
              </Button>
              <Button
                type="submit"
                className="min-h-11 flex-1 rounded-xl text-base"
                disabled={!draft.trim() || pending}
              >
                {pending && <Spinner />}
                {copy.save}
              </Button>
            </div>
            {thread.nickname && (
              <Button
                type="button"
                variant="ghost"
                className="min-h-11 w-full text-base text-cuw-red-text"
                disabled={pending}
                onClick={() =>
                  void save(() => chatApi.setNickname(thread.id, ""), true)
                }
              >
                {copy.clearNickname}
              </Button>
            )}
          </form>
        ))}
      {failed && (
        <p role="alert" className="mt-3 text-sm text-cuw-red-text">
          {copy.settingsError}
        </p>
      )}
    </div>
  );
}
