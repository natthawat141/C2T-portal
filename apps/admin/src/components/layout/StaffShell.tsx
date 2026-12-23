import { AdminSelect } from "@/components/ui/AdminSelect";
import { useState, type ReactNode } from "react";
import { Spotlight, spotlight } from "@mantine/spotlight";
import type { Detail } from "@/api/cohortTypes";
import { Link, useNavigate } from "react-router";
import {
  ActionIcon,
  Button,
  Drawer,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";

import { useMediaQuery, useSessionStorage } from "@mantine/hooks";
import {
  BriefcaseBusiness,
  Search,
  NotepadText,
  UserRoundCheck,
  UsersRound,
  PanelsTopLeft,
  ChartSpline,
  ChevronRight,
  GraduationCap,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  ContactRound,
  FileClock,
  Headset,
  History,
  LogOut,
  type LucideIcon,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  MessagesSquare,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";
import { StaffTour } from "./StaffTour";
import logo from "@c2t/brand/c2t-wordmark.svg";
import { roleNames as names } from "@c2t/permissions";
import type { Cohort, Staff } from "@c2t/types";
import { DevRolePicker } from "@/components/ui/DevRolePicker";
import { destination, type MenuItem, type Page } from "@/shared/menuPolicy";
import "./staff-shell.css";

const pages = {
  rounds: ["แบบประเมิน", NotepadText],
  system: ["ภาพรวมระบบ", PanelsTopLeft],
  attendance: ["เช็กชื่อ", UserRoundCheck],
  groups: ["กลุ่มผู้เรียน", UsersRound],
  reports: ["รายงานรุ่น", ChartSpline],
  deals: ["ติดตามดีล", BriefcaseBusiness],
  marks: ["ให้คะแนน", GraduationCap],
  summary: ["ภาพรวมรุ่น", ChartColumn],
  calls: ["โทรตามผู้เรียน", PhoneCall],
  conversations: ["แชตกับสมาชิก", MessagesSquare],
  tickets: ["คำขอช่วยเหลือ", Headset],
  members: ["ทะเบียนสมาชิก", ContactRound],
  sessions: ["ตารางเรียน", CalendarDays],
  reviews: ["รอพิจารณา", ClipboardCheck],
  requests: ["รายการสิทธิ์", FileClock],
  people: ["บัญชีเจ้าหน้าที่", UserCog],
  matrix: ["สิทธิ์ตามบทบาท", ShieldCheck],
  audit: ["ประวัติการใช้สิทธิ์", History],
} as const satisfies Record<Page, readonly [string, LucideIcon]>;

type ShellProps = {
  data?: Detail;
  staff: Staff;
  active?: Page;
  work: MenuItem[];
  access: MenuItem[];
  cohorts: Cohort[];
  cohort?: Cohort;
  select: (id: string) => void;
  create?: () => void;
  refresh: () => void;
  busy: boolean;
  signingOut: boolean;
  logout: () => void;
  children: ReactNode;
};
export function StaffShell({
  data,
  staff,
  active,
  work,
  access,
  cohorts,
  cohort,
  select,
  create,
  refresh,
  busy,
  signingOut,
  logout,
  children,
}: ShellProps) {
  const navigate = useNavigate();
  function go(page: Page, suffix = "") {
    setOpen(false);
    navigate(destination(page, cohort?.id) + suffix);
  }
  const small = useMediaQuery("(max-width: 899px)");
  const [open, setOpen] = useState(false);
  const [collapsed, collapse] = useSessionStorage({
    key: "c2t.staff.sidebar.collapsed",
    defaultValue: false,
    getInitialValueInEffect: false,
  });
  const mini = collapsed && !small;
  const current = [...work, ...access].find((m) => m.page === active);
  const heading = current
    ? (current.label ?? pages[current.page][0])
    : "ทีมหลักสูตร";
  const roles = [
    ...new Set(
      staff.grants
        .filter((g) => !g.cohortId || g.cohortId === cohort?.id)
        .map((g) => names[g.role]),
    ),
  ];
  function links(items: MenuItem[], group: string) {
    if (!items.length) return null;
    return (
      <nav aria-label={group}>
        {!mini && <div className="staff-group">{group}</div>}
        {items.map(({ page, label, count }) => {
          const [title, Icon] = pages[page];
          const name = label ?? title;
          return (
            <Tooltip key={page} label={name} position="right" disabled={!mini}>
              <Link
                aria-label={name}
                aria-current={page === active ? "page" : undefined}
                to={destination(page, cohort?.id)}
                onClick={() => setOpen(false)}
              >
                <Icon size={20} aria-hidden />
                {!mini && (
                  <>
                    <span>{name}</span>
                    {!!count && <strong>{count}</strong>}
                  </>
                )}
              </Link>
            </Tooltip>
          );
        })}
      </nav>
    );
  }
  const course = [
    "sessions",
    "attendance",
    "groups",
    "marks",
    "rounds",
    "reports",
  ];
  const business = ["conversations", "calls", "tickets", "members", "deals"];
  const category = work.filter(
    (m) => !course.includes(m.page) && !business.includes(m.page),
  );
  const side = (
    <div className="staff-rail" lang="th" data-mini={mini || undefined}>
      <div className="staff-brand">
        <img src={logo} alt="C2T" width={mini ? 38 : 53} />
        {!mini && <span>Workspace</span>}
        {small && (
          <ActionIcon
            color="gray.7"
            variant="subtle"
            size={44}
            aria-label="ปิดเมนู"
            onClick={() => setOpen(false)}
          >
            <X size={21} />
          </ActionIcon>
        )}
      </div>
      <Tooltip label="ค้นหา" disabled={!mini} position="right">
        <UnstyledButton
          type="button"
          className="staff-find"
          aria-label="ค้นหางาน"
          onClick={() => {
            setOpen(false);
            spotlight.open();
          }}
        >
          <Search size={16} />
          {!mini && (
            <>
              ค้นหา<kbd>⌘ K</kbd>
            </>
          )}
        </UnstyledButton>
      </Tooltip>
      <div className="staff-links">
        {links(category, "งานประจำรุ่น")}
        {links(
          work.filter((m) => business.includes(m.page)),
          "งานดูแลและดีล",
        )}
        {links(
          work.filter((m) => course.includes(m.page)),
          "จัดการหลักสูตร",
        )}
        {links(access, "ทีมงานและสิทธิ์")}
      </div>
      <div className="staff-profile">
        {!mini && (
          <div>
            <b>
              {roles.length > 1
                ? "ทีมหลักสูตร · " + roles.length + " บทบาท"
                : roles.join(" · ") || "เจ้าหน้าที่"}
            </b>
            <div>{staff.contact}</div>
          </div>
        )}
        <Tooltip label="ออกจากระบบ" disabled={!mini} position="right">
          <UnstyledButton
            type="button"
            aria-label="ออกจากระบบ"
            disabled={busy || signingOut}
            onClick={logout}
          >
            <LogOut size={19} />
            {!mini && (signingOut ? "กำลังออกจากระบบ" : "ออกจากระบบ")}
          </UnstyledButton>
        </Tooltip>
      </div>
    </div>
  );
  return (
    <div lang="th" className="staff-shell" data-mini={mini || undefined}>
      {small ? (
        <Drawer
          opened={open}
          onClose={() => setOpen(false)}
          position="left"
          size="min(302px, 91vw)"
          withCloseButton={false}
          aria-label="เมนูหลัก"
          padding={0}
          styles={{ content: { background: "#f7f8fa" }, body: { padding: 0 } }}
        >
          {side}
        </Drawer>
      ) : (
        <aside>{side}</aside>
      )}
      <div className="staff-pane">
        <header className="staff-toolbar">
          <div className="staff-heading">
            <ActionIcon
              size={42}
              variant="subtle"
              color="gray.8"
              aria-label={small ? "เปิดเมนู" : mini ? "ขยายเมนู" : "ย่อเมนู"}
              aria-expanded={small ? open : !mini}
              onClick={() => (small ? setOpen(true) : collapse(!collapsed))}
            >
              {small ? (
                <Menu size={23} />
              ) : mini ? (
                <PanelLeftOpen size={21} />
              ) : (
                <PanelLeftClose size={21} />
              )}
            </ActionIcon>
            {!small && (
              <span className="staff-crumb">
                {access.some((i) => i.page === active)
                  ? "ระบบ"
                  : course.includes(active ?? "")
                    ? "หลักสูตร"
                    : business.includes(active ?? "")
                      ? "ดูแลผู้เรียน"
                      : "พื้นที่ทำงาน"}
                <ChevronRight size={14} />
              </span>
            )}
            <h1>{heading}</h1>
            <span data-tour-dock="admin" />
          </div>
          <div className="staff-tools" data-has-cohort={!!cohort || undefined}>
            {cohort && (
              <AdminSelect
                aria-label="รุ่นเรียน"
                disabled={busy}
                value={cohort.id}
                data={cohorts.map((c) => ({
                  value: c.id,
                  label: "รุ่น " + c.number + " · " + c.label,
                }))}
                onChange={(nextValue) => select(nextValue)}
              />
            )}
            <Tooltip label="โหลดข้อมูลใหม่">
              <ActionIcon
                size={40}
                aria-label="โหลดข้อมูลใหม่"
                variant="default"
                onClick={refresh}
                disabled={busy}
              >
                <RefreshCw size={17} />
              </ActionIcon>
            </Tooltip>
            {create && (
              <Button
                variant="default"
                size="sm"
                leftSection={<Plus size={16} />}
                onClick={create}
                disabled={busy}
              >
                สร้างรุ่น
              </Button>
            )}
          </div>
          {import.meta.env.DEV && (
            <DevRolePicker staff={staff} disabled={busy || signingOut} />
          )}
        </header>
        <Spotlight
          scrollable
          maxHeight="55dvh"
          title="ค้นหาในพื้นที่ทำงาน"
          searchProps={{
            placeholder: "ค้นหาเมนู ผู้เรียน หรือคาบเรียน",
            "aria-label": "คำค้น",
            leftSection: <Search size={18} />,
          }}
          nothingFound="ไม่พบรายการในขอบเขตงานของคุณ"
          actions={[
            {
              group: "เมนู",
              actions: [...work, ...access].map((m) => {
                const [label, Icon] = pages[m.page];
                return {
                  id: m.page,
                  label: m.label ?? label,
                  leftSection: <Icon size={17} />,
                  onClick: () => go(m.page),
                };
              }),
            },
            ...(work.some((m) => m.page === "members") && data?.members.length
              ? [
                  {
                    group: "ผู้เรียน",
                    actions: data.members.map((m) => ({
                      id: "u-" + m.id,
                      label: m.name,
                      description: m.studentId ?? undefined,
                      onClick: () =>
                        go("members", "&record=" + encodeURIComponent(m.id)),
                    })),
                  },
                ]
              : []),
            ...(data?.sessions.length
              ? [
                  {
                    group: "ตารางเรียน",
                    actions: data.sessions.map((m) => ({
                      id: "s-" + m.id,
                      label: m.title,
                      description: m.venue,
                      onClick: () =>
                        go("sessions", "&record=" + encodeURIComponent(m.id)),
                    })),
                  },
                ]
              : []),
          ]}
        />
        <div data-tour-start="" />
        {(cohort ||
          staff.grants.some((g) => g.role === "S" && !g.cohortId)) && (
          <StaffTour
            user={staff.id}
            cohort={cohort?.id ?? "global"}
            active={active}
            title={heading}
            permissions={roles.join("-")}
            small={!!small}
          />
        )}
        <main key={active} className="staff-main">
          {children}
        </main>
      </div>
    </div>
  );
}
