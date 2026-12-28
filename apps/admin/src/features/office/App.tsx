import { useEffect, useRef, useState } from "react";
import { useLocalStorage, useMediaQuery } from "@mantine/hooks";
import { toast } from "sonner";
import type {
  OfficeData,
  OfficeContext,
  WorkSession,
  AccessProfile,
  PageKey,
} from "@c2t/types/office";
import { api, Problem } from "./services/http";
import { Office, type Query, type Edit } from "./lib/context";
import { links } from "./lib/navigation";
import { SidePanel, SignIn, Palette } from "./components/Shell";
import { ResizableSide } from "./components/ResizableSide";
import { Editor, Button, Empty } from "./components/Controls";
import { Desk } from "./components/Desk";
import { Page } from "./pages/Page";

const read = () => new URLSearchParams(location.search);
function readRoute(c: OfficeContext): Query {
  const url = read();
  const view = url.get("view") as PageKey;
  if (!c.pages.includes(view)) return { view: c.pages[0] };
  return {
    view,
    ...Object.fromEntries(
      [
        "id",
        "event",
        "tab",
        "filter",
        "from",
        "query",
        "sort",
        "start",
        "end",
        "group",
        "owner",
        "kind",
        "section",
        "recordTab",
      ].flatMap((k) => (url.get(k) ? [[k, url.get(k)]] : [])),
    ),
  };
}
function remember(c: OfficeContext, q: Query, replace = false) {
  const url = new URL(location.href);
  url.search = "";
  for (const [key, value] of Object.entries({
    cohort: c.cohort,
    grant: c.grant,
    ...q,
  }))
    if (value) url.searchParams.set(key, value);
  history[replace ? "replaceState" : "pushState"]({}, "", url);
  document.title = links[q.view][0] + " · C2T Workspace";
}
function choose(me: WorkSession) {
  const url = read(),
    grant = url.get("grant"),
    cohort = url.get("cohort");
  if (cohort || grant)
    return me.contexts.find(
      (c) => (!cohort || c.cohort === cohort) && (!grant || c.grant === grant),
    );
  return me.contexts.length === 1 || me.contexts[0].role === "M"
    ? me.contexts[0]
    : undefined;
}
const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "ยังเปิดข้อมูลไม่ได้";
export default function App() {
  const [review, setReview] = useState(false);
  const [desk, showDesk] = useState<"pick" | "personal" | "invalid">();
  const [profiles, setProfiles] = useState<AccessProfile[]>([]),
    [session, setSession] = useState<WorkSession>(),
    [d, setD] = useState<OfficeData>(),
    [q, setQ] = useState<Query>({ view: "members" });
  const [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(false);
  const [editor, edit] = useState<Edit>(),
    [menu, setMenu] = useState(false),
    [palette, search] = useState(false);
  const [compact, toggle] = useLocalStorage<boolean>({
    key: "office.nav",
    defaultValue: false,
    getInitialValueInEffect: false,
    sync: false,
    serialize: (mini) => (mini ? "mini" : "wide"),
    deserialize: (value) => value === "mini",
  });
  const narrow = !!useMediaQuery("(max-width: 880px)");
  const count = useRef(0),
    attempt = useRef<Record<string, string>>({}),
    lock = useRef(false),
    account = useRef("");
  function go(to: Query, replace = false) {
    if (!d || !d.context.pages.includes(to.view)) return;
    setMenu(false);
    setQ(to);
    remember(d.context, to, replace);
  }
  function reset() {
    showDesk(undefined);
    count.current++;
    setMenu(false);
    edit(undefined);
    search(false);
    setSession(undefined);
    setD(undefined);
    setOffline(false);
    attempt.current = {};
  }
  async function show(me: WorkSession, c: OfficeContext, route: Query) {
    const n = ++count.current;
    setLoading(true);
    setError("");
    setMenu(false);
    search(false);
    edit(undefined);
    try {
      const data = await api.load(c);
      if (count.current !== n) return;
      account.current = me.user;
      setSession(me);
      setD(data);
      setQ(route);
      showDesk(undefined);
      remember(c, route, true);
      setOffline(false);
    } catch (e) {
      if (n === count.current) {
        setError(errorText(e));
        reset();
        setLoading(false);
      }
    } finally {
      if (n === count.current) setLoading(false);
    }
  }
  async function open(id?: string) {
    if (lock.current) return;
    setLoading(true);
    setError("");
    reset();
    const n = count.current;
    try {
      const config = await api.authConfig();
      if (count.current !== n) return;
      setReview(config.review);
      const choices = config.review ? await api.accounts() : [];
      if (count.current !== n) return;
      setProfiles(choices);
      const login = config.review ? (id ?? read().get("as")) : undefined;
      const me = login ? await api.login(login) : await api.me();
      if (count.current !== n) return;
      if (id) history.replaceState({}, "", location.pathname);
      const c = choose(me);
      if (!c) {
        setSession(me);
        account.current = me.user;
        showDesk(
          read().has("cohort") || read().has("grant") ? "invalid" : "pick",
        );
        setLoading(false);
        return;
      }
      await show(me, c, id ? { view: c.pages[0] } : readRoute(c));
    } catch (e) {
      if (count.current === n) {
        if (!(e instanceof Problem && e.status === 401)) setError(errorText(e));
        setLoading(false);
      }
    }
  }
  async function logout() {
    if (lock.current) return;
    try {
      await api.logout();
    } catch (e) {
      toast.error(errorText(e));
      return;
    }
    const prefix = "office.draft:" + account.current + ":";
    for (const key of Object.keys(sessionStorage))
      if (key.startsWith(prefix)) sessionStorage.removeItem(key);
    history.replaceState({}, "", location.pathname);
    reset();
    setError("");
    setLoading(false);
  }
  async function reload(quiet = false) {
    if (!d || lock.current) return;
    const n = ++count.current;
    try {
      const updates = await api.load(d.context);
      if (n === count.current) {
        setD(updates);
        setOffline(false);
        if (!quiet) toast.success("ข้อมูลเป็นปัจจุบันแล้ว");
      }
    } catch (e) {
      if (n !== count.current) return;
      if (e instanceof Problem && [401, 403].includes(e.status)) {
        setError(errorText(e));
        reset();
        setLoading(false);
      } else {
        setOffline(true);
        if (!quiet) toast.error(errorText(e));
      }
    }
  }
  async function run(action: string, body: object, version?: number) {
    if (!d || lock.current || !d.context.actions.includes(action)) return null;
    const key = JSON.stringify([
      d.context.id,
      d.context.cohort,
      d.context.grant,
      action,
      body,
    ]);
    const request = attempt.current[key] ?? crypto.randomUUID();
    attempt.current[key] = request;
    setBusy(true);
    lock.current = true;
    count.current++;
    try {
      const current = latest.current.d;
      if (
        !current ||
        current.context.grant !== d.context.grant ||
        current.context.cohort !== d.context.cohort
      )
        throw new Problem(403, "ขอบเขตการทำงานเปลี่ยนไปแล้ว กรุณาเปิดรายการใหม่");
      const result = await api.post(
        d.context,
        version ?? current.version,
        action,
        body,
        request,
      );
      delete attempt.current[key];
      try {
        let active = d.context;
        if (
          action === "course.create" ||
          action === "member.review" ||
          action === "member.status" ||
          action.startsWith("grant.") ||
          action.startsWith("staff.")
        ) {
          const fresh = await api.me();
          setSession(fresh);
          setProfiles(fresh.review ? await api.accounts() : []);
          active =
            fresh.contexts.find((c) => c.grant === d.context.grant) ??
            fresh.contexts[0];
        }
        const data = await api.load(active);
        setD(data);
        setOffline(false);
        if (result.message)
          toast.success(
            result.message,
            action === "task.progress" ? { position: "top-center" } : undefined,
          );
      } catch (err) {
        if (err instanceof Problem && [401, 403].includes(err.status)) {
          reset();
          setError(errorText(err));
          setLoading(false);
        } else {
          setOffline(true);
          toast.warning("บันทึกแล้ว แต่ยังโหลดข้อมูลล่าสุดไม่ได้");
        }
      }
      return result;
    } catch (e) {
      if (
        action === "deal.work" &&
        e instanceof Problem &&
        [403, 404, 409].includes(e.status)
      ) {
        try {
          const synced = await api.load(d.context);
          if (
            latest.current.d?.context.grant !== d.context.grant ||
            latest.current.d?.context.cohort !== d.context.cohort
          )
            return null;
          setD(synced);
          const id = (body as { id?: string }).id;
          const current = synced.deals.find((row) => row.id === id);
          if (
            !current ||
            (synced.context.role === "B" &&
              current.owner !== synced.context.id) ||
            ["won", "lost", "withdrawn"].includes(current.stage)
          ) {
            edit(undefined);
            toast.warning("ดีลนี้ปิดหรือเปลี่ยนสิทธิ์แล้ว ไม่มีการบันทึกเพิ่ม");
          } else {
            toast.warning("ข้อมูลดีลเปลี่ยนแล้ว กรุณาเปิดผลล่าสุดก่อนแก้ไขอีกครั้ง");
          }
        } catch {
          reset();
          setError("โหลดสิทธิ์ล่าสุดไม่ได้ กรุณาเข้าสู่ระบบอีกครั้ง");
        }
        return null;
      }
      if (e instanceof Problem && [401, 403].includes(e.status)) {
        if (e.status === 401) {
          reset();
          setError(errorText(e));
        } else toast.error(errorText(e));
      } else if (e instanceof Problem && e.status === 409) {
        toast.warning(e.message, { duration: 6500 });
        try {
          const synced = await api.load(d.context);
          setD(synced);
        } catch {
          setOffline(true);
        }
      } else toast.error(errorText(e), { duration: 5000 });
      return null;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const latest = useRef({
    open,
    reload,
    d,
    session,
    show,
    editor,
    menu,
    palette,
    desk,
    q,
  });
  latest.current = {
    open,
    reload,
    d,
    session,
    show,
    editor,
    menu,
    palette,
    desk,
    q,
  };
  useEffect(() => {
    void latest.current.open();
    const handle = () => {
      const { d, session, show } = latest.current;
      if (!session) return;
      if (lock.current) {
        if (d) remember(d.context, latest.current.q, true);
        return;
      }
      const ctx = choose(session);
      if (!ctx) {
        showDesk("pick");
        return;
      }
      showDesk(undefined);
      if (!d) {
        void show(session, ctx, readRoute(ctx));
        return;
      }
      if (ctx.grant !== d.context.grant)
        void show(session, ctx, readRoute(ctx));
      else {
        setQ(readRoute(ctx));
        setMenu(false);
        edit(undefined);
        search(false);
      }
    };
    const keyboard = (e: KeyboardEvent) => {
      if (
        (e.ctrlKey || e.metaKey) &&
        e.key.toLowerCase() === "k" &&
        !latest.current.desk &&
        !latest.current.editor &&
        latest.current.d
      ) {
        e.preventDefault();
        setMenu(false);
        search((old) => !old);
      }
    };
    let last = Date.now();
    let polling = false;
    const refresh = async () => {
      const { d, q, editor, reload } = latest.current;
      const fast = [
        "work",
        "team",
        "chats",
        "tasks",
        "queue",
        "cases",
        "portal",
        "invitations",
        "needs",
        "deals",
        "network",
      ].includes(q.view);
      if (
        latest.current.desk ||
        polling ||
        document.hidden ||
        !d ||
        lock.current ||
        editor ||
        Date.now() - last < (fast ? 3800 : 17600)
      )
        return;
      polling = true;
      try {
        await reload(true);
      } finally {
        polling = false;
        last = Date.now();
      }
    };
    const timer = setInterval(() => void refresh(), 2000);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("popstate", handle);
    document.addEventListener("keydown", keyboard);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("popstate", handle);
      document.removeEventListener("keydown", keyboard);
    };
  }, []);
  if (loading)
    return (
      <main className="loader-view" aria-busy="true">
        <aside />
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} />
        ))}
      </main>
    );
  if (session && desk)
    return (
      <Desk
        session={session}
        startQueue={desk === "personal"}
        invalid={desk === "invalid"}
        current={d?.context}
        cancel={
          d
            ? () => {
                showDesk(undefined);
                void reload(true);
              }
            : undefined
        }
        logout={logout}
        choose={(c, to) => {
          const target =
            to ??
            (!d && desk !== "invalid" ? readRoute(c) : { view: c.pages[0] });
          void show(session, c, target);
        }}
      />
    );
  if (!d || !session)
    return (
      <SignIn
        review={review}
        profiles={profiles}
        login={open}
        error={error}
        pending={loading}
        retry={() => void open()}
      />
    );
  // Switching evidence inside the gradebook must keep filters, scroll and focus.
  const matrix =
    q.view === "scores" &&
    d.gradebook &&
    (q.tab === "matrix" || (!q.tab && !q.event));
  const pageKey = matrix
    ? [d.context.grant, q.view, "matrix"]
    : [d.context.grant, q.view, q.event, q.tab];
  return (
    <Office.Provider
      value={{
        d,
        q,
        editing: !!editor,
        go,
        session,
        profiles,
        can: (key) => d.context.actions.includes(key),
        run,
        edit,
        busy,
        reload: () => void reload(),
        refreshQuietly: () => void reload(true),
        patch: (partial, replace) => go({ ...q, ...partial }, replace),
        chooseDesk: (personal = false) => {
          if (!lock.current) {
            setMenu(false);
            search(false);
            showDesk(personal ? "personal" : "pick");
          }
        },
        switchContext: (x, to) => {
          if (lock.current || (!to && x.grant === d.context.grant)) return;
          if (to) {
            void show(session, x, to);
            return;
          }
          if (x.cohort !== d.context.cohort)
            toast.info("เปิดรุ่นใหม่แล้ว ล้างรายชื่อที่เลือกและตัวกรองเดิม");
          void show(session, x, {
            view: x.pages.includes(q.view) ? q.view : x.pages[0],
            tab:
              q.view === "cohorts" && x.pages.includes("cohorts")
                ? "manage"
                : undefined,
          });
        },
        switchProfile: (id) => (id ? void open(id) : void logout()),
        logout: () => void logout(),
        menu: () => setMenu(true),
        search: () => search(true),
        isMobile: narrow,
        compact,
        toggle: () => toggle(!compact),
      }}
    >
      <ResizableSide
        side={
          <SidePanel
            key={d.context.grant}
            opened={menu}
            close={() => setMenu(false)}
          />
        }
      >
        <main className="office-main" aria-busy={busy}>
          {offline && (
            <div className="offline" role="status">
              ยังไม่ได้ข้อมูลล่าสุด ร่างยังอยู่
              <Button onClick={() => void reload()}>โหลดอีกครั้ง</Button>
            </div>
          )}
          {busy && <div className="saving" aria-label="กำลังบันทึก" />}
          {d.context.pages.includes(q.view) ? (
            <Page key={pageKey.join(":")} />
          ) : (
            <Empty
              title="ไม่มีสิทธิ์เปิดหน้านี้"
              action={
                <Button onClick={() => go({ view: d.context.pages[0] })}>
                  กลับหน้าหลัก
                </Button>
              }
            />
          )}
        </main>
      </ResizableSide>
      {palette && <Palette close={() => search(false)} />}
      {editor && <Editor edit={editor} close={() => edit(undefined)} />}
    </Office.Provider>
  );
}
