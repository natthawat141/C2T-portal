import { api as loginApi } from "../services/http";
import {
  useState,
  useRef,
  useEffect,
  useLayoutEffect,
  lazy,
  Suspense,
} from "react";
import {
  TextInput,
  Stack,
  Drawer,
  Menu,
  Modal,
  ScrollArea,
  UnstyledButton,
  Button as MantineButton,
} from "@mantine/core";

import {
  BookOpen,
  Layers,
  ListTodo,
  PanelLeftClose,
  PanelLeftOpen,
  ArrowLeftRight,
  Search,
  ChevronsUpDown,
  LogOut,
  Check,
  ChevronRight,
  LoaderCircle,
  ShieldCheck,
} from "lucide-react";
import type { AccessProfile, PageKey } from "@c2t/types/office";
import { useOffice } from "../lib/context";
import { links, badges } from "../lib/navigation";
import { LocalRoles } from "./LocalRoles";
import { AppearanceButton } from "./AppearanceButton";
import { Avatar, Empty, SearchBox } from "./Controls";
const OfficeTour = lazy(() => import("./OfficeTour"));
const OfficeGuide = lazy(() => import("./OfficeGuide"));
function Side({ hide, guide }: { hide: () => void; guide: () => void }) {
  const {
    d,
    q,
    go,
    profiles,
    compact,
    toggle,
    isMobile,
    search,
    switchProfile,
    busy,
    editing,
    logout,
    session,
    chooseDesk,
    switchContext,
  } = useOffice();
  const [selecting, setSelecting] = useState(false);
  const short = compact && !isMobile;
  const stats = badges(d);
  const pages = d.context.pages;
  const clustered: Partial<Record<PageKey, PageKey>> = {
    queue: "tasks",
    history: "members",
    needs: "cases",
    ...(import.meta.env.MODE === "portal"
      ? {
          needs: "needs" as const,
          cases: "chats" as const,
          team: "tasks" as const,
          groups: "schedule" as const,
          cohorts: "schedule" as const,
          notices: "schedule" as const,
          cards: "members" as const,
          reviews: "scores" as const,
          permissions: "staff" as const,
          audit: "staff" as const,
        }
      : {}),
    alumni: "members",
    invitations: "schedule",
  };
  const parent = (k: PageKey) => {
    const x = clustered[k];
    return x && pages.includes(x) ? x : k;
  };
  const main = pages.filter((k) => parent(k) === k);
  const groups = [...new Set(main.map((k) => links[k][2]))];
  const many = session.contexts.length > 1 && d.context.role !== "M";
  const active = parent(q.view);
  const current = useRef<HTMLButtonElement>(null);
  const selected = short ? active : q.view;
  useLayoutEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [selected, short]);
  const entry = (k: PageKey, child = false) => {
    const [name, Icon] = links[k];
    const text = k === "chats" && d.context.role === "M" ? "แชตของฉัน" : name;
    const label =
      k === "cases" && active !== "cases" && parent("needs") === "cases"
        ? (stats.cases || 0) + (stats.needs || 0)
        : stats[k];
    return (
      <UnstyledButton
        key={k}
        ref={selected === k ? current : undefined}
        data-tour-nav={k}
        className={
          "nav-row" +
          (child ? " nav-child" : "") +
          (selected === k ? " current" : "")
        }
        title={text}
        aria-label={k === "ai" ? "เปิดหน้า C2T AI" : short ? text : undefined}
        aria-current={q.view === k ? "page" : undefined}
        onClick={() => {
          go({ view: k });
          hide();
        }}
      >
        <Icon size={16} />
        <span>{text}</span>
        {!!label && <em>{label}</em>}
      </UnstyledButton>
    );
  };
  const scope = session.contexts.filter((x) => x.cohort === d.context.cohort);
  return (
    <aside id="office-side" className={"side" + (short ? " mini" : "")}>
      <Menu
        opened={selecting}
        onChange={setSelecting}
        position="bottom-start"
        shadow="md"
        width={296}
        offset={5}
        withinPortal
      >
        <Menu.Target>
          <UnstyledButton
            className="workspace-switch"
            aria-label={"สลับบทบาท · " + d.context.title}
          >
            <span className="product-mark">
              C<span>2</span>T
            </span>
            <span className="ws-text">
              <strong>C2T Workspace</strong>
              <small>{d.context.title}</small>
            </span>
            <ChevronsUpDown size={15} />
          </UnstyledButton>
        </Menu.Target>
        <Menu.Dropdown>
          {scope.length > 1 && (
            <>
              <Menu.Label>สิทธิ์ของบัญชีนี้</Menu.Label>
              {scope.map((s) => (
                <Menu.Item
                  key={s.grant}
                  onClick={() => {
                    hide();
                    switchContext(s);
                  }}
                >
                  {s.title} · {s.team ?? s.task ?? "รุ่น"}
                </Menu.Item>
              ))}
              <Menu.Divider />
            </>
          )}
          {import.meta.env.C2T_LOCAL_PICKER && selecting && (
            <LocalRoles inMenu current={d.context} busy={busy || editing} />
          )}
          {profiles.length > 0 && <Menu.Label>สลับบัญชีสาธิตบนเครื่องนี้</Menu.Label>}
          <ScrollArea.Autosize mah="min(63dvh,560px)" type="auto">
            {profiles.map((p) => (
              <Menu.Item
                key={p.id}
                leftSection={<Avatar name={p.name} />}
                rightSection={
                  p.id === d.context.id ? <Check size={16} /> : undefined
                }
                onClick={() => {
                  hide();
                  switchProfile(p.id);
                }}
              >
                <span className="profile-option">
                  {p.title}
                  <small>{p.name}</small>
                </span>
              </Menu.Item>
            ))}
          </ScrollArea.Autosize>
          <Menu.Divider />
          <Menu.Item
            leftSection={<LogOut size={15} />}
            onClick={() => {
              hide();
              logout();
            }}
          >
            ออกจากระบบ
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>
      {many && (
        <UnstyledButton
          className="nav-row nav-cohort"
          onClick={() => chooseDesk()}
          title="กลับไปเลือกรุ่น"
          aria-label={"เลือกรุ่น · รุ่น " + d.cohort.number + " " + d.cohort.label}
        >
          <Layers size={16} />
          <span>
            รุ่น {d.cohort.number} · {d.cohort.label}
          </span>
          <ChevronsUpDown size={13} />
        </UnstyledButton>
      )}
      <UnstyledButton
        className="nav-row searchlink"
        title="ค้นหา"
        onClick={() => {
          hide();
          search();
        }}
      >
        <Search size={16} />
        <span>ค้นหา</span>
        <kbd>⌘ K</kbd>
      </UnstyledButton>
      <nav aria-label="เมนูหลังบ้าน">
        {groups.map((group, i) => (
          <div key={group} className="nav-group">
            {i > 0 && <div className="nav-section">{group}</div>}
            {main
              .filter((k) => links[k][2] === group)
              .map((k) => (
                <div key={k}>
                  {entry(k)}
                  {!short &&
                    active === k &&
                    pages
                      .filter((child) => child !== k && parent(child) === k)
                      .map((child) => entry(child, true))}
                  {k === "tasks" &&
                    d.context.role === "R" &&
                    session.contexts.filter((c) => c.role === "R").length >
                      1 && (
                      <UnstyledButton
                        className="nav-row nav-child"
                        title="งานของฉันทุกรุ่น"
                        onClick={() => chooseDesk(true)}
                      >
                        <ListTodo size={16} />
                        <span>งานของฉันทุกรุ่น</span>
                      </UnstyledButton>
                    )}
                </div>
              ))}
          </div>
        ))}
      </nav>
      <div className="side-footer">
        <div className="side-tools">
          <UnstyledButton
            type="button"
            className="nav-row"
            title="คู่มือการใช้งาน"
            aria-label="คู่มือการใช้งาน"
            aria-haspopup="dialog"
            onClick={guide}
          >
            <BookOpen size={16} />
            <span>คู่มือการใช้งาน</span>
          </UnstyledButton>
          <AppearanceButton />
        </div>
        {many && !short && (
          <UnstyledButton
            className="nav-row nav-return"
            onClick={() => chooseDesk()}
          >
            <Layers size={15} />
            <span>กลับไปเลือกรุ่น</span>
          </UnstyledButton>
        )}
        {import.meta.env.C2T_LOCAL_PICKER ? (
          <LocalRoles
            current={d.context}
            busy={busy || editing}
            logout={logout}
          />
        ) : (
          <UnstyledButton
            className="nav-row"
            title={session.review ? "เลือกบัญชีสาธิต" : "บัญชีและบทบาท"}
            aria-label={short ? "บัญชีและบทบาท" : undefined}
            onClick={() => setSelecting(true)}
          >
            <Avatar name={d.context.name} size={23} />
            <span>{d.context.name.split(" ")[0]}</span>
            <ArrowLeftRight size={14} />
          </UnstyledButton>
        )}
        {!isMobile && (
          <UnstyledButton
            className="nav-row"
            title={short ? "ขยายเมนู" : "ย่อเมนู"}
            aria-label={short ? "ขยายเมนู" : "ย่อเมนู"}
            aria-expanded={!short}
            onClick={toggle}
          >
            {short ? <PanelLeftOpen size={16} /> : <PanelLeftClose size={16} />}
            <span>ย่อเมนู</span>
            {session.review && <small>สาธิต</small>}
          </UnstyledButton>
        )}
      </div>
    </aside>
  );
}
export function SidePanel({
  opened,
  close,
}: {
  opened: boolean;
  close: () => void;
}) {
  const { isMobile } = useOffice();
  const [guide, showGuide] = useState(() => location.hash === "#guide");
  function openGuide() {
    close();
    showGuide(true);
  }
  return (
    <>
      <Suspense fallback={null}>
        <OfficeTour guide={openGuide} hidden={guide || opened} />
      </Suspense>
      {guide && (
        <Suspense fallback={null}>
          <OfficeGuide close={() => showGuide(false)} />
        </Suspense>
      )}
      {isMobile ? (
        <Drawer
          opened={opened}
          onClose={close}
          title="เมนู"
          position="right"
          size={278}
          padding={0}
          className="navdrawer"
          closeButtonProps={{ "aria-label": "ปิดเมนู" }}
        >
          <Side hide={close} guide={openGuide} />
        </Drawer>
      ) : (
        <Side hide={close} guide={openGuide} />
      )}
    </>
  );
}
export function Palette({ close }: { close: () => void }) {
  const { d, go } = useOffice();
  const [text, update] = useState("");
  const items: { key: string; value: string; view: PageKey; id?: string }[] =
    d.context.pages.map((k) => ({
      key: "page:" + k,
      view: k,
      value: links[k][0],
    }));
  if (d.context.pages.includes("tasks"))
    d.tasks.forEach((t) =>
      items.push({
        key: "task:" + t.id,
        id: t.id,
        view: "tasks",
        value: t.name + " · " + t.subject,
      }),
    );
  if (d.context.pages.includes("members"))
    d.people.forEach((p) =>
      items.push({
        key: p.id,
        id: p.id,
        view: "members",
        value: p.name + " · " + p.code + " " + p.company,
      }),
    );
  if (d.context.pages.includes("schedule"))
    d.meetings.forEach((p) =>
      items.push({
        key: p.id,
        id: p.id,
        view: "schedule",
        value: p.title + " " + p.venue,
      }),
    );
  d.cases
    .filter((p) => p.canOpen && d.context.pages.includes("cases"))
    .forEach((p) =>
      items.push({
        key: p.id,
        id: p.id,
        view: "cases",
        value: p.ref + " · " + p.subject,
      }),
    );
  d.deals.forEach((p) =>
    items.push({
      key: p.id,
      id: p.id,
      view: "deals",
      value: p.topic + " " + p.name,
    }),
  );
  const result = items
    .filter((x) => x.value.toLowerCase().includes(text.trim().toLowerCase()))
    .slice(0, 30);
  return (
    <Modal
      opened
      onClose={close}
      size={530}
      withCloseButton={false}
      classNames={{ body: "palette" }}
      overlayProps={{ opacity: 0.25 }}
    >
      <SearchBox
        autoFocus
        value={text}
        onChange={update}
        placeholder="ค้นหาเมนูหรือข้อมูลในรุ่นนี้"
      />
      <div className="results">
        {result.map((x) => {
          const [name, Icon] = links[x.view];
          return (
            <UnstyledButton
              key={x.key}
              onClick={() => {
                go({ view: x.view, id: x.id });
                close();
              }}
            >
              <Icon size={16} />
              <span>{x.value}</span>
              <small>{x.id ? name : "เมนู"}</small>
            </UnstyledButton>
          );
        })}
        {!result.length && <Empty title="ไม่พบรายการที่เปิดได้ในขอบเขตนี้" />}
      </div>
    </Modal>
  );
}
export function SignIn({
  review,
  profiles,
  login,
  pending,
  error,
  retry,
}: {
  review: boolean;
  profiles: AccessProfile[];
  login: (id: string) => void;
  pending: boolean;
  error: string;
  retry: () => void;
}) {
  const [search, set] = useState("");
  useEffect(() => {
    document.title = "เลือกบัญชี · C2T Workspace";
  }, []);
  if (!review && import.meta.env.MODE === "portal")
    return <PortalSignIn retry={retry} />;
  if (!review)
    return (
      <main className="login">
        <div className="signin">
          <h1>เข้าสู่ระบบเจ้าหน้าที่</h1>
          <p role="status">
            {error ||
              (pending ? "กำลังตรวจสอบบัญชี" : "ยังไม่ได้เชื่อมระบบยืนยันตัวตนเจ้าหน้าที่")}
          </p>
          <MantineButton className="btn" disabled={pending} onClick={retry}>
            ตรวจสอบอีกครั้ง
          </MantineButton>
        </div>
      </main>
    );
  return (
    <main className="login">
      <div className="signin">
        <div className="sign-title">
          <span className="product-mark">
            C<span>2</span>T
          </span>
          <h1>เลือกบัญชีสาธิต</h1>
          <span className="space" />
          <AppearanceButton />
        </div>
        <p>ข้อมูลสมมติบนเครื่องนี้ งานที่บันทึกจะส่งต่อถึงบัญชีที่เกี่ยวข้อง</p>
        {error && (
          <div className="error">
            {error} <UnstyledButton onClick={retry}>ลองใหม่</UnstyledButton>
          </div>
        )}
        <SearchBox
          autoFocus
          value={search}
          onChange={set}
          placeholder="ค้นหาชื่อหรือบทบาท"
        />
        <div className="account-list">
          {profiles
            .filter((p) =>
              (p.title + " " + p.name + " " + p.description)
                .toLowerCase()
                .includes(search.toLowerCase()),
            )
            .map((p) => (
              <UnstyledButton
                key={p.id}
                disabled={pending}
                onClick={() => login(p.id)}
              >
                <Avatar name={p.name} size={34} />
                <span>
                  <strong>
                    {p.title} · {p.name}
                  </strong>
                  <small>{p.description}</small>
                </span>
                <ChevronRight size={16} />
              </UnstyledButton>
            ))}
        </div>
        {pending && <LoaderCircle className="spin" />}
        <small className="lock">
          <ShieldCheck size={14} /> บัญชีสำหรับพรีวิวในเครื่องเท่านั้น
        </small>
      </div>
    </main>
  );
}

function PortalSignIn({ retry }: { retry: () => void }) {
  const [contact, setContact] = useState(""),
    [code, setCode] = useState(""),
    [issued, setIssued] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  return (
    <main className="login">
      <form
        className="signin"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setBusy(true);
          setError("");
          try {
            if (!issued) {
              const challenge = await loginApi.requestCode(
                "admin",
                contact.trim(),
              );
              setIssued(true);
              setCode(challenge.localCode ?? "");
            } else {
              await loginApi.verifyCode("admin", contact.trim(), code);
              retry();
            }
          } catch {
            setError("ตรวจอีเมลและรหัสอีกครั้ง หากเพิ่งขอรหัส โปรดรอ 30 วินาที");
          } finally {
            setBusy(false);
          }
        }}
      >
        <Stack>
          <div className="sign-title">
            <h1>เข้าสู่ระบบเจ้าหน้าที่</h1>
            <span className="space" />
            <AppearanceButton />
          </div>
          {import.meta.env.C2T_LOCAL_PICKER && !issued && (
            <LocalRoles login busy={busy} />
          )}
          <TextInput
            required
            label="อีเมลเจ้าหน้าที่"
            autoComplete="email"
            type="email"
            readOnly={issued}
            value={contact}
            onChange={(e) => setContact(e.currentTarget.value)}
          />
          {issued && (
            <TextInput
              required
              label="รหัสยืนยัน 6 หลัก"
              type="password"
              autoComplete="one-time-code"
              inputMode="numeric"
              maxLength={6}
              pattern="[0-9]{6}"
              value={code}
              onChange={(e) => setCode(e.currentTarget.value)}
            />
          )}
          {error && <p role="alert">{error}</p>}
          <MantineButton type="submit" loading={busy}>
            {issued ? "เข้าสู่ระบบ" : "ขอรหัสยืนยัน"}
          </MantineButton>
          {issued && (
            <MantineButton
              variant="subtle"
              disabled={busy}
              onClick={() => {
                setIssued(false);
                setCode("");
              }}
            >
              เปลี่ยนอีเมลหรือขอรหัสใหม่
            </MantineButton>
          )}
        </Stack>
      </form>
    </main>
  );
}
