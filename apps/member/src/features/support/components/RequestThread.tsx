import { useState } from "react";
import { ChevronDown, MessageCircle } from "lucide-react";
import { capabilities } from "@/api/capabilities";
import type { SupportRequest } from "../services/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { supportCopy } from "@/i18n/support";
import { serviceCopy } from "../serviceCopy";

const stateStyle = {
  received: "bg-cuw-surface text-cuw-ink",
  in_progress: "bg-cuw-blue-soft text-cuw-blue",
  resolved: "bg-cuw-green-soft text-cuw-green",
};

export function RequestThread({
  item,
  busy,
  failure,
  checking,
  draft,
  setDraft,
  onReply,
  onChat,
}: {
  item: SupportRequest;
  busy: boolean;
  failure?: string;
  checking: boolean;
  draft: string;
  setDraft: (value: string) => void;
  onReply: () => void;
  onChat: () => void;
}) {
  const { language } = useI18n();
  const copy = supportCopy[language];
  const labels = serviceCopy[language];
  const [open, setOpen] = useState(Boolean(draft));
  const last = item.messages?.at(-1);
  const preview = last?.text || item.answer;
  const date = new Date(item.createdAt).toLocaleDateString(language, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
  const resolved = item.status === "resolved";
  return (
    <li>
      <button
        type="button"
        className="flex w-full items-center gap-3 rounded-xl py-4 text-left active:bg-cuw-surface"
        aria-expanded={open}
        aria-controls={"request-" + item.id}
        onClick={() => setOpen(!open)}
      >
        <span className="grid min-w-0 flex-1 gap-1.5">
          <span className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <Badge
              className={
                "h-auto rounded-full px-2.5 text-sm " + stateStyle[item.status]
              }
              aria-live="polite"
            >
              {copy.statuses[item.status]}
            </Badge>
            <time
              className="text-sm text-cuw-secondary"
              dateTime={item.createdAt}
            >
              {date}
            </time>
          </span>
          <span
            dir="auto"
            className="text-base font-semibold leading-6 text-cuw-navy"
          >
            {item.subject}
          </span>
          {!open && preview && (
            <span className="line-clamp-2 text-[15px] text-cuw-ink">
              {last?.author === "member" ? labels.you : labels.reply} ·{" "}
              {preview}
            </span>
          )}
          <span className="text-sm text-cuw-secondary">{item.reference}</span>
        </span>
        <ChevronDown
          aria-hidden
          className={
            "size-5 shrink-0 text-cuw-secondary motion-safe:transition-transform " +
            (open ? "rotate-180" : "")
          }
        />
      </button>
      <div hidden={!open} id={"request-" + item.id} className="pb-4">
        <p
          dir="auto"
          className="whitespace-pre-wrap text-base leading-6 text-cuw-ink"
        >
          {item.description}
        </p>
        {item.answer && !item.messages?.length && (
          <div className="mt-3 whitespace-pre-wrap rounded-2xl bg-cuw-blue-soft p-3 text-cuw-navy">
            <strong className="block text-sm text-cuw-blue">
              {labels.reply}
            </strong>
            <p dir="auto">{item.answer}</p>
          </div>
        )}
        {item.messages?.map((message) => {
          const mine = message.author === "member";
          return (
            <div
              key={message.id}
              className={
                "mt-3 whitespace-pre-wrap rounded-2xl p-3 text-cuw-navy " +
                (mine ? "ml-5 bg-cuw-surface" : "mr-5 bg-cuw-blue-soft")
              }
            >
              <strong className="block text-sm text-cuw-blue">
                {mine ? labels.you : labels.reply}
              </strong>
              <p dir="auto">{message.text}</p>
            </div>
          );
        })}
        {!resolved &&
          (capabilities.ticketThread ? (
            <form
              className="mt-3 grid gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                onReply();
              }}
            >
              <Textarea
                aria-label={labels.followLabel}
                placeholder={labels.followLabel}
                className="min-h-16"
                value={draft}
                maxLength={3000}
                disabled={busy}
                onChange={(event) => setDraft(event.target.value)}
              />
              {failure && (
                <p role="alert" className="text-cuw-red-text">
                  {failure}
                </p>
              )}
              <Button type="submit" disabled={busy || !draft.trim()}>
                {checking ? labels.checking : labels.sendFollow}
              </Button>
            </form>
          ) : (
            <Button
              variant="secondary"
              className="mt-3 w-full sm:w-fit"
              disabled={busy}
              onClick={onChat}
            >
              <MessageCircle aria-hidden /> {labels.follow}
            </Button>
          ))}
      </div>
    </li>
  );
}
