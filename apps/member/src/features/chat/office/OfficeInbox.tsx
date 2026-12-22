import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  MessageCircle,
  Search,
  SquarePen,
  X,
} from "lucide-react";
import { Problem } from "@c2t/api-client/office";
import type { ChatThread, OfficeData, OfficeContext } from "@c2t/types/office";
import { ChatAvatar } from "../components/ChatAvatar";
import { MemberConversation } from "./MemberConversation";
import {
  memberSession,
  loadMember,
  withMember,
  asMemberThread,
  readableError,
  roomUrl,
  stamp,
  portalPath,
  type MemberOperation,
} from "./service";

function NewCircle({
  data,
  run,
  done,
}: {
  data: OfficeData;
  run: MemberOperation;
  done: (id?: string) => void;
}) {
  const [title, name] = useState(""),
    [term, search] = useState(""),
    [invite, choose] = useState<string[]>([]),
    [error, warn] = useState(""),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  const people =
    data.chat?.contacts.filter((x) =>
      x.name.toLowerCase().includes(term.trim().toLowerCase()),
    ) || [];
  return (
    <dialog
      ref={dialog}
      aria-labelledby="new-circle"
      className="club-modal"
      onCancel={() => done()}
    >
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!title.trim() || !invite.length || busy) return;
          try {
            setBusy(true);
            const res = await run("room.create", {
              name: title.trim(),
              ids: invite,
            });
            done(res.id);
          } catch (e) {
            warn(readableError(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <header>
          <h2 id="new-circle">สร้างกลุ่มย่อย</h2>
          <button type="button" aria-label="ปิด" onClick={() => done()}>
            <X size={21} />
          </button>
        </header>
        <label>
          ชื่อกลุ่ม
          <input
            required
            value={title}
            onChange={(e) => name(e.target.value)}
            maxLength={72}
            placeholder="เช่น นัดพบหลังเลิกเรียน"
          />
        </label>
        <label>
          เชิญเพื่อนร่วมรุ่น
          <input
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder="ค้นหาชื่อ"
          />
        </label>
        <div className="club-contacts">
          {people.map((person) => (
            <label key={person.id}>
              <input
                type="checkbox"
                checked={invite.includes(person.id)}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...invite, person.id]
                      : invite.filter((t) => t !== person.id),
                  )
                }
              />
              {person.name}
            </label>
          ))}
          {!people.length && <p>ไม่พบเพื่อนร่วมรุ่นที่เชิญได้</p>}
        </div>
        <small>ผู้รับต้องตอบรับก่อนจึงจะเห็นข้อความใหม่ในกลุ่ม</small>
        {error && <p role="alert">{error}</p>}
        <button
          className="club-primary"
          type="submit"
          disabled={busy || !invite.length || !title.trim()}
        >
          ส่งคำเชิญ {invite.length} คน
        </button>
      </form>
    </dialog>
  );
}
function InboxItem({
  thread: t,
  selected,
  open,
}: {
  thread: ChatThread;
  selected: boolean;
  open: () => void;
}) {
  const recent = t.posts.at(-1);
  const content = t.invited
    ? "คำเชิญเข้าร่วมกลุ่ม"
    : recent?.hidden
      ? "ข้อความถูกซ่อน"
      : recent?.text || t.subtitle;
  return (
    <button
      className="club-row"
      aria-current={selected ? "page" : undefined}
      onClick={open}
    >
      <ChatAvatar thread={asMemberThread(t)} className="size-12" />
      <span className="club-row-body">
        <span>
          <b>{t.name}</b>
          <time>{stamp(t.last, true)}</time>
        </span>
        <span>
          <span>
            {recent?.self ? "คุณ · " : ""}
            {content}
          </span>
          {!!t.unread && !t.muted && (
            <strong aria-label={"ยังไม่อ่าน " + t.unread}>{t.unread}</strong>
          )}
        </span>
      </span>
    </button>
  );
}
function currentRoom() {
  return new URL(location.href).searchParams.get("room") || "";
}
export function OfficeInbox() {
  const [state, update] = useState<OfficeData>(),
    [err, warn] = useState(""),
    [room, focus] = useState(currentRoom),
    [term, search] = useState(""),
    [newGroup, create] = useState(false),
    [unread, setUnread] = useState(false);
  const context = useRef<OfficeContext | null>(null);
  const seq = useRef(0);
  const refresh = useCallback(async () => {
    const c = context.current;
    if (!c) return;
    const n = ++seq.current;
    try {
      const row = await loadMember(c);
      if (seq.current !== n || context.current !== c) return;
      update(row);
      warn("");
    } catch (err) {
      if (seq.current !== n || context.current !== c) return;
      if (err instanceof Problem && [403, 401, 404].includes(err.status)) {
        context.current = null;
        update(undefined);
      }
      warn(readableError(err));
    }
  }, []);
  useEffect(() => {
    let disposed = false;
    const init = async () => {
      try {
        const valid = await memberSession();
        if (!disposed) {
          context.current = valid;
          await refresh();
        }
      } catch (e) {
        if (!disposed) warn(readableError(e));
      }
    };
    void init();
    const poll = () => {
      if (!document.hidden) void refresh();
    };
    const timer = setInterval(poll, 3000);
    const back = () => focus(currentRoom());
    window.addEventListener("popstate", back);
    document.addEventListener("visibilitychange", poll);
    return () => {
      disposed = true;
      context.current = null;
      clearInterval(timer);
      window.removeEventListener("popstate", back);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh]);
  if (!state)
    return (
      <main className="club-loading">
        {err ? (
          <>
            <p role="alert">{err}</p>
            <a href="?as=c1-e1">เปิดแชตสมาชิกสาธิต</a>
          </>
        ) : (
          <span>กำลังเปิดแชต…</span>
        )}
      </main>
    );
  const data = state;
  const perform: MemberOperation = async (action, body, request) => {
    try {
      const result = await withMember(data, action, body, request);
      await refresh();
      return result;
    } catch (e) {
      await refresh();
      throw e;
    }
  };
  function select(id: string) {
    if (id !== room) {
      if (id) history.pushState(null, "", roomUrl(id));
      else history.replaceState(null, "", roomUrl(""));
      focus(id);
    }
  }
  const rows = data.chat?.threads || [],
    active = rows.find((t) => t.id === room);
  const list = rows
    .filter(
      (t) =>
        (!unread || !!t.unread || t.invited) &&
        t.name.toLowerCase().includes(term.trim().toLowerCase()),
    )
    .sort(
      (a, b) =>
        Number(!!b.invited) - Number(!!a.invited) ||
        b.last.localeCompare(a.last),
    );
  return (
    <main className={"club-inbox" + (room ? " club-open" : "")}>
      <div className="club-list">
        <header>
          <div>
            <h1>แชต</h1>
            <small>
              รุ่น {data.cohort.number} · {data.cohort.label}
            </small>
          </div>
          {data.chat?.allowCircles && (
            <button
              className="club-icon"
              onClick={() => create(true)}
              aria-label="สร้างกลุ่มย่อย"
            >
              <SquarePen size={22} />
            </button>
          )}
        </header>
        <div className="club-find">
          <Search size={17} />
          <input
            type="search"
            value={term}
            aria-label="ค้นหาห้องแชต"
            placeholder="ค้นหาชื่อผู้ดูแลหรือชื่อกลุ่ม"
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="club-switch">
          <button aria-pressed={!unread} onClick={() => setUnread(false)}>
            ทั้งหมด
          </button>
          <button aria-pressed={unread} onClick={() => setUnread(true)}>
            ยังไม่อ่าน {rows.filter((r) => r.unread || r.invited).length}
          </button>
        </div>
        {err && <p role="alert">{err}</p>}
        <div className="club-threads">
          {["ผู้ดูแลของฉัน", "กลุ่มของฉัน"].map((name, k) => {
            const items = list.filter((t) =>
              k ? t.kind !== "direct" : t.kind === "direct",
            );
            if (!items.length) return null;
            return (
              <section key={name} aria-label={name}>
                <h2>{name}</h2>
                {items.map((t) => (
                  <InboxItem
                    key={t.id}
                    thread={t}
                    selected={t.id === room}
                    open={() => select(t.id)}
                  />
                ))}
              </section>
            );
          })}
          {!list.length && (
            <p className="club-empty">
              {unread ? (
                <>
                  <Check size={30} />
                  อ่านครบแล้ว
                </>
              ) : term ? (
                "ไม่พบห้องที่ค้นหา"
              ) : (
                "ยังไม่มีห้องที่เปิดให้คุย"
              )}
            </p>
          )}
        </div>
        <a className="club-shortcut" href={portalPath(data, "calendar")}>
          <span>กำหนดการและบริการสมาชิก</span>
          <ArrowRight size={18} />
        </a>
      </div>
      {active ? (
        <MemberConversation
          key={active.id}
          data={data}
          thread={active}
          run={perform}
          back={() => select("")}
          problem={err}
        />
      ) : (
        <section className="club-welcome">
          <MessageCircle size={42} strokeWidth={1.4} />
          {room ? (
            <>
              <h2>ห้องนี้ไม่เปิดให้คุณเข้าถึงแล้ว</h2>
              <button className="club-primary" onClick={() => select("")}>
                กลับไปที่แชต
              </button>
            </>
          ) : (
            <>
              <h2>เลือกห้องเพื่อเริ่มคุย</h2>
              <p>ส่งข้อความถึงผู้ดูแลหรือเพื่อนในกลุ่มของคุณ</p>
            </>
          )}
        </section>
      )}
      {newGroup && (
        <NewCircle
          data={data}
          run={perform}
          done={(id) => {
            create(false);
            if (id) select(id);
          }}
        />
      )}
    </main>
  );
}
