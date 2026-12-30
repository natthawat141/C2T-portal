import { chatPreviewText } from "@c2t/types/office-chat";
import { useChatLabels } from "./labels";
import { ConversationPreview } from "../components/ConversationPreview";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { chatPath } from "../state/chatDraft";
import { memberChatCopy } from "@/i18n/memberChat";
import { guideTitle } from "@/i18n/guide";
import {
  type CSSProperties,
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
  Headset,
  Check,
  MessageCircle,
  Search,
  SquarePen,
  X,
} from "lucide-react";
import { PortalApiError } from "@c2t/api-client";
import { Problem } from "@c2t/api-client/office";
import type { ChatThread, OfficeData } from "@c2t/types/office";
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
  embedded,
}: {
  thread: ChatThread;
  selected: boolean;
  open: () => void;
  embedded: boolean;
}) {
  const { l, region } = useChatLabels();
  const recent = t.posts.at(-1);
  const content = t.invited
    ? l.invitation
    : recent?.hidden
      ? l.hidden
      : (recent ? chatPreviewText(recent, l) : "") ||
        (t.kind === "direct"
          ? l.myRm
          : t.kind === "main"
            ? l.mainRoom
            : t.kind === "class"
              ? l.classRoom
              : l.circle);
  if (embedded)
    return (
      <ScheduleLink
        className="club-row inbox-room relative min-h-[78px] py-2"
        data-room-kind={t.kind}
        aria-current={selected ? "page" : undefined}
        to={chatPath(t.id)}
      >
        <ConversationPreview thread={asMemberThread(t)} inbox>
          {recent?.self ? l.you : ""}
          {content}
        </ConversationPreview>
      </ScheduleLink>
    );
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
type PortalInbox = {
  room: string;
  height: string;
  load: () => Promise<OfficeData>;
  post: typeof withMember;
  select: (id: string) => void;
  showInbox: (rows: ReturnType<typeof asMemberThread>[]) => void;
};
export function OfficeInbox({ portal }: { portal?: PortalInbox }) {
  const Container = portal ? "section" : "main";
  const { load, showInbox } = portal ?? {};
  const { l, language, setLanguage } = useChatLabels();
  const [state, update] = useState<OfficeData>(),
    [err, warn] = useState(""),
    [standaloneRoom, focus] = useState(currentRoom),
    [term, search] = useState(""),
    [guide, showGuide] = useState(() => !portal && location.hash === "#guide"),
    [newGroup, create] = useState(false),
    [unread, setUnread] = useState(false);
  const room = portal?.room ?? standaloneRoom;
  const reader = useRef<(() => Promise<OfficeData>) | null>(null);
  const readVersion = useRef(0);
  const refreshing = useRef(false);
  const refresh = useCallback(async () => {
    const read = reader.current;
    if (!read) return;
    const version = ++readVersion.current;
    refreshing.current = true;
    try {
      const row = await read();
      if (readVersion.current !== version || reader.current !== read) return;
      update(row);
      showInbox?.((row.chat?.threads ?? []).map(asMemberThread));
      warn("");
    } catch (err) {
      if (readVersion.current !== version || reader.current !== read) return;
      if (
        (err instanceof Problem || err instanceof PortalApiError) &&
        [403, 401, 404].includes(err.status)
      ) {
        if (!load) reader.current = null;
        update(undefined);
        showInbox?.([]);
      }
      warn(readableError(err));
    } finally {
      if (readVersion.current === version) refreshing.current = false;
    }
  }, [load, showInbox]);
  useEffect(() => {
    let disposed = false;
    const init = async () => {
      try {
        if (load) {
          reader.current = () => load();
        } else {
          const member = await memberSession();
          if (disposed) return;
          reader.current = () => loadMember(member);
        }
        await refresh();
      } catch (e) {
        if (!disposed) warn(readableError(e));
      }
    };
    void init();
    const poll = () => {
      // A slow read may outlast the timer. Only a user action may supersede it.
      if (!document.hidden && !refreshing.current) void refresh();
    };
    const timer = setInterval(poll, 3000);
    const back = () => focus(currentRoom());
    if (!load) window.addEventListener("popstate", back);
    window.addEventListener("online", poll);
    document.addEventListener("visibilitychange", poll);
    return () => {
      disposed = true;
      reader.current = null;
      window.removeEventListener("online", poll);
      clearInterval(timer);
      window.removeEventListener("popstate", back);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [load, refresh]);
  if (!state)
    return (
      <Container className="club-loading">
        {err ? (
          <>
            <p role="alert">{err}</p>
            {portal ? (
              <button type="button" onClick={() => void refresh()}>
                {memberChatCopy[language].retry}
              </button>
            ) : (
              <a href="?as=c1-e1">{l.openSample}</a>
            )}
          </>
        ) : (
          <span>{l.loading}</span>
        )}
      </Container>
    );
  const data = state;
  const perform: MemberOperation = async (action, body, request) => {
    try {
      return await (portal?.post ?? withMember)(data, action, body, request);
    } finally {
      await refresh();
    }
  };
  function select(id: string) {
    if (id !== room) {
      if (portal) return portal.select(id);
      if (id) history.pushState(null, "", roomUrl(id));
      else history.replaceState(null, "", roomUrl(""));
      focus(id);
    }
  }
  const rows = data.chat?.threads || [],
    active = rows.find((t) =>
      room === "rm-concierge" ? t.kind === "direct" : t.id === room,
    );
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
    <Container
      className={
        "club-inbox" +
        (room ? " club-open" : "") +
        (portal ? " club-portal" : "")
      }
      style={
        portal
          ? ({ "--cuw-chat-height": portal.height } as CSSProperties)
          : undefined
      }
    >
      <div className="club-list">
        <header>
          <div>
            <h1>{l.inbox}</h1>
            <small>
              {l.cohort.replace("{n}", String(data.cohort.number))} ·{" "}
              {data.cohort.label}
            </small>
          </div>
          {portal ? (
            <ScheduleLink
              className="club-icon"
              title={memberChatCopy[language].helpCenter}
              aria-label={memberChatCopy[language].helpCenter}
              to="/support"
            >
              <Headset size={22} />
            </ScheduleLink>
          ) : (
            <>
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
            </>
          )}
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
        {!portal && <div data-tour-start="" />}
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
          {!portal && (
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
          )}
        </div>
        {err && <p role="alert">{err}</p>}
        <div className="club-threads" data-member-scroll="">
          {[l.myRm, l.deal, l.myGroups].map((name, k) => {
            const items = list.filter((t) =>
              k === 0
                ? t.kind === "direct"
                : k === 1
                  ? t.kind === "deal"
                  : t.kind !== "direct" && t.kind !== "deal",
            );
            if (!items.length) return null;
            return (
              <section key={name} aria-label={name}>
                <h2>{name}</h2>
                {items.map((t) => (
                  <InboxItem
                    key={t.id}
                    thread={t}
                    embedded={!!portal}
                    selected={t.id === active?.id}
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
        {!portal && (
          <a className="club-shortcut" href={portalPath(data, "calendar")}>
            <span>{l.calendar}</span>
            <ArrowRight size={18} />
          </a>
        )}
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
      {!portal && (
        <Suspense fallback={null}>
          <InboxTour
            data={data}
            room={!!active}
            select={select}
            guide={() => showGuide(true)}
            hidden={guide || newGroup}
          />
        </Suspense>
      )}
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
    </Container>
  );
}
