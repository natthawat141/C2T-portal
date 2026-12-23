import { useChatLabels } from "./labels";
import { guideTitle } from "@/i18n/guide";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ArrowRight,
  BookOpen,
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

const InboxTour = lazy(() => import("./InboxTour"));
const InboxGuide = lazy(() => import("./InboxGuide"));
function NewCircle({
  data,
  run,
  done,
}: {
  data: OfficeData;
  run: MemberOperation;
  done: (id?: string) => void;
}) {
  const { l } = useChatLabels();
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
          <h2 id="new-circle">{l.newCircle}</h2>
          <button type="button" aria-label={l.close} onClick={() => done()}>
            <X size={21} />
          </button>
        </header>
        <label>
          {l.name}
          <input
            required
            value={title}
            onChange={(e) => name(e.target.value)}
            maxLength={72}
            placeholder={l.example}
          />
        </label>
        <label>
          {l.invite}
          <input
            type="search"
            value={term}
            onChange={(e) => search(e.target.value)}
            placeholder={l.findPeople}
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
          {!people.length && <p>{l.noResults}</p>}
        </div>
        <small>{l.consent}</small>
        {error && <p role="alert">{error}</p>}
        <button
          className="club-primary"
          type="submit"
          disabled={busy || !invite.length || !title.trim()}
        >
          {l.sendInvites.replace("{n}", String(invite.length))}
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
  const { l, region } = useChatLabels();
  const recent = t.posts.at(-1);
  const content = t.invited
    ? l.invitation
    : recent?.hidden
      ? l.hidden
      : recent?.text ||
        (t.kind === "direct"
          ? l.myRm
          : t.kind === "main"
            ? l.mainRoom
            : t.kind === "class"
              ? l.classRoom
              : l.circle);
  return (
    <button
      className="club-row"
      data-room-kind={t.kind}
      aria-current={selected ? "page" : undefined}
      onClick={open}
    >
      <ChatAvatar thread={asMemberThread(t)} className="size-12" />
      <span className="club-row-body">
        <span>
          <b>{t.name}</b>
          <time>{stamp(t.last, region, true)}</time>
        </span>
        <span>
          <span>
            {recent?.self ? l.you : ""}
            {content}
          </span>
          {!!t.unread && !t.muted && (
            <strong aria-label={l.unread + " " + t.unread}>{t.unread}</strong>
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
  const { l, language, setLanguage } = useChatLabels();
  const [state, update] = useState<OfficeData>(),
    [err, warn] = useState(""),
    [room, focus] = useState(currentRoom),
    [term, search] = useState(""),
    [guide, showGuide] = useState(() => location.hash === "#guide"),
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
            <a href="?as=c1-e1">{l.openSample}</a>
          </>
        ) : (
          <span>{l.loading}</span>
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
            <h1>{l.inbox}</h1>
            <small>
              {l.cohort.replace("{n}", String(data.cohort.number))} ·{" "}
              {data.cohort.label}
            </small>
          </div>
          <span data-tour-dock="inbox" />
          <select
            value={language}
            aria-label={l.lang}
            className="club-language"
            onChange={(e) => {
              const next = e.target.value;
              if (next === "th" || next === "zh" || next === "en")
                setLanguage(next);
            }}
          >
            <option value="th" lang="th">
              ไทย
            </option>
            <option value="zh" lang="zh">
              中文
            </option>
            <option value="en" lang="en">
              EN
            </option>
          </select>
          {data.chat?.allowCircles && (
            <button
              className="club-icon"
              onClick={() => create(true)}
              aria-label={l.newCircle}
            >
              <SquarePen size={22} />
            </button>
          )}
        </header>
        <div data-tour-start="" />
        <div className="club-find">
          <Search size={17} />
          <input
            type="search"
            value={term}
            aria-label={l.searchChats}
            placeholder={l.searchBy}
            onChange={(e) => search(e.target.value)}
          />
        </div>
        <div className="club-switch">
          <button aria-pressed={!unread} onClick={() => setUnread(false)}>
            {l.all}
          </button>
          <button aria-pressed={unread} onClick={() => setUnread(true)}>
            {l.unread} {rows.filter((r) => r.unread || r.invited).length}
          </button>
          <button
            type="button"
            className="club-guide"
            aria-label={guideTitle[language]}
            aria-haspopup="dialog"
            onClick={() => showGuide(true)}
          >
            <BookOpen size={17} />
            {{ th: "คู่มือ", en: "Guide", zh: "指南" }[language]}
          </button>
        </div>
        {err && <p role="alert">{err}</p>}
        <div className="club-threads">
          {[l.myRm, l.myGroups].map((name, k) => {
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
                  {l.caughtUp}
                </>
              ) : term ? (
                l.noMatch
              ) : (
                l.empty
              )}
            </p>
          )}
        </div>
        <a className="club-shortcut" href={portalPath(data, "calendar")}>
          <span>{l.calendar}</span>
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
              <h2>{l.noAccess}</h2>
              <button className="club-primary" onClick={() => select("")}>
                {l.back}
              </button>
            </>
          ) : (
            <>
              <h2>{l.choose}</h2>
              <p>{l.start}</p>
            </>
          )}
        </section>
      )}
      <Suspense fallback={null}>
        <InboxTour
          data={data}
          room={!!active}
          select={select}
          guide={() => showGuide(true)}
          hidden={guide || newGroup}
        />
      </Suspense>
      {guide && (
        <Suspense fallback={null}>
          <InboxGuide
            data={data}
            close={() => showGuide(false)}
            select={(id) => {
              search("");
              setUnread(false);
              select(id);
            }}
            create={() => create(true)}
          />
        </Suspense>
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
