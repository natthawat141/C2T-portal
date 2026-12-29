import { Disclosure } from "@/components/ui/Disclosure";
import { Assistant } from "./Assistant";
import { CaseFile } from "./CaseFile";
import {
  useState,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type FormEvent,
  type ComponentProps,
} from "react";
import { AdminDate } from "@/components/ui/AdminDate";
import {
  NumberInput,
  Menu,
  Modal,
  Drawer,
  Select,
  MultiSelect,
  Checkbox,
  TextInput,
  Textarea,
  Tooltip,
  Button as MantineButton,
  Tabs as MantineTabs,
  Avatar as MantineAvatar,
  Badge as MantineBadge,
  ActionIcon as MantineActionIcon,
  UnstyledButton,
} from "@mantine/core";

import {
  ArrowLeft,
  ChevronsUpDown,
  ChevronRight,
  Check,
  Inbox,
  Menu as MenuIcon,
  PanelLeft,
  Search,
  ChevronDown,
  CalendarDays,
  LoaderCircle,
  X,
  type LucideIcon,
} from "lucide-react";
import {
  label,
  tone,
  useOffice,
  dateInput,
  fromInput,
  textValue,
  day,
  firstEvent,
  type Edit,
  type Data,
  type Field,
  type Option,
  type Query,
} from "../lib/context";
import { links } from "../lib/navigation";
import type { Timeline } from "@c2t/types/office";

export function Button({
  icon: Icon,
  children,
  kind = "",
  className = "",
  ...props
}: ComponentProps<"button"> & {
  icon?: LucideIcon;
  kind?: "primary" | "danger" | "flat" | "quiet" | "";
}) {
  return (
    <MantineButton
      type="button"
      className={"btn " + kind + " " + className}
      {...props}
    >
      {Icon && <Icon size={15} aria-hidden />}
      {children}
    </MantineButton>
  );
}
export function IconButton({
  icon: Icon,
  title,
  ...props
}: ComponentProps<"button"> & { icon: LucideIcon; title: string }) {
  return (
    <Tooltip label={title} openDelay={400}>
      <MantineActionIcon
        type="button"
        className="iconbtn"
        aria-label={title}
        {...props}
      >
        <Icon size={16} />
      </MantineActionIcon>
    </Tooltip>
  );
}
export function Badge({
  value,
  children,
}: {
  value: string;
  children?: ReactNode;
}) {
  return (
    <MantineBadge
      variant="dot"
      color={tone(value) || "gray"}
      className="badge"
      fw={450}
      tt="none"
      px={0}
      styles={{ root: { border: 0, background: "transparent" } }}
    >
      {children ?? label(value)}
    </MantineBadge>
  );
}
export function Avatar({
  name = "",
  size = 26,
}: {
  name?: string;
  size?: number;
}) {
  const letters = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((s) =>
      /[\u0E40-\u0E44]/.test(s.charAt(0)) ? s.charAt(1) : s.charAt(0),
    )
    .join("")
    .toUpperCase();
  const color = Array.from(name).reduce((n, c) => n + c.charCodeAt(0), 0) % 8;
  return (
    <MantineAvatar
      component="span"
      aria-hidden
      size={size}
      radius="xl"
      className={"avatar av" + color}
      styles={{
        placeholder: {
          background: "transparent",
          color: "inherit",
          fontSize: Math.max(10, size * 0.395),
          fontWeight: 540,
        },
      }}
    >
      {letters || "–"}
    </MantineAvatar>
  );
}
export function Name({
  value,
  secondary,
  size = 25,
}: {
  value: string;
  secondary?: ReactNode;
  size?: number;
}) {
  return (
    <span className="person">
      <Avatar name={value} size={size} />
      <span className="name-lines">
        <span>{value}</span>
        {secondary && <small>{secondary}</small>}
      </span>
    </span>
  );
}
export function Pick({
  value,
  options,
  label,
  onChange,
  width,
  clearable,
  disabled,
}: {
  value: string;
  options: Option[];
  label: string;
  onChange: (v: string) => void;
  width?: number | string;
  clearable?: boolean;
  disabled?: boolean;
}) {
  return (
    <Select
      className="compact-select"
      aria-label={label}
      placeholder={label}
      size="xs"
      w={width ?? "auto"}
      value={value || null}
      data={options}
      disabled={disabled}
      onChange={(v) => {
        if (v || clearable) onChange(v ?? "");
      }}
      allowDeselect={!!clearable}
      clearable={clearable}
      searchable={options.length > 7}
      nothingFoundMessage="ไม่พบตัวเลือก"
      rightSection={<ChevronsUpDown size={14} />}
      comboboxProps={{
        position: "bottom-start",
        offset: 5,
        withinPortal: true,
        width: typeof width === "number" ? Math.max(width, 190) : undefined,
      }}
    />
  );
}
export type Action = {
  label: string;
  icon?: LucideIcon;
  run: () => void;
  danger?: boolean;
  disabled?: boolean;
};
export function Actions({
  items,
  trigger,
  align = "bottom-end",
}: {
  items: (Action | false | undefined | null)[];
  trigger: ReactNode;
  align?: "bottom-start" | "bottom-end" | "top-start" | "right-start";
}) {
  const list = items.filter(Boolean) as Action[];
  if (!list.length) return null;
  return (
    <Menu
      shadow="md"
      position={align}
      offset={4}
      width="max-content"
      withinPortal
    >
      <Menu.Target>{trigger}</Menu.Target>
      <Menu.Dropdown>
        {list.map(({ label, icon: Icon, run, danger, disabled }) => (
          <Menu.Item
            key={label}
            disabled={disabled}
            color={danger ? "red" : undefined}
            leftSection={Icon ? <Icon size={15} /> : undefined}
            onClick={run}
          >
            {label}
          </Menu.Item>
        ))}
      </Menu.Dropdown>
    </Menu>
  );
}
export function Header({
  children,
  back,
  title,
  aside,
  crumb,
  global = false,
}: {
  global?: boolean;
  children?: ReactNode;
  back?: Query;
  title?: ReactNode;
  aside?: ReactNode;
  crumb?: ReactNode;
}) {
  const { d, q, go, switchContext, session, compact, toggle, menu, isMobile } =
    useOffice();
  const [base, Icon] = links[q.view];
  const scopes = session.contexts.filter((x) => x.role === d.context.role);
  return (
    <>
      <header className="head">
        <div className="bread">
          {(isMobile || compact) && (
            <IconButton
              icon={isMobile ? MenuIcon : PanelLeft}
              title="เปิดเมนู"
              onClick={isMobile ? menu : toggle}
              aria-controls="office-side"
              aria-haspopup={isMobile ? "dialog" : undefined}
            />
          )}
          {back ? (
            <>
              <UnstyledButton className="crumb" onClick={() => go(back)}>
                <ArrowLeft size={16} />
                {links[back.view][0]}
              </UnstyledButton>
              <ChevronRight className="slash" size={14} />
            </>
          ) : (
            <Icon size={17} className="section-icon" />
          )}
          <h1>{title ?? base}</h1>
          <span data-tour-dock="office" />
          {crumb}
        </div>
        <div className="head-tools">
          {!global &&
            (d.context.role !== "M" || scopes.length > 1) &&
            (scopes.length === 1 ? (
              <span className="cohort-picker scope-static">
                <span>รุ่น {d.cohort.number}</span>
                <span> · {d.cohort.label}</span>
              </span>
            ) : (
              <Actions
                items={scopes.map((c) => ({
                  label:
                    "รุ่น " +
                    d.courses.find((x) => x.id === c.cohort)?.number +
                    " · " +
                    d.courses.find((x) => x.id === c.cohort)?.label,
                  icon: c.grant === d.context.grant ? Check : undefined,
                  run: () => switchContext(c),
                }))}
                trigger={
                  <UnstyledButton
                    className="cohort-picker"
                    aria-label="เปลี่ยนรุ่น"
                  >
                    <span>รุ่น {d.cohort.number}</span>
                    <span> · {d.cohort.label}</span>
                    <ChevronDown size={13} />
                  </UnstyledButton>
                }
              />
            ))}
          {aside}
          {children}
        </div>
        {q.view !== "ai" && <Assistant />}
      </header>
      {(q.view === "work" || q.view === d.context.pages[0]) && (
        <div data-tour-start="" />
      )}
    </>
  );
}
export function EventPick({
  defaultEvent,
  past = false,
  all = false,
}: {
  defaultEvent?: string;
  past?: boolean;
  all?: boolean;
}) {
  const { q, d, patch } = useOffice();
  const items = d.meetings.filter(
    (e) =>
      (all || e.state === "published" || e.state === "done") &&
      (q.view !== "queue" || e.respond !== false),
  );
  const current =
    q.event ??
    defaultEvent ??
    (past ? items.filter((x) => x.state === "done").at(-1)?.id : undefined) ??
    firstEvent(d);
  if (!items.length) return <span className="muted">ยังไม่มีนัดที่ประกาศ</span>;
  return (
    <Actions
      align="bottom-start"
      items={items.map((e) => ({
        label: day(e.starts) + " · " + e.title,
        icon: e.id === current ? Check : CalendarDays,
        run: () =>
          patch({
            event: e.id,
            ...(q.view === "queue" ? { recordTab: undefined } : {}),
            id: undefined,
            filter: undefined,
            query: undefined,
          }),
      }))}
      trigger={
        <UnstyledButton className="event-picker">
          <CalendarDays size={15} />
          <span>
            {items.find((e) => e.id === current)?.title ?? "เลือกกิจกรรม"}
          </span>
          <span>{day(items.find((e) => e.id === current)?.starts)}</span>
          <ChevronDown size={14} />
        </UnstyledButton>
      }
    />
  );
}
export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: (
    | false
    | undefined
    | null
    | { id: string; label: string; count?: number; icon?: LucideIcon }
  )[];
  active: string;
  onChange: (s: string) => void;
}) {
  const strip = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const area = strip.current,
      item = area?.querySelector<HTMLButtonElement>(".selected");
    if (!area || !item) return;
    const reveal = () => {
      if (area.scrollWidth <= area.clientWidth) return;
      const box = area.getBoundingClientRect();
      const target = item.getBoundingClientRect();
      if (target.right > box.right - 8 || target.left < box.left + 8)
        area.scrollLeft +=
          target.left - box.left + (target.width - box.width) / 2;
    };
    reveal();
    const observer = new ResizeObserver(reveal);
    observer.observe(area);
    observer.observe(item);
    return () => observer.disconnect();
  }, [active]);
  return (
    <MantineTabs
      value={active}
      onChange={(id) => {
        if (id !== null) onChange(id);
      }}
      className="office-tabs"
      unstyled
    >
      <MantineTabs.List className="tabs" ref={strip}>
        {tabs.map(
          (t) =>
            t && (
              <MantineTabs.Tab
                key={t.id}
                value={t.id}
                data-tour-tab={t.id}
                className={t.id === active ? "selected" : ""}
                leftSection={t.icon && <t.icon size={15} />}
                rightSection={
                  t.count !== undefined && (
                    <span className="tab-count">{t.count}</span>
                  )
                }
              >
                {t.label}
              </MantineTabs.Tab>
            ),
        )}
      </MantineTabs.List>
    </MantineTabs>
  );
}
export function SearchBox({
  value,
  onChange,
  placeholder = "ค้นหา",
  autoFocus = false,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  return (
    <TextInput
      className="searchbox"
      value={value}
      autoFocus={autoFocus}
      aria-label={placeholder}
      placeholder={placeholder}
      onChange={(e) => onChange(e.currentTarget.value)}
      leftSection={<Search size={15} />}
      rightSection={
        value ? (
          <MantineActionIcon
            aria-label="ล้างคำค้น"
            size="sm"
            onClick={() => onChange("")}
          >
            <X size={13} />
          </MantineActionIcon>
        ) : null
      }
    />
  );
}
export function Empty({
  title = "ยังไม่มีรายการ",
  hint,
  action,
  icon: Icon = Inbox,
}: {
  title?: string;
  hint?: ReactNode;
  action?: ReactNode;
  icon?: LucideIcon;
}) {
  return (
    <div className="empty">
      <Icon size={27} />
      <strong>{title}</strong>
      {hint && <p>{hint}</p>}
      {action}
    </div>
  );
}
export function DetailLine({
  name,
  value,
}: {
  name: string;
  value: ReactNode;
}) {
  return (
    <div className="detail-line">
      <span>{name}</span>
      <div>{value === 0 ? 0 : value || "—"}</div>
    </div>
  );
}
export function PeopleList({ names }: { names: string[] }) {
  return (
    <div className="preview-people">
      {names.map((n, i) => (
        <div key={i}>
          <Avatar name={n} size={22} />
          {n}
        </div>
      ))}
    </div>
  );
}
export function FieldControl({
  field: f,
  v,
  set,
  close,
}: {
  field: Field;
  v: Data;
  set: (k: string, value: unknown) => void;
  close?: () => void;
}) {
  const name = f.key,
    raw = v[name],
    value = textValue(raw),
    required = !f.optional;
  const props = {
    label: f.label,
    description: f.hint,
    placeholder: f.placeholder,
    required,
    size: "sm",
  };
  const change = (text: unknown) => set(name, text);
  if (f.render) return f.render(v, set, close);
  if (f.type === "select")
    return (
      <Select
        {...props}
        allowDeselect={!required}
        clearable={!required}
        data={f.options ?? []}
        value={value || null}
        onChange={(s) => change(s ?? "")}
        searchable={(f.options?.length ?? 0) > 6}
        nothingFoundMessage="ไม่พบตัวเลือก"
        comboboxProps={{ withinPortal: false }}
      />
    );
  if (f.type === "multi")
    return (
      <MultiSelect
        {...props}
        data={f.options ?? []}
        searchable
        nothingFoundMessage="ไม่พบตัวเลือก"
        value={Array.isArray(raw) ? raw : []}
        onChange={change}
        comboboxProps={{ withinPortal: false }}
      />
    );
  if (f.type === "check")
    return (
      <Checkbox
        label={f.label}
        description={f.hint}
        required={required}
        checked={!!raw}
        onChange={(e) => change(e.currentTarget.checked)}
      />
    );
  if (f.type === "textarea")
    return (
      <Textarea
        {...props}
        value={value}
        autosize
        minRows={3}
        maxRows={7}
        maxLength={f.max ?? 2000}
        onChange={(e) => change(e.currentTarget.value)}
      />
    );
  if (f.type === "time" || f.type === "date")
    return (
      <AdminDate
        {...props}
        withTime={f.type === "time"}
        value={dateInput(value).slice(0, f.type === "time" ? 16 : 10)}
        onChange={(text) =>
          change(
            text ? fromInput(text + (f.type === "time" ? "" : "T00:00")) : "",
          )
        }
      />
    );
  if (f.type === "number")
    return (
      <NumberInput
        {...props}
        role="spinbutton"
        thousandSeparator={
          ["value", "income"].includes(f.key) ? "," : undefined
        }
        value={value}
        min={f.min}
        max={f.max}
        onChange={(n) => change(String(n))}
      />
    );
  return (
    <TextInput
      {...props}
      data-autofocus={f.autoFocus || undefined}
      value={value}
      maxLength={f.max ?? 250}
      type={f.type === "email" ? "email" : f.type === "url" ? "url" : "text"}
      onChange={(e) => change(e.currentTarget.value)}
    />
  );
}
export function Editor({ edit, close }: { edit: Edit; close: () => void }) {
  const [v, setV] = useState<Data>(edit.initial ?? {}),
    [error, setError] = useState(""),
    [pending, setPending] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const { d } = useOffice();
  const [expand, setExpand] = useState(false);
  const [seen, setSeen] = useState(d.version);
  const changed = seen !== d.version && !edit.sameRecord?.(d);
  const fields = edit.fields?.filter((f) => !f.when || f.when(v)) ?? [];
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (pending) return;
    if (changed) {
      setSeen(d.version);
      setConfirm(false);
      setError("ตรวจข้อมูลและกดยืนยันอีกครั้งเพื่อบันทึก");
      return;
    }
    const missing = fields.find(
      (f) =>
        !f.optional &&
        !f.render &&
        (f.type === "check" ? !v[f.key] : !textValue(v[f.key]).trim()),
    );
    if (missing) {
      if (edit.more?.keys.includes(missing.key)) setExpand(true);
      setError("กรุณาระบุ " + missing.label);
      return;
    }
    const reason = edit.validate?.(v, d);
    if (reason) {
      setError(reason);
      return;
    }
    if (edit.review && !confirm) {
      setConfirm(true);
      setError("");
      return;
    }
    setPending(true);
    try {
      const ok = await edit.save(v);
      if (ok !== null && ok !== false) close();
      else setConfirm(false);
    } catch (ex) {
      setError(ex instanceof Error ? ex.message : "กรุณาตรวจข้อมูลอีกครั้ง");
    } finally {
      setPending(false);
    }
  };
  const renderField = (f: Field) => (
    <div
      className={f.half ? "half" : "full"}
      key={f.key}
      data-tour-field={f.key}
    >
      <FieldControl
        field={f}
        v={v}
        close={pending ? undefined : close}
        set={(k, val) => {
          setV((old) => ({ ...old, [k]: val }));
          setError("");
        }}
      />
    </div>
  );
  const content = (
    <form onSubmit={submit}>
      <div className="edit-scroll">
        {edit.scope !== "account" && (
          <div className="op-scope">
            รุ่น {d.cohort.number} · {d.cohort.label}
          </div>
        )}
        {changed && (
          <p className="inline-warning" role="alert">
            มีรายการอื่นบันทึกก่อนคุณ ระบบรับข้อมูลล่าสุดแล้ว ร่างเดิมยังอยู่
            กรุณาตรวจข้อมูลที่กรอกอีกครั้ง
          </p>
        )}
        {edit.note && <div className="edit-note">{edit.note}</div>}
        {confirm && edit.review ? (
          edit.review(v)
        ) : (
          <div className="edit-grid">
            {fields
              .filter((f) => !edit.more?.keys.includes(f.key))
              .map(renderField)}
            {edit.more && (
              <div className="full">
                <Disclosure
                  open={expand}
                  onToggle={setExpand}
                  summary={edit.more.summary}
                >
                  <div className="edit-grid">
                    {fields
                      .filter((f) => edit.more?.keys.includes(f.key))
                      .map(renderField)}
                  </div>
                </Disclosure>
              </div>
            )}
          </div>
        )}
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
      </div>
      <div className="edit-footer">
        <Button
          disabled={pending}
          onClick={() => (confirm ? setConfirm(false) : close())}
        >
          {confirm ? "กลับไปแก้" : "ยกเลิก"}
        </Button>
        <Button
          disabled={pending}
          kind={edit.danger ? "danger" : "primary"}
          type="submit"
        >
          {pending ? <LoaderCircle className="spin" size={15} /> : null}
          {changed
            ? "ตรวจร่างอีกครั้ง"
            : edit.review && !confirm
              ? "ตรวจรายการ"
              : edit.submit}
        </Button>
      </div>
    </form>
  );
  const shared = {
    opened: true,
    onClose: () => {
      if (!pending) close();
    },
    title: edit.title,
    closeButtonProps: { "aria-label": "ปิด" },
    closeOnClickOutside: !pending && !edit.fields?.length,
    closeOnEscape: !pending,
  };
  if ((edit.fields?.length ?? 0) >= 5 || (edit.size && edit.size > 600))
    return (
      <Drawer
        {...shared}
        size={edit.size ?? 555}
        position="right"
        classNames={{
          body: "edit-body",
          header: "edit-head",
          content: "edit-drawer",
        }}
        overlayProps={{ opacity: 0.13 }}
      >
        {content}
      </Drawer>
    );
  return (
    <Modal
      {...shared}
      centered
      size={edit.size ?? 488}
      classNames={{
        body: "edit-body",
        header: "edit-head",
        content: "edit-paper",
      }}
      overlayProps={{ opacity: 0.28 }}
    >
      {content}
    </Modal>
  );
}
export function Activity({
  items,
  empty = "ยังไม่มีประวัติ",
}: {
  items: Timeline[];
  empty?: string;
}) {
  const { d } = useOffice();
  const labels: Record<string, string> = {
    call: "โทรติดตาม",
    rsvp: "ตอบรับกิจกรรม",
    assignment: "เปลี่ยนผู้รับผิดชอบ",
    note: "บันทึกภายใน",
    message: "ข้อความ",
    case: "เคสบริการ",
    need: "คำขอ",
    deal: "ดีล",
    attendance: "การเข้าเรียน",
    partner: "คู่ค้า",
    registration: "ทะเบียน",
  };
  if (!items.length) return <Empty title={empty} />;
  return (
    <div className="activity">
      {items.map((row) => (
        <div className="activity-row" key={row.id}>
          <Avatar name={row.by} size={27} />
          <div>
            <div className="activity-line">
              <strong>{row.by}</strong>
              <span>{labels[row.type] ?? "อัปเดต"}</span>
              <time>
                {day(row.at)} ·{" "}
                {new Date(row.at).toLocaleTimeString("th-TH", {
                  timeZone: "Asia/Bangkok",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>
            <p>{row.text}</p>
            {row.attachment && <CaseFile file={row.attachment} />}
            {(row.status || row.event) && (
              <small>
                {[
                  label(row.status),
                  d.meetings.find((e) => e.id === row.event)?.title,
                ]
                  .filter((x) => x && x !== "—")
                  .join(" · ")}
              </small>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
