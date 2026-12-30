import { useEffect, useRef, useState } from "react";
import { useLocalStorage, useMediaQuery } from "@mantine/hooks";
import { toast } from "sonner";
import type {
  OfficeData,
  OfficeContext,
  WorkSession,
  AccessProfile,
} from "@c2t/types/office";
import { uploadOfficeMedia, type LoginConfig } from "@c2t/api-client/office";
import { api, Problem, sameScope } from "./services/http";
import { Office, type Query, type Edit } from "./lib/context";
import {
  chooseContext,
  readRoute,
  rememberRoute,
  routeParams,
} from "./lib/route";
import { useWorkspacePolling } from "./hooks/useWorkspacePolling";
import { SidePanel, SignIn, Palette } from "./components/Shell";
import { ResizableSide } from "./components/ResizableSide";
import { Editor, Button, Empty } from "./components/Controls";
import { Desk } from "./components/Desk";
import { Page } from "./pages/Page";

const errorText = (e: unknown) =>
  e instanceof Error ? e.message : "ยังเปิดข้อมูลไม่ได้";
export default function App() {
  const [authConfig, setAuthConfig] = useState<LoginConfig>();
  const [desk, showDesk] = useState<"pick" | "personal" | "invalid">();
  const [profiles, setProfiles] = useState<AccessProfile[]>([]),
    [session, setSession] = useState<WorkSession>(),
    [workspace, setWorkspace] = useState<OfficeData>(),
    [route, setRoute] = useState<Query>({ view: "members" });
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
  const requestVersion = useRef(0),
    retryIds = useRef<Record<string, string>>({}),
    commandPending = useRef(false),
    account = useRef("");
  function go(to: Query, replace = false) {
    if (!workspace || !workspace.context.pages.includes(to.view)) return;
    setMenu(false);
    setRoute(to);
    rememberRoute(workspace.context, to, replace);
  }
  function reset() {
    showDesk(undefined);
    requestVersion.current++;
    setMenu(false);
    edit(undefined);
    search(false);
    setSession(undefined);
    setWorkspace(undefined);
    setOffline(false);
    retryIds.current = {};
  }
  async function show(me: WorkSession, context: OfficeContext, route: Query) {
    const generation = ++requestVersion.current;
    // Stop readers of the previous grant before waiting for the new snapshot.
    setWorkspace(undefined);
    setSession(me);
    setLoading(true);
    setError("");
    setMenu(false);
    search(false);
    edit(undefined);
    try {
      const data = await api.load(context);
      if (requestVersion.current !== generation) return;
      account.current = me.user;
      setWorkspace(data);
      setRoute(route);
      showDesk(undefined);
      rememberRoute(context, route, true);
      setOffline(false);
    } catch (e) {
      if (generation === requestVersion.current) {
        setError(errorText(e));
        reset();
        setLoading(false);
      }
    } finally {
      if (generation === requestVersion.current) setLoading(false);
    }
  }
  async function open(id?: string) {
    if (commandPending.current) return;
    setLoading(true);
    setError("");
    reset();
    const generation = requestVersion.current;
    try {
      const config = await api.authConfig();
      if (requestVersion.current !== generation) return;
      const review = import.meta.env.MODE !== "portal" && config.review;
      setAuthConfig({ ...config, review });
      const choices = review ? await api.accounts() : [];
      if (requestVersion.current !== generation) return;
      setProfiles(choices);
      const login = review ? (id ?? routeParams().get("as")) : undefined;
      const me = login ? await api.login(login) : await api.me();
      if (requestVersion.current !== generation) return;
      if (me.review !== review) throw new Error("ตรวจสอบประเภทเซสชันไม่ได้");
      if (id) history.replaceState({}, "", location.pathname);
      const context = chooseContext(me);
      if (!context) {
        setSession(me);
        account.current = me.user;
        showDesk(
          routeParams().has("cohort") || routeParams().has("grant")
            ? "invalid"
            : "pick",
        );
        setLoading(false);
        return;
      }
      await show(
        me,
        context,
        id ? { view: context.pages[0] } : readRoute(context),
      );
    } catch (e) {
      if (requestVersion.current === generation) {
        if (!(e instanceof Problem && e.status === 401)) setError(errorText(e));
        setLoading(false);
      }
    }
  }
  async function logout() {
    if (commandPending.current) return;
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
    if (
      !workspace ||
      loading ||
      commandPending.current ||
      latest.current.workspace !== workspace
    )
      return;
    const generation = ++requestVersion.current;
    try {
      const updates = await api.load(workspace.context);
      if (generation === requestVersion.current) {
        setWorkspace(updates);
        setOffline(false);
        if (!quiet) toast.success("ข้อมูลเป็นปัจจุบันแล้ว");
      }
    } catch (e) {
      if (generation !== requestVersion.current) return;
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
  async function saveStaffProfile(name: string, photo?: File | null) {
    if (!workspace || commandPending.current)
      throw new Error("กำลังบันทึกรายการอื่น กรุณาลองอีกครั้ง");
    const { context } = workspace;
    commandPending.current = true;
    setBusy(true);
    requestVersion.current++;
    let refresh = false;
    try {
      const avatarUploadId = photo
        ? (await uploadOfficeMedia(context, photo, "avatar")).uploadId
        : photo;
      const me = await api.updateStaffProfile(context, name, avatarUploadId);
      const active = me.contexts.find((c) => sameScope(c, context));
      if (!active || me.user !== context.id)
        throw new Problem(403, "บัญชีหรือสิทธิ์เปลี่ยนแล้ว กรุณาเข้าสู่ระบบใหม่");
      setSession(me);
      setProfiles((rows) =>
        rows.map((p) => (p.id === me.user ? { ...p, name: me.name } : p)),
      );
      setWorkspace((d) => d && { ...d, context: active });
      refresh = true;
      toast.success("บันทึกโปรไฟล์แล้ว");
    } catch (e) {
      refresh = e instanceof Problem && e.status === 409;
      if (e instanceof Problem && [401, 403].includes(e.status)) {
        reset();
        setError(errorText(e));
      }
      throw e;
    } finally {
      commandPending.current = false;
      setBusy(false);
      if (refresh) void reload(true);
    }
  }
  async function run(action: string, body: object, version?: number) {
    if (
      !workspace ||
      commandPending.current ||
      !workspace.context.actions.includes(action)
    )
      return null;
    const key = JSON.stringify([
      workspace.context.id,
      workspace.context.cohort,
      workspace.context.grant,
      action,
      body,
    ]);
    const request = retryIds.current[key] ?? crypto.randomUUID();
    retryIds.current[key] = request;
    setBusy(true);
    commandPending.current = true;
    requestVersion.current++;
    try {
      const current = latest.current.workspace;
      if (!current || !sameScope(current.context, workspace.context))
        throw new Problem(403, "ขอบเขตการทำงานเปลี่ยนไปแล้ว กรุณาเปิดรายการใหม่");
      const result = await api.post(
        workspace.context,
        version ?? current.version,
        action,
        body,
        request,
      );
      delete retryIds.current[key];
      try {
        let active = workspace.context;
        if (
          action === "course.create" ||
          action === "member.review" ||
          action === "member.status" ||
          action.startsWith("grant.") ||
          action.startsWith("staff.")
        ) {
          const fresh = await api.me();
          setSession(fresh);
          setProfiles(
            import.meta.env.MODE !== "portal" && fresh.review
              ? await api.accounts()
              : [],
          );
          const renewed = fresh.contexts.find((next) =>
            sameScope(next, workspace.context),
          );
          // Never move a completed command or an open editor into a different grant.
          if (!renewed) {
            setWorkspace(undefined);
            edit(undefined);
            search(false);
            showDesk("invalid");
            toast.warning("สิทธิ์เดิมเปลี่ยนแล้ว กรุณาเลือกพื้นที่ทำงานใหม่");
            return null;
          }
          active = renewed;
        }
        const data = await api.load(active);
        setWorkspace(data);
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
          const synced = await api.load(workspace.context);
          if (
            !latest.current.workspace ||
            !sameScope(latest.current.workspace.context, workspace.context)
          )
            return null;
          setWorkspace(synced);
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
          setWorkspace(await api.load(workspace.context));
        } catch (reloadError) {
          if (
            reloadError instanceof Problem &&
            [401, 403].includes(reloadError.status)
          ) {
            reset();
            setError(errorText(reloadError));
          } else setOffline(true);
        }
      } else toast.error(errorText(e), { duration: 5000 });
      return null;
    } finally {
      commandPending.current = false;
      setBusy(false);
    }
  }
  const handlers = { open, workspace, session, show, editor, desk, route };
  const latest = useRef(handlers);
  latest.current = handlers;
  useWorkspacePolling(
    route.view,
    !!workspace && !desk && !loading && !editor && !busy,
    reload,
  );
  useEffect(() => {
    void latest.current.open();
    const handle = () => {
      const { workspace, session, show } = latest.current;
      if (!session) return;
      if (commandPending.current) {
        if (workspace)
          rememberRoute(workspace.context, latest.current.route, true);
        return;
      }
      const ctx = chooseContext(session);
      if (!ctx) {
        requestVersion.current++;
        setLoading(false);
        showDesk("pick");
        return;
      }
      showDesk(undefined);
      if (!workspace) {
        void show(session, ctx, readRoute(ctx));
        return;
      }
      if (!sameScope(ctx, workspace.context))
        void show(session, ctx, readRoute(ctx));
      else {
        setRoute(readRoute(ctx));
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
        latest.current.workspace
      ) {
        e.preventDefault();
        setMenu(false);
        search((old) => !old);
      }
    };
    window.addEventListener("popstate", handle);
    document.addEventListener("keydown", keyboard);
    return () => {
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
        current={workspace?.context}
        cancel={
          workspace
            ? () => {
                showDesk(undefined);
                void reload(true);
              }
            : undefined
        }
        logout={logout}
        choose={(context, to) => {
          const target =
            to ??
            (!workspace && desk !== "invalid"
              ? readRoute(context)
              : { view: context.pages[0] });
          void show(session, context, target);
        }}
      />
    );
  if (!workspace || !session)
    return (
      <SignIn
        config={authConfig}
        profiles={profiles}
        login={open}
        error={error}
        pending={loading}
        retry={() => void open()}
      />
    );
  // Switching evidence inside the gradebook must keep filters, scroll and focus.
  const matrix =
    route.view === "scores" &&
    workspace.gradebook &&
    (route.tab === "matrix" || (!route.tab && !route.event));
  const pageKey = matrix
    ? [workspace.context.grant, route.view, "matrix"]
    : [workspace.context.grant, route.view, route.event, route.tab];
  return (
    <Office.Provider
      value={{
        d: workspace,
        q: route,
        editing: !!editor,
        go,
        session,
        profiles,
        can: (key) => workspace.context.actions.includes(key),
        run,
        edit,
        saveStaffProfile,
        busy,
        reload: () => void reload(),
        refreshQuietly: () => void reload(true),
        patch: (partial, replace) => go({ ...route, ...partial }, replace),
        chooseDesk: (personal = false) => {
          if (!commandPending.current) {
            setMenu(false);
            search(false);
            showDesk(personal ? "personal" : "pick");
          }
        },
        switchContext: (targetContext, to) => {
          if (
            commandPending.current ||
            (!to && targetContext.grant === workspace.context.grant)
          )
            return;
          if (to) {
            void show(session, targetContext, to);
            return;
          }
          if (targetContext.cohort !== workspace.context.cohort)
            toast.info("เปิดรุ่นใหม่แล้ว ล้างรายชื่อที่เลือกและตัวกรองเดิม");
          void show(session, targetContext, {
            view: targetContext.pages.includes(route.view)
              ? route.view
              : targetContext.pages[0],
            tab:
              route.view === "cohorts" &&
              targetContext.pages.includes("cohorts")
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
            key={workspace.context.grant}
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
          {workspace.context.pages.includes(route.view) ? (
            <Page key={pageKey.join(":")} />
          ) : (
            <Empty
              title="ไม่มีสิทธิ์เปิดหน้านี้"
              action={
                <Button
                  onClick={() => go({ view: workspace.context.pages[0] })}
                >
                  กลับหน้าหลัก
                </Button>
              }
            />
          )}
        </main>
      </ResizableSide>
      {palette && <Palette close={() => search(false)} />}
      {editor && (
        <Editor
          edit={editor}
          close={() => {
            edit(undefined);
            const trigger = editor.returnFocusTo;
            if (trigger)
              requestAnimationFrame(() =>
                trigger.focus({ preventScroll: true }),
              );
          }}
        />
      )}
    </Office.Provider>
  );
}
