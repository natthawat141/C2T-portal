import { useEffect, useState } from "react";
import { MessageCircle, Search, X } from "lucide-react";
import { chatApi, type ChatMember, type ChatThread } from "@/api/portal";
import { PersonAvatar } from "./ChatAvatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { useI18n } from "@/i18n";
import { memberChatCopy } from "@/i18n/memberChat";

interface NewConversationDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onOpenConversation: (thread: ChatThread) => void;
}

type Directory =
  { state: "loading" | "failed" } | { state: "loaded"; members: ChatMember[] };

export function NewConversationDialog({
  open,
  onOpenChange,
  onOpenConversation,
}: NewConversationDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && (
        <MemberDirectory
          onClose={() => onOpenChange(false)}
          onOpenConversation={onOpenConversation}
        />
      )}
    </Dialog>
  );
}

function MemberDirectory({
  onOpenConversation,
  onClose,
}: Pick<NewConversationDialogProps, "onOpenConversation"> & {
  onClose: () => void;
}) {
  const { language } = useI18n();
  const copy = memberChatCopy[language];
  const [directory, setDirectory] = useState<Directory>({ state: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [query, setQuery] = useState("");
  const [openingId, setOpeningId] = useState<string>();
  const [openError, setOpenError] = useState(false);
  const q = query.trim().toLowerCase();
  const visible =
    directory.state === "loaded"
      ? directory.members.filter((member) =>
          member.displayName.toLowerCase().includes(q),
        )
      : [];
  const busy = !!openingId;
  useEffect(() => {
    const request = new AbortController();
    void chatApi.listMembers(request.signal).then(
      (members) => {
        if (!request.signal.aborted) setDirectory({ state: "loaded", members });
      },
      () => {
        if (!request.signal.aborted) setDirectory({ state: "failed" });
      },
    );
    return () => request.abort();
  }, [attempt]);

  async function start(memberId: string) {
    if (busy) return;
    setOpeningId(memberId);
    setOpenError(false);
    try {
      const thread = await chatApi.createDirect(memberId);
      onOpenConversation(thread);
    } catch {
      setOpenError(true);
    } finally {
      setOpeningId(undefined);
    }
  }

  const audienceHint = {
    th: "คุณแชตกับเพื่อนร่วมรุ่นได้ แม้เขาจะไม่ได้เปิดโปรไฟล์ให้ดู",
    en: "You can message people in your cohort even if their profiles are private.",
    zh: "即使同届学员未公开个人资料，您仍可与他们私聊。",
  }[language];
  return (
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[92dvh] max-w-[calc(100vw-1rem)] flex-col gap-3 overflow-y-auto rounded-2xl p-4 text-cuw-navy sm:max-w-[27rem]"
      onEscapeKeyDown={(e) => {
        if (busy) e.preventDefault();
      }}
      onPointerDownOutside={(e) => {
        if (busy) e.preventDefault();
      }}
    >
      <DialogHeader className="gap-1 text-left">
        <div className="flex items-center gap-2">
          <DialogTitle className="flex-1 text-xl font-semibold">
            {copy.newMessage}
          </DialogTitle>
          <Button
            variant="ghost"
            size="icon"
            className="-mr-2 size-11"
            disabled={busy}
            aria-label={copy.close}
            onClick={onClose}
          >
            <X className="size-5" />
          </Button>
        </div>
        <DialogDescription className="text-[15px] leading-6 text-cuw-secondary">
          {audienceHint}
        </DialogDescription>
      </DialogHeader>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3.5 size-5 -translate-y-1/2 text-cuw-secondary"
        />
        <Input
          type="search"
          aria-label={copy.searchMembers}
          placeholder={copy.searchMembers}
          value={query}
          onChange={(event) => setQuery(event.currentTarget.value)}
          className="h-12 rounded-xl bg-cuw-surface pl-11 text-base"
        />
      </div>
      {directory.state === "loading" && (
        <p
          role="status"
          className="flex items-center gap-2 text-base text-cuw-secondary"
        >
          <Spinner aria-hidden="true" /> {copy.loadingMembers}
        </p>
      )}
      {directory.state === "failed" && (
        <div role="alert" className="space-y-2 text-base">
          <p className="text-cuw-red-text">{copy.membersError}</p>
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setDirectory({ state: "loading" });
              setAttempt((value) => value + 1);
            }}
          >
            {copy.retry}
          </Button>
        </div>
      )}
      {directory.state === "loaded" && !visible.length && (
        <p role="status" className="text-base text-cuw-secondary">
          {directory.members.length ? copy.noMembers : copy.emptyDirectory}
        </p>
      )}
      {!!visible.length && (
        <ul className="max-h-[min(45dvh,24rem)] min-h-16 divide-y divide-cuw-line overflow-y-auto">
          {visible.map((member) => {
            const person = (
              <>
                <PersonAvatar
                  name={member.displayName}
                  src={member.avatarUrl}
                  className="size-11 text-base"
                />
                <span className="min-w-0 flex-1 truncate text-base font-medium text-cuw-navy">
                  {member.displayName}
                </span>
              </>
            );
            const row =
              "flex min-h-16 w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-cuw-surface disabled:opacity-60 focus-visible:-outline-offset-2";
            return (
              <li key={member.id}>
                <button
                  type="button"
                  disabled={busy}
                  aria-label={copy.openDirect + " " + member.displayName}
                  className={row}
                  onClick={() => void start(member.id)}
                >
                  {person}
                  {openingId === member.id ? (
                    <Spinner aria-hidden="true" />
                  ) : (
                    <MessageCircle
                      aria-hidden="true"
                      className="size-5 text-cuw-blue"
                    />
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {openError && (
        <p role="alert" className="text-base text-cuw-red-text">
          {copy.directError}
        </p>
      )}
    </DialogContent>
  );
}
