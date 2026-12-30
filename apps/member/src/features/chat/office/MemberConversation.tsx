import { ChatFile } from "./ChatFile";
import { useChatLabels } from "./labels";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  useEffectEvent,
} from "react";
import {
  ArrowLeft,
  Bell,
  BellOff,
  ChevronDown,
  Flag,
  MoreHorizontal,
  Reply,
  Users,
  X,
} from "lucide-react";
import { PortalApiError } from "@c2t/api-client";
import { Problem, uploadOfficeMedia } from "@c2t/api-client/office";
import {
  chatCaption,
  chatMediaQuotes,
  chatPreviewText,
} from "@c2t/types/office-chat";
import {
  chatAccept,
  chatFileType,
  type ChatThread,
  type ChatPost,
  type OfficeData,
} from "@c2t/types/office";
import { stickers } from "@/assets/stickers";
import { ChatComposer } from "../components/ChatComposer";
import { ChatAvatar } from "../components/ChatAvatar";
import { type ChatDraft, emptyDraft } from "../state/chatDraft";
import {
  asMemberThread,
  asReply,
  stamp,
  readableError,
  type MemberOperation,
} from "./service";

const noop = () => {};
type Panel = "info" | "actions" | "report" | "leave";
export function MemberConversation({
  thread: t,
  data,
  run,
  back,
  problem,
}: {
  thread: ChatThread;
  data: OfficeData;
  run: MemberOperation;
  back: () => void;
  problem: string;
}) {
  const { l, region } = useChatLabels();
  const mediaQuotes = chatMediaQuotes(t.posts, l);
  const dateStamp = new Intl.DateTimeFormat(region, {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
  const limits = {
    characters: 3000,
    attachment: chatAccept,
    note: l.formats,
  };
  const roomDay = (s: string) => dateStamp.format(new Date(s));
  const direct = t.kind === "direct",
    deal = t.kind === "deal",
    latest = t.posts.at(-1)?.id || "",
    slot = ["review", "draft", data.context.cohort, data.context.id, t.id].join(
      ".",
    );
  const [draft, setDraft] = useState<ChatDraft>(() => {
    try {
      return { text: sessionStorage.getItem(slot) || "" };
    } catch {
      return emptyDraft;
    }
  });
  const [panel, menu] = useState<Panel>(),
    [marked, mark] = useState(""),
    [reason, explain] = useState(""),
    [busy, saving] = useState(false),
    [notice, say] = useState(""),
    [failure, warn] = useState(""),
    [behind, unseen] = useState(false);
  const log = useRef<HTMLDivElement>(null),
    dialog = useRef<HTMLDialogElement>(null),
    end = useRef(true),
    read = useRef(""),
    retry = useRef<{
      request: ReturnType<typeof crypto.randomUUID>;
      payload: object;
    } | null>(null);
  const selected = t.posts.find((x) => x.id === marked && !x.hidden);
  useEffect(() => {
    if (panel) dialog.current?.showModal();
    else dialog.current?.close();
  }, [panel]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => say(""), 3200);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    try {
      if (draft.text) sessionStorage.setItem(slot, draft.text);
      else sessionStorage.removeItem(slot);
    } catch {
      /* keep the in-memory draft */
    }
  }, [slot, draft.text]);
  function jump() {
    const box = log.current;
    if (!box) return;
    box.scrollTop = box.scrollHeight;
    end.current = true;
  }
  useLayoutEffect(() => {
    if (end.current) jump();
  }, [latest, t.id, draft.reply, draft.attachment]);
  const receipt = useEffectEvent(() => {
    if (
      document.hidden ||
      !end.current ||
      !latest ||
      read.current === latest ||
      !t.unread ||
      !log.current
    )
      return;
    read.current = latest;
    void run(
      deal ? "conversation.read" : direct ? "chat.read" : "room.read",
      direct
        ? { person: t.person, last: latest }
        : { room: t.id, last: latest },
    ).catch(() => {
      read.current = "";
    });
  });
  useEffect(() => {
    const see = () => receipt();
    const timer = setTimeout(see, 420);
    document.addEventListener("visibilitychange", see);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", see);
    };
  }, [latest, behind, t.unread]);
  function amend(patch: Partial<ChatDraft>) {
    retry.current = null;
    warn("");
    setDraft((old) => ({ ...old, ...patch }));
  }
  function pick(file: File) {
    const mime = chatFileType(file.name, file.size);
    if (!mime) {
      warn(limits.note);
      return;
    }
    const id = crypto.randomUUID();
    amend({
      stickerId: undefined,
      attachment: {
        key: id,
        file,
        state: "ready",
        uploaded: { id, name: file.name, mimeType: mime, size: file.size },
      },
    });
  }
  async function send() {
    if (busy || t.readOnly) return;
    saving(true);
    warn("");
    try {
      if (!retry.current) {
        const attachment = draft.attachment?.file;
        const payload = {
          text: draft.text.trim(),
          stickerId: draft.stickerId,
          file: attachment
            ? await uploadOfficeMedia(data.context, attachment)
            : undefined,
          quote: draft.reply?.id,
          ...(direct ? { person: t.person, last: latest } : { room: t.id }),
        };
        retry.current = { request: crypto.randomUUID(), payload };
      }
      const { payload, request } = retry.current;
      await run(
        deal ? "conversation.send" : direct ? "chat.send" : "room.send",
        payload,
        request,
      );
      retry.current = null;
      setDraft(emptyDraft);
      end.current = true;
      unseen(false);
      jump();
    } catch (e) {
      if ((e instanceof Problem || e instanceof PortalApiError) && e.status > 0)
        retry.current = null;
      warn(readableError(e));
      setDraft((v) => ({ ...v }));
    } finally {
      saving(false);
    }
  }
  async function doRoom(action: string, input: object, done?: () => void) {
    if (busy) return;
    saving(true);
    warn("");
    try {
      const res = await run("room." + action, {
        room: t.id,
        revision: t.revision,
        ...input,
      });
      menu(undefined);
      say(res.message);
      explain("");
      done?.();
    } catch (e) {
      warn(readableError(e));
    } finally {
      saving(false);
    }
  }
  function more(p: ChatPost) {
    mark(p.id);
    explain("");
    menu("actions");
  }
  const messageActions = selected && panel === "actions";
  return (
    <section aria-label={t.name} className="club-room chat-room">
      <header>
        <button
          type="button"
          className="club-icon club-back"
          onClick={back}
          aria-label={l.backList}
        >
          <ArrowLeft size={22} />
        </button>
        <ChatAvatar thread={asMemberThread(t)} className="size-10" />
        <div>
          <h2>{t.name}</h2>
          <small>
            {deal
              ? t.subtitle
              : direct
                ? l.direct
                : t.invited
                  ? l.invited
                  : l.count.replace(
                      "{n}",
                      String(t.size || t.members?.length || 0),
                    ) + (t.managerName ? l.managed + t.managerName : "")}
          </small>
        </div>
        <span data-tour-dock="room" />
        {!direct && !deal && !t.invited && (
          <button
            className="club-icon"
            aria-label={l.info}
            onClick={() => menu("info")}
          >
            <Users size={21} />
          </button>
        )}
      </header>
      {t.invited ? (
        <div className="club-welcome">
          <h2>{l.joinPrompt.replace("{group}", t.name)}</h2>
          <p>{l.joinTerms}</p>
          <button
            className="club-primary"
            disabled={busy}
            onClick={() => doRoom("reply", { accept: true })}
          >
            {l.join}
          </button>
          <button
            className="club-secondary"
            disabled={busy}
            onClick={() => doRoom("reply", { accept: false }, back)}
          >
            {l.decline}
          </button>
        </div>
      ) : (
        <>
          {t.pinned && !t.pinned.hidden && (
            <button
              type="button"
              className="club-pinned"
              onClick={() =>
                document
                  .getElementById("post-" + t.pinned?.id)
                  ?.scrollIntoView({ block: "center" })
              }
            >
              {l.pinned} · {t.pinned.text}
            </button>
          )}
          <div
            ref={log}
            className="club-log"
            role="log"
            aria-live="polite"
            aria-label={l.history}
            onScroll={(e) => {
              const box = e.currentTarget;
              end.current =
                box.scrollHeight - box.scrollTop - box.clientHeight < 75;
              unseen(!end.current);
            }}
          >
            {!t.posts.length && (
              <p className="club-empty">
                {direct ? l.startDirect : l.startGroup}
              </p>
            )}
            {t.posts.map((p, i) => {
              const previous = t.posts[i - 1];
              const sticker = p.hidden
                ? undefined
                : stickers.find((s) => s.id === p.stickerId);
              const newDay =
                !previous || roomDay(previous.at) !== roomDay(p.at);
              const start =
                newDay ||
                previous.name !== p.name ||
                previous.staff !== p.staff ||
                previous.self !== p.self;
              return (
                <div key={p.id} id={"post-" + p.id}>
                  {newDay && <div className="club-date">{roomDay(p.at)}</div>}
                  {p.system ? (
                    <div className="club-system">{p.text}</div>
                  ) : (
                    <div className={"club-message" + (p.self ? " own" : "")}>
                      {start && !p.self && (
                        <b>
                          {p.name}
                          {p.staff && <small>{l.staff}</small>}
                        </b>
                      )}
                      <div className="club-bubble-line">
                        <div
                          className={
                            "club-bubble" +
                            (p.hidden ? " hidden-post" : "") +
                            (!p.hidden &&
                            !chatCaption(p) &&
                            !p.quote &&
                            (sticker || p.file?.mime.startsWith("image/"))
                              ? " media-only"
                              : "")
                          }
                        >
                          {p.quote && !p.hidden && (
                            <blockquote>
                              <b>{p.quote.name}</b>
                              {mediaQuotes.get(p.quote.id) ?? p.quote.text}
                            </blockquote>
                          )}
                          {p.hidden ? l.hiddenPost : chatCaption(p)}
                          {sticker && (
                            <img
                              className="club-sticker"
                              src={sticker.src}
                              alt={l.sticker + " · " + sticker.label}
                            />
                          )}
                          {p.file && !p.hidden && (
                            <ChatFile
                              key={p.file.id}
                              context={data.context}
                              file={p.file}
                              onError={(reason) =>
                                warn(reason || l.unavailable)
                              }
                            />
                          )}
                        </div>
                        <time>{stamp(p.at, region)}</time>
                        {!p.hidden && (
                          <button
                            className="club-more"
                            type="button"
                            aria-label={l.options + p.name}
                            onClick={() => more(p)}
                          >
                            <MoreHorizontal size={17} />
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
          {behind && (
            <button
              className="club-jump"
              aria-label={l.latest}
              onClick={() => {
                jump();
                unseen(false);
              }}
            >
              <ChevronDown />
            </button>
          )}
          {notice && <p role="status">{notice}</p>}
          {(direct || deal) && (
            <div className="px-3 py-1 text-center text-xs text-slate-600">
              {deal ? l.sharedNotice : l.reviewNotice}
            </div>
          )}
          {t.readOnly ? (
            <p className="club-readonly">
              {t.readOnly.startsWith("พักการโพสต์ถึง ")
                ? l.mutedUntil + t.readOnly.slice("พักการโพสต์ถึง ".length)
                : l.readOnly}
            </p>
          ) : (
            <fieldset
              className="club-write"
              disabled={busy}
              onPaste={(event) => {
                const files = event.clipboardData.files;
                if (!busy && files.length) {
                  event.preventDefault();
                  if (files.length === 1) pick(files[0]);
                  else warn(l.pickAgain);
                }
              }}
            >
              <ChatComposer
                limits={limits}
                draft={draft}
                editing={null}
                savingEdit={busy}
                onDraftText={(text) => amend({ text })}
                onSetSticker={(stickerId) =>
                  amend({ stickerId, attachment: undefined })
                }
                onPickAttachment={pick}
                onRemoveAttachment={() => amend({ attachment: undefined })}
                onRetryAttachment={() => {
                  if (draft.attachment) pick(draft.attachment.file);
                }}
                onCancelReply={() => amend({ reply: undefined })}
                onChangeEdit={noop}
                onCancelEdit={noop}
                onSend={send}
              />
            </fieldset>
          )}
        </>
      )}
      {!panel && (failure || problem) && (
        <p role="alert">{failure || problem}</p>
      )}
      <dialog
        className="club-modal"
        ref={dialog}
        onCancel={() => menu(undefined)}
        aria-labelledby="club-panel-title"
      >
        <header>
          <h2 id="club-panel-title">
            {panel === "info"
              ? t.name
              : panel === "leave"
                ? l.leave
                : panel === "report"
                  ? l.report
                  : l.actions}
          </h2>
          <button
            type="button"
            aria-label={l.close}
            onClick={() => menu(undefined)}
          >
            <X size={20} />
          </button>
        </header>
        {panel === "info" && (
          <>
            <button
              className="club-option"
              onClick={() => doRoom("mute", { muted: !t.muted })}
            >
              {t.muted ? <Bell size={19} /> : <BellOff size={19} />}
              {t.muted ? l.unmute : l.mute}
            </button>
            {!!t.members?.length && (
              <div className="club-contacts">
                {t.members.map((s) => (
                  <p key={s.id}>
                    {s.name}
                    {(s.staff || s.owner) && (
                      <small>{s.staff ? l.staff : l.owner}</small>
                    )}
                  </p>
                ))}
              </div>
            )}
            {t.kind === "circle" && !t.owner && (
              <button className="club-option" onClick={() => menu("leave")}>
                {l.leave}
              </button>
            )}
          </>
        )}
        {panel === "leave" && (
          <>
            <p>{l.leaveWarning}</p>
            <button
              className="club-primary"
              onClick={() => doRoom("leave", {}, back)}
            >
              {l.confirmLeave}
            </button>
          </>
        )}
        {messageActions && (
          <>
            <p className="club-sample">{selected.text}</p>
            {!t.readOnly && (
              <button
                className="club-option"
                onClick={() => {
                  amend({
                    reply: asReply(selected, chatPreviewText(selected, l)),
                  });
                  menu(undefined);
                }}
              >
                <Reply size={18} />
                {l.reply}
              </button>
            )}
            {!direct && !deal && !selected.self && (
              <button className="club-option" onClick={() => menu("report")}>
                <Flag size={18} />
                {l.report}
              </button>
            )}
          </>
        )}
        {selected && panel === "report" && (
          <>
            <p className="club-sample">{selected.text}</p>
            <label>
              {l.why}
              <textarea
                maxLength={500}
                value={reason}
                onChange={(e) => explain(e.target.value)}
              />
            </label>
            <button
              className="club-primary"
              disabled={!reason.trim() || busy}
              onClick={() => doRoom("report", { message: selected.id, reason })}
            >
              {l.submitReport}
            </button>
          </>
        )}
        {["report", "actions"].includes(panel || "") && !selected && (
          <p>{l.gone}</p>
        )}
        {failure && <p role="alert">{failure}</p>}
      </dialog>
    </section>
  );
}
