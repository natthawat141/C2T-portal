import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import {
  ActionIcon,
  Button,
  Drawer,
  NativeSelect,
  Tooltip,
} from "@mantine/core";
import { useMediaQuery, useSessionStorage } from "@mantine/hooks";
import {
  BriefcaseBusiness,
  GraduationCap,
  CalendarDays,
  ChartColumn,
  ClipboardCheck,
  ContactRound,
  FileClock,
  Headset,
  History,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  PhoneCall,
  Plus,
  RefreshCw,
  ShieldCheck,
  UserCog,
  X,
} from "lucide-react";
import logo from "@/assets/brand/c2t-wordmark.svg";
import { DevRolePicker } from "./DevRolePicker";
import { destination, names, type Staff, type Cohort } from "./staffApi";
import "./staff-shell.css";

const pages = {
  deals: ["ติดตามดีล", BriefcaseBusiness],
  marks: ["ให้คะแนน", GraduationCap],
  summary: ["ภาพรวมรุ่น", ChartColumn],
  calls: ["โทรตามผู้เรียน", PhoneCall],
  tickets: ["คำขอช่วยเหลือ", Headset],
  members: ["ทะเบียนสมาชิก", ContactRound],
  sessions: ["ตารางเรียน", CalendarDays],
  reviews: ["รอพิจารณา", ClipboardCheck],
  requests: ["รายการสิทธิ์", FileClock],
  people: ["บัญชีเจ้าหน้าที่", UserCog],
  matrix: ["สิทธิ์ตามบทบาท", ShieldCheck],
  audit: ["ประวัติการใช้สิทธิ์", History],
} as const;
export type Page = keyof typeof pages;
export type AccessPage = Extract<
  Page,
  "requests" | "people" | "matrix" | "audit"
>;
export type MenuItem = { page: Page; label?: string; count?: number };

type ShellProps = {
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
  const side = (
    <div className="staff-rail" lang="th">
      <div className="staff-brand">
        <img src={logo} alt="C2T" width={mini ? 44 : 65} />
        {!mini && <span>ทีมหลักสูตร</span>}
        {small && (
          <ActionIcon
            color="white"
            variant="subtle"
            size={44}
            aria-label="ปิดเมนู"
            onClick={() => setOpen(false)}
          >
            <X size={21} />
          </ActionIcon>
        )}
      </div>
      <div className="staff-links">
        {links(work, "งานประจำรุ่น")}
        {links(access, "ทีมงานและสิทธิ์")}
      </div>
      <div className="staff-profile">
        {!mini && (
          <div>
            <b>{roles.join(" · ") || "เจ้าหน้าที่"}</b>
            <div>{staff.contact}</div>
          </div>
        )}
        <Tooltip label="ออกจากระบบ" disabled={!mini} position="right">
          <button
            type="button"
            aria-label="ออกจากระบบ"
            disabled={busy || signingOut}
            onClick={logout}
          >
            <LogOut size={19} />
            {!mini && (signingOut ? "กำลังออกจากระบบ" : "ออกจากระบบ")}
          </button>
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
          styles={{ content: { background: "#102944" }, body: { padding: 0 } }}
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
            <h1>{heading}</h1>
          </div>
          <div className="staff-tools">
            {cohort && (
              <NativeSelect
                aria-label="รุ่นเรียน"
                disabled={busy}
                value={cohort.id}
                data={cohorts.map((c) => ({
                  value: c.id,
                  label: "รุ่น " + c.number + " · " + c.label,
                }))}
                onChange={(e) => select(e.currentTarget.value)}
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
          <DevRolePicker staff={staff} disabled={busy || signingOut} />
        </header>
        <main key={active} className="staff-main">
          {children}
        </main>
      </div>
    </div>
  );
}
