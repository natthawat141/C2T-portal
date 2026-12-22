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
  Paperclip,
  Reply,
  Users,
  X,
} from "lucide-react";
import { Problem } from "@c2t/api-client/office";
import {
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
  download,
  readFile,
  stamp,
  readableError,
  type MemberOperation,
} from "./service";

const dateStamp = new Intl.DateTimeFormat("th-TH", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Bangkok",
});
const limits = {
  characters: 3000,
  attachment: ".jpg,.jpeg,.png,.pdf",
  note: "แนบ PDF, JPG หรือ PNG ไม่เกิน 1.5 MB",
};
const roomDay = (s: string) => dateStamp.format(new Date(s));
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
  const direct = t.kind === "direct",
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
      direct ? "chat.read" : "room.read",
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
    if (
      !file.size ||
      file.size > 1572864 ||
      !["application/pdf", "image/png", "image/jpeg"].includes(file.type)
    ) {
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
        uploaded: { id, name: file.name, mimeType: file.type, size: file.size },
      },
    });
  }
  async function send() {
    if (busy || t.readOnly) return;
    saving(true);
    warn("");
    try {
      if (!retry.current) {
        const sticker = stickers.find((s) => s.id === draft.stickerId);
        const file = sticker
          ? new File(
              [await (await fetch(sticker.src)).blob()],
              "C2T-" + sticker.id + ".png",
              { type: "image/png" },
            )
          : draft.attachment?.file;
        const payload = {
          text: draft.text.trim(),
          file: file ? await readFile(file) : undefined,
          quote: draft.reply?.id,
          ...(direct ? { person: t.person, last: latest } : { room: t.id }),
        };
        retry.current = { request: crypto.randomUUID(), payload };
      }
      const { payload, request } = retry.current;
      await run(direct ? "chat.send" : "room.send", payload, request);
      retry.current = null;
      setDraft(emptyDraft);
      end.current = true;
      unseen(false);
      jump();
    } catch (e) {
      if (e instanceof Problem && e.status > 0) retry.current = null;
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
          aria-label="กลับรายการแชต"
        >
          <ArrowLeft size={22} />
        </button>
        <ChatAvatar thread={asMemberThread(t)} className="size-10" />
        <div>
          <h2>{t.name}</h2>
          <small>
            {direct
              ? "ผู้ดูแลประจำตัว · RM"
              : t.invited
                ? "กำลังเชิญคุณเข้ากลุ่ม"
                : (t.size || t.members?.length || 0) +
                  " คน" +
                  (t.managerName ? " · ดูแลโดย " + t.managerName : "")}
          </small>
        </div>
        {!direct && !t.invited && (
          <button
            className="club-icon"
            aria-label="ข้อมูลกลุ่ม"
            onClick={() => menu("info")}
          >
            <Users size={21} />
          </button>
        )}
      </header>
      {t.invited ? (
        <div className="club-welcome">
          <h2>เข้าร่วม {t.name} หรือไม่</h2>
          <p>เมื่อเข้าร่วม คุณจะเห็นข้อความนับจากเวลาที่ตอบรับ</p>
          <button
            className="club-primary"
            disabled={busy}
            onClick={() => doRoom("reply", { accept: true })}
          >
            เข้าร่วมกลุ่ม
          </button>
          <button
            className="club-secondary"
            disabled={busy}
            onClick={() => doRoom("reply", { accept: false }, back)}
          >
            ปฏิเสธ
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
              ปักหมุด · {t.pinned.text}
            </button>
          )}
          <div
            ref={log}
            className="club-log"
            role="log"
            aria-live="polite"
            aria-label="ประวัติแชต"
            onScroll={(e) => {
              const box = e.currentTarget;
              end.current =
                box.scrollHeight - box.scrollTop - box.clientHeight < 75;
              unseen(!end.current);
            }}
          >
            {!t.posts.length && (
              <p className="club-empty">
                {direct ? "พิมพ์ข้อความถึงผู้ดูแลได้เลย" : "เริ่มบทสนทนาในกลุ่ม"}
              </p>
            )}
            {t.posts.map((p, i) => {
              const previous = t.posts[i - 1];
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
                          {p.staff && <small>ทีมงาน</small>}
                        </b>
                      )}
                      <div className="club-bubble-line">
                        <div
                          className={
                            "club-bubble" + (p.hidden ? " hidden-post" : "")
                          }
                        >
                          {p.quote && !p.hidden && (
                            <blockquote>
                              <b>{p.quote.name}</b>
                              {p.quote.text}
                            </blockquote>
                          )}
                          {p.hidden
                            ? "ข้อความนี้ถูกซ่อน"
                            : p.file?.name === p.text
                              ? ""
                              : p.text}
                          {p.file && !p.hidden && (
                            <button
                              className="club-file"
                              onClick={() =>
                                void download(data.context, p.file!).catch(
                                  (e) => warn(readableError(e)),
                                )
                              }
                            >
                              <Paperclip size={15} />
                              {p.file.name}
                            </button>
                          )}
                        </div>
                        <time>{stamp(p.at)}</time>
                        {!p.hidden && (
                          <button
                            className="club-more"
                            type="button"
                            aria-label={"ตัวเลือกข้อความจาก " + p.name}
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
              aria-label="ไปข้อความล่าสุด"
              onClick={() => {
                jump();
                unseen(false);
              }}
            >
              <ChevronDown />
            </button>
          )}
          {notice && <p role="status">{notice}</p>}
          {t.readOnly ? (
            <p className="club-readonly">{t.readOnly}</p>
          ) : (
            <fieldset className="club-write" disabled={busy}>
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
                ? "ออกจากกลุ่ม"
                : panel === "report"
                  ? "รายงานข้อความ"
                  : "จัดการข้อความ"}
          </h2>
          <button type="button" aria-label="ปิด" onClick={() => menu(undefined)}>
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
              {t.muted ? "เปิดการแจ้งเตือน" : "ปิดการแจ้งเตือน"}
            </button>
            {!!t.members?.length && (
              <div className="club-contacts">
                {t.members.map((s) => (
                  <p key={s.id}>
                    {s.name}
                    {(s.staff || s.owner) && (
                      <small>{s.staff ? "ทีมงาน" : "เจ้าของกลุ่ม"}</small>
                    )}
                  </p>
                ))}
              </div>
            )}
            {t.kind === "circle" && !t.owner && (
              <button className="club-option" onClick={() => menu("leave")}>
                ออกจากกลุ่ม
              </button>
            )}
          </>
        )}
        {panel === "leave" && (
          <>
            <p>คุณจะไม่สามารถเปิดข้อความและไฟล์ในกลุ่มนี้ได้อีก</p>
            <button
              className="club-primary"
              onClick={() => doRoom("leave", {}, back)}
            >
              ยืนยันออกจากกลุ่ม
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
                  amend({ reply: asReply(selected) });
                  menu(undefined);
                }}
              >
                <Reply size={18} />
                ตอบกลับ
              </button>
            )}
            {!direct && !selected.self && (
              <button className="club-option" onClick={() => menu("report")}>
                <Flag size={18} />
                รายงานข้อความ
              </button>
            )}
          </>
        )}
        {selected && panel === "report" && (
          <>
            <p className="club-sample">{selected.text}</p>
            <label>
              เหตุผลที่ให้ทีมตรวจสอบ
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
              ส่งรายงาน
            </button>
          </>
        )}
        {["report", "actions"].includes(panel || "") && !selected && (
          <p>ข้อความนี้ไม่พร้อมใช้งานแล้ว</p>
        )}
        {failure && <p role="alert">{failure}</p>}
      </dialog>
    </section>
  );
}
