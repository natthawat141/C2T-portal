import { sqliteMode } from "@/api/portal";
import { ConnectedAdmin } from "./ConnectedAdmin";
import { useEffect, useState, useRef } from "react";
import { Refine, useOne, useUpdate } from "@refinedev/core";
import { useSearchParams } from "react-router";
import {
  CalendarDays,
  ChevronRight,
  ChevronDown,
  Check,
  History,
  Inbox,
  Menu,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  ArrowLeft,
  X,
  FlaskConical,
  PanelLeftClose,
  PanelLeftOpen,
  School,
  CheckCheck,
} from "lucide-react";
import {
  ActionIcon,
  Alert,
  AppShell,
  Avatar,
  Badge,
  Button,
  createTheme,
  Divider,
  Drawer,
  Group,
  Kbd,
  Loader,
  MantineProvider,
  Menu as MenuList,
  Modal,
  NavLink,
  Paper,
  Stack,
  Tabs,
  Text,
  ThemeIcon,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { Spotlight, spotlight } from "@mantine/spotlight";
import { useMediaQuery } from "@mantine/hooks";
import { DatesProvider } from "@mantine/dates";
import "dayjs/locale/th";
import dayjs from "dayjs";
import buddhistEra from "dayjs/plugin/buddhistEra";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import logo from "@/assets/brand/c2t-wordmark.svg";
import staffPhoto from "@/assets/samples/rm-demo.jpg";
import { provider } from "./provider";
import {
  kinds,
  brief,
  seed,
  dateLabel,
  timeZone,
  type Cohort,
  type View,
  type Write,
} from "./workspace";
import { WorkDetail, MeetingEditor } from "./WorkDetail";
import { MemberPreview } from "./MemberPreview";
import "@mantine/core/styles.css";
import "@mantine/dates/styles.css";
import "@mantine/spotlight/styles.css";
import "./admin.css";

dayjs.extend(buddhistEra);

const routes = [
  { key: "today", label: "งานวันนี้", icon: Inbox },
  ...(["session", "people", "groups", "survey", "care"] as const).map(
    (key) => ({ key, label: kinds[key].nav, icon: kinds[key].icon }),
  ),
  { key: "history", label: "ประวัติการทำงาน", icon: History },
] as const;
const resources = [{ name: "cohorts" }];
const options = {
  disableTelemetry: true,
  reactQuery: {
    clientConfig: {
      defaultOptions: {
        queries: { retry: false, refetchOnWindowFocus: false },
      },
    },
  },
};
const theme = createTheme({
  fontFamily: "var(--cuw-font-sans)",
  headings: { fontFamily: "var(--cuw-font-sans)", fontWeight: "650" },
  primaryColor: "ocean",
  primaryShade: 7,
  colors: {
    ocean: [
      "#eff6ff",
      "#dceaff",
      "#bad2f9",
      "#89b5f2",
      "#5795ed",
      "#357ad9",
      "#2465c9",
      sqliteMode ? "#2855c5" : "#2056ac",
      "#19478b",
      "#153260",
    ],
  },
  cursorType: "pointer",
  defaultRadius: sqliteMode ? "sm" : "md",
  respectReducedMotion: true,
  components: {
    Button: Button.extend({ defaultProps: { size: sqliteMode ? "sm" : "md" } }),
    Paper: Paper.extend({ defaultProps: { radius: "lg", withBorder: true } }),
    Modal: Modal.extend({
      defaultProps: {
        centered: true,
        closeButtonProps: { "aria-label": "ปิด" },
      },
    }),
    Drawer: Drawer.extend({
      defaultProps: {
        position: "right",
        size: 470,
        padding: "lg",
        closeButtonProps: { "aria-label": "ปิด" },
      },
    }),
  },
});
export default function AdminPage() {
  useEffect(() => {
    const old = document.title;
    document.title = "งานทีมหลักสูตร · C2T Admin";
    return () => {
      document.title = old;
    };
  }, []);
  return (
    <MantineProvider theme={theme} forceColorScheme="light">
      <DatesProvider settings={{ locale: "th", firstDayOfWeek: 1 }}>
        {sqliteMode ? (
          <ConnectedAdmin />
        ) : (
          <Refine
            resources={resources}
            dataProvider={provider}
            options={options}
          >
            <Workspace />
            <Toaster
              theme="light"
              position="top-center"
              duration={2000}
              visibleToasts={1}
            />
          </Refine>
        )}
      </DatesProvider>
    </MantineProvider>
  );
}

function Workspace() {
  const [params, setParams] = useSearchParams();
  const id = params.get("cohort") === "02" ? "02" : "01";
  const { result: c, query } = useOne<Cohort>({ resource: "cohorts", id });
  const { mutateAsync, mutation } = useUpdate<Cohort>();
  const [menu, setMenu] = useState(false);
  const [compact, setCompact] = useState(false);
  const [modal, setModal] = useState<"reset" | "preview" | "create" | null>(
    null,
  );
  const [showError, setError] = useState(false);
  const saving = useRef(false);
  const route = routes.find((x) => x.key === params.get("view")) ?? routes[0];
  const view = route.key;
  const completed = params.get("tab") === "done" && view === "today";
  const mobile = useMediaQuery("(max-width: 47.99em)");
  const close = () => {
    setError(false);
    setModal(null);
  };
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [params]);
  function go(
    next: View = "today",
    task?: string,
    done = false,
    cohort = id,
    replace = false,
  ) {
    setMenu(false);
    close();
    setParams(
      {
        cohort,
        view: next,
        ...(task ? { task } : {}),
        ...(done ? { tab: "done" } : {}),
      },
      { replace },
    );
  }
  if (query.isError)
    return (
      <main className="p-8" lang="th">
        เปิดรุ่นนี้ไม่สำเร็จ <Button onClick={() => query.refetch()}>ลองอีกครั้ง</Button>
      </main>
    );
  if (!c)
    return (
      <main className="p-8" lang="th" role="status">
        <Loader size="sm" /> กำลังเปิดข้อมูลรุ่น {id}…
      </main>
    );
  const count = c.tasks.filter((t) => !t.done).length;
  const queue = c.tasks.filter((t) =>
    view === "today" ? t.done === completed : t.kind === view,
  );
  const current = queue.find((t) => t.id === params.get("task")) ?? queue[0];
  const singleView =
    !["today", "session", "history"].includes(view) && queue.length === 1;
  const focused =
    mobile && !singleView && current && params.get("task") === current.id;
  const write: Write = async (next, title, taskId) => {
    if (saving.current || id !== next.id) return false;
    saving.current = true;
    setError(false);
    try {
      const updated = title
        ? {
            ...next,
            history: [
              { title, taskId, when: new Date().toISOString() },
              ...next.history,
            ],
          }
        : next;
      await mutateAsync({
        resource: "cohorts",
        id,
        values: updated,
        successNotification: false,
        errorNotification: false,
      });
      await query.refetch();
      toast.success(title || "คืนข้อมูลตัวอย่างแล้ว");
      return true;
    } catch {
      setError(true);
      return false;
    } finally {
      saving.current = false;
    }
  };
  function afterDone() {
    if (view === "today") go("today", undefined, false, id, true);
  }
  const navigation = (
    <Stack className="op-side" gap={6} h="100%">
      <Group className="op-logo" gap="sm">
        <img width="80" src={logo} alt="C2T" />
        <Text size="lg" fw={500}>
          Admin
        </Text>
        <ActionIcon
          aria-label="ปิดเมนู"
          hiddenFrom="md"
          ml="auto"
          color="white"
          variant="transparent"
          size="lg"
          onClick={() => setMenu(false)}
        >
          <X size={19} />
        </ActionIcon>
      </Group>
      <MenuList width="target" position="bottom-start" shadow="md" offset={6}>
        <MenuList.Target>
          <NavLink
            component="button"
            className="op-cohort"
            aria-label={"เปลี่ยนรุ่น รุ่น " + id}
            leftSection={<School size={21} />}
            label={"รุ่น " + id}
            description={id === "01" ? "Founding Edition" : "Executive Edition"}
            rightSection={<ChevronDown size={16} />}
          />
        </MenuList.Target>
        <MenuList.Dropdown>
          {["01", "02"].map((num) => (
            <MenuList.Item
              key={num}
              py="sm"
              rightSection={num === id ? <Check size={16} /> : null}
              onClick={() => go("today", undefined, false, num)}
            >
              รุ่น {num}
            </MenuList.Item>
          ))}
        </MenuList.Dropdown>
      </MenuList>
      <Stack component="nav" gap={5} aria-label="งานทีมหลักสูตร">
        {routes.map(({ key, label, icon: Icon }) => (
          <NavLink
            component="button"
            key={key}
            aria-current={view === key ? "page" : undefined}
            active={view === key}
            onClick={() => go(key)}
            leftSection={<Icon size={20} />}
            label={label}
            rightSection={
              key === "today" && count > 0 ? (
                <Badge variant="white" circle>
                  {count}
                </Badge>
              ) : null
            }
          />
        ))}
      </Stack>
      <Stack mt="auto" gap="md">
        <NavLink
          component="button"
          leftSection={<RotateCcw size={18} />}
          label="เริ่มเดโมใหม่"
          onClick={() => {
            setMenu(false);
            setModal("reset");
          }}
        />
        <Divider color="#ffffff24" />
        <Group gap="sm" px="xs">
          <Avatar src={staffPhoto} size={40} />
          <div>
            <Text fw={550}>มินตรา</Text>
            <Text size="sm" c="#c7d4e9">
              ผู้ดูแลหลักสูตร
            </Text>
          </div>
        </Group>
      </Stack>
    </Stack>
  );
  const error = (
    <Alert color="red" role="alert">
      บันทึกไม่สำเร็จ กรุณาตรวจพื้นที่จัดเก็บของเบราว์เซอร์แล้วลองอีกครั้ง
    </Alert>
  );
  return (
    <AppShell
      className="op-app"
      lang="th"
      layout="alt"
      header={{ height: 68 }}
      navbar={{
        width: 240,
        breakpoint: "md",
        collapsed: { desktop: compact, mobile: true },
      }}
    >
      <AppShell.Navbar visibleFrom="md">{navigation}</AppShell.Navbar>
      <Drawer
        opened={menu}
        onClose={() => setMenu(false)}
        classNames={{ content: "op-menu" }}
        position="left"
        size={280}
        padding={0}
        withCloseButton={false}
        aria-label="เมนูทีมหลักสูตร"
      >
        {navigation}
      </Drawer>
      <AppShell.Header>
        <Group h="100%" className="op-bar" wrap="nowrap" gap="sm">
          <ActionIcon
            variant="subtle"
            color="ocean"
            size="xl"
            visibleFrom="md"
            onClick={() => setCompact(!compact)}
            aria-label={compact ? "ขยายเมนู" : "ย่อเมนู"}
          >
            {compact ? (
              <PanelLeftOpen size={20} />
            ) : (
              <PanelLeftClose size={20} />
            )}
          </ActionIcon>
          <ActionIcon
            variant="subtle"
            color="ocean"
            size="xl"
            hiddenFrom="md"
            onClick={() => setMenu(true)}
            aria-label="เปิดเมนู"
          >
            <Menu size={22} />
          </ActionIcon>
          <UnstyledButton
            className="op-finder"
            aria-label="ค้นหางานและผู้เรียน"
            onClick={() => spotlight.open()}
          >
            <Search size={19} />
            <span>ค้นหางานและผู้เรียน</span>
            <Kbd size="sm">⌘ K</Kbd>
          </UnstyledButton>
          <Group ml="auto" gap={6} c="gray.7" wrap="nowrap">
            <FlaskConical size={16} />
            <Text size="sm">{mobile ? "เดโม" : "ข้อมูลจำลอง"}</Text>
          </Group>
          <Button
            variant="default"
            size={mobile ? "sm" : "md"}
            leftSection={<Smartphone size={18} />}
            onClick={() => setModal("preview")}
          >
            มุมมองสมาชิก
          </Button>
        </Group>
      </AppShell.Header>
      <AppShell.Main>
        <div className="op-main">
          {focused ? (
            <Button
              variant="subtle"
              color="ocean"
              leftSection={<ArrowLeft size={18} />}
              mb="sm"
              px="xs"
              onClick={() => go(view, undefined, completed, id, true)}
            >
              กลับไปที่รายการ
            </Button>
          ) : (
            <div className="op-heading">
              <Title order={1} fz={mobile ? 25 : 31}>
                {route.label}
              </Title>
              {(view === "session" || view === "today") && (
                <Button
                  size={mobile ? "sm" : "md"}
                  leftSection={<Plus size={18} />}
                  onClick={() => setModal("create")}
                >
                  เพิ่มนัดหมาย
                </Button>
              )}
              <Text c="gray.7" fz={mobile ? 14 : 15}>
                {view === "today" ? dateLabel(c.date, !mobile) + " · " : ""}รุ่น{" "}
                {id} · ผู้เรียน {c.people.filter((p) => p.active).length} คน
              </Text>
            </div>
          )}
          {showError && error}
          {view === "history" ? (
            <Paper>
              {c.history.length === 0 ? (
                <Empty icon={History} text="ยังไม่มีการเปลี่ยนแปลงในรุ่นนี้" />
              ) : (
                c.history.map((log, i) => (
                  <NavLink
                    component="button"
                    key={i}
                    p="md"
                    onClick={() => {
                      const task = c.tasks.find((t) => t.id === log.taskId);
                      if (task) go(task.kind, task.id);
                    }}
                    leftSection={<History size={18} />}
                    label={log.title}
                    description={
                      c.tasks.find((t) => t.id === log.taskId)?.title +
                      " · มินตรา"
                    }
                    rightSection={
                      <Group gap="xs">
                        <time>
                          {new Date(log.when).toLocaleTimeString("th-TH", {
                            hour: "2-digit",
                            minute: "2-digit",
                            timeZone,
                          })}
                        </time>
                        <ChevronRight size={16} />
                      </Group>
                    }
                  />
                ))
              )}
            </Paper>
          ) : (
            <div className={singleView ? "op-board op-single" : "op-board"}>
              {!focused && !singleView && (
                <Paper
                  component="section"
                  className="op-queue"
                  aria-label="คิวงาน"
                >
                  {view === "today" ? (
                    <Tabs
                      value={completed ? "done" : "open"}
                      onChange={(tab) => go("today", undefined, tab === "done")}
                    >
                      <Tabs.List grow>
                        <Tabs.Tab
                          value="open"
                          rightSection={
                            <Badge
                              variant="light"
                              color={!completed ? "ocean" : "gray"}
                              circle
                            >
                              {count}
                            </Badge>
                          }
                        >
                          รอดำเนินการ
                        </Tabs.Tab>
                        <Tabs.Tab
                          value="done"
                          rightSection={
                            <Badge
                              variant="light"
                              color={completed ? "ocean" : "gray"}
                              circle
                            >
                              {c.tasks.length - count}
                            </Badge>
                          }
                        >
                          เสร็จแล้ว
                        </Tabs.Tab>
                      </Tabs.List>
                    </Tabs>
                  ) : (
                    <Title order={2} fz={17} p="md">
                      {view === "people" ? "การเปิดสิทธิ์" : route.label} ·{" "}
                      {queue.length}
                    </Title>
                  )}
                  {queue.map((t) => {
                    const Icon = kinds[t.kind].icon;
                    const active = !mobile && current === t;
                    return (
                      <NavLink
                        key={t.id}
                        component="button"
                        className="op-row"
                        aria-current={active ? "true" : undefined}
                        active={active}
                        onClick={() => go(view, t.id, completed)}
                        label={t.title}
                        description={brief(t, c)}
                        leftSection={
                          <ThemeIcon
                            size={42}
                            color={kinds[t.kind].color}
                            variant="light"
                            radius="xl"
                          >
                            <Icon size={21} />
                          </ThemeIcon>
                        }
                        rightSection={
                          t.done ? (
                            <Check color="teal" size={17} />
                          ) : (
                            <ChevronRight size={16} />
                          )
                        }
                      />
                    );
                  })}
                  {!queue.length && (
                    <Empty
                      icon={completed ? Inbox : CheckCheck}
                      text={
                        view === "survey"
                          ? "รุ่นนี้ยังไม่มีแบบประเมิน"
                          : completed
                            ? "ยังไม่มีงานที่เสร็จแล้ว"
                            : "ไม่มีงานค้าง"
                      }
                    />
                  )}
                </Paper>
              )}
              {(!mobile || focused || singleView) && (
                <section aria-label="รายละเอียดงาน" className="op-inspector">
                  {current ? (
                    <WorkDetail
                      key={
                        id + current.id + current.done + params.get("person")
                      }
                      cohort={c}
                      task={current}
                      write={write}
                      afterDone={afterDone}
                      saving={mutation.isPending}
                      showError={showError}
                    />
                  ) : (
                    <Paper>
                      <Empty
                        icon={CalendarDays}
                        text={
                          view === "survey"
                            ? "ไม่มีแบบประเมินให้สมาชิกตอบในช่วงนี้"
                            : "เลือกรายการจากเมนูเพื่อทำงานต่อ"
                        }
                      />
                    </Paper>
                  )}
                </section>
              )}
            </div>
          )}
        </div>
      </AppShell.Main>
      <Spotlight
        scrollable
        maxHeight="55dvh"
        title="ค้นหางานและผู้เรียน"
        searchProps={{
          placeholder: "ค้นหาชื่อผู้เรียนหรืองานในรุ่นนี้…",
          "aria-label": "คำค้น",
          leftSection: <Search size={20} />,
        }}
        nothingFound="ไม่พบรายการที่ตรงกัน"
        actions={[
          {
            group: "งาน",
            actions: c.tasks.map((t) => ({
              id: t.id,
              label: t.title,
              description: brief(t, c),
              onClick: () => go(t.kind, t.id),
            })),
          },
          {
            group: "ผู้เรียน",
            actions: c.people.map((p) => ({
              id: p.name,
              label: p.name,
              description: p.company,
              onClick: () => {
                close();
                setParams({
                  cohort: id,
                  view: "people",
                  task: "access",
                  person: p.name,
                });
              },
            })),
          },
        ]}
      />
      <Modal
        opened={modal === "reset"}
        onClose={close}
        title={"เริ่มเดโมรุ่น " + id + " ใหม่หรือไม่"}
      >
        <Stack>
          <Text>การแก้ไขและประวัติของรุ่นนี้ในแท็บนี้จะกลับเป็นข้อมูลตัวอย่างเริ่มต้น</Text>
          <Group justify="end">
            <Button variant="default" onClick={close}>
              ยกเลิก
            </Button>
            <Button
              loading={mutation.isPending}
              onClick={async () => {
                if (await write(seed(id), "", "")) go();
              }}
            >
              เริ่มใหม่
            </Button>
          </Group>
          {showError && error}
        </Stack>
      </Modal>
      {modal === "preview" && <MemberPreview cohort={c} close={close} />}
      {modal === "create" && (
        <MeetingEditor
          cohort={c}
          close={close}
          save={write}
          saved={(task) => go("session", task)}
          error={showError}
          saving={mutation.isPending}
        />
      )}
    </AppShell>
  );
}

function Empty({ icon: Icon, text }: { icon: typeof Inbox; text: string }) {
  return (
    <Stack align="center" py={52} px="md" c="gray.7" gap="xs">
      <Icon />
      <Text ta="center">{text}</Text>
    </Stack>
  );
}
