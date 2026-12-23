import { AdminSelect } from "@/components/ui/AdminSelect";
import { AdminDate } from "@/components/ui/AdminDate";
import { useState, type FormEvent } from "react";
import {
  Alert,
  Drawer,
  Button,
  Pagination,
  Group,
  Loader,
  Modal,
  Table,
  Stack,
  Text,
  Textarea,
  TextInput,
  Progress,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  Clock3,
  History,
  Plus,
  Search,
  ShieldCheck,
  Users,
  UserRoundPlus,
} from "lucide-react";
import { Link, useSearchParams } from "react-router";
import { TechMatrix, type RoleCard } from "../components/TechMatrix";
import "./tech-desk.css";
import { apiRequest, PortalApiError } from "@c2t/api-client";
import { roleNames as names, type Role } from "@c2t/permissions";
import type { Cohort, Staff, Grant } from "@c2t/types";
import { bangkok, dates } from "@/shared/dates";
import { destination, type AccessPage } from "@/shared/menuPolicy";
import { message, submit } from "@/api/staffApi";

const states = {
  requested: "รอพิจารณา",
  approved: "รอเปิดใช้",
  active: "ใช้งานอยู่",
  rejected: "ไม่อนุมัติ",
  revoked: "ถอนแล้ว",
};
const auditNames: Record<string, string> = {
  "staff.created": "สร้างบัญชี",
  "staff.disabled": "ระงับบัญชี",
  "staff.denied": "ปฏิเสธการเข้าถึง",
  "staff.login": "เข้าสู่ระบบ",
  "grant.requested": "ขอสิทธิ์",
  "grant.approved": "อนุมัติ",
  "grant.rejected": "ไม่อนุมัติ",
  "grant.activated": "เปิดสิทธิ์",
  "grant.revoked": "ถอนสิทธิ์",
};
type Entry = Grant & {
  state: keyof typeof states;
  administrator: { contact: string };
  administratorId: string;
  cohort: { label: string } | null;
  high: boolean;
  canReview: boolean;
  canApply: boolean;
  canRevoke: boolean;
  reason: string;
  requestedBy: string | null;
  reviewedBy: string | null;
  appliedBy: string | null;
  evidence?: string;
};
type Dashboard = {
  roles: RoleCard[];
  accounts: { id: string; contact: string; enabled: boolean }[];
  grants: Entry[];
  timelineEvents?: { entityId: string; action: string; occurredAt: string }[];
  requestCohorts: string[];
  audit: {
    id: string;
    action: string;
    administratorId: string;
    entityId: string;
    occurredAt: string;
    reason: string | null;
  }[];
};
type Command = {
  action:
    "create" | "request" | "review" | "reject" | "apply" | "disable" | "revoke";
  entry?: Entry;
  account?: Dashboard["accounts"][number];
};
const verbs = {
  create: "สร้างบัญชี",
  request: "ขอสิทธิ์",
  review: "อนุมัติ",
  reject: "ไม่อนุมัติ",
  apply: "เปิดสิทธิ์",
  disable: "ระงับบัญชี",
  revoke: "ถอนสิทธิ์",
};
function scope(g: Entry) {
  return [
    names[g.role],
    g.cohort?.label ?? "ทั้งระบบ",
    g.team && "ทีม " + g.team,
    g.queue?.toUpperCase(),
    g.taskId && "งาน " + g.taskId,
  ]
    .filter(Boolean)
    .join(" · ");
}
function Proposal({
  staff,
  cohort,
  sessions,
}: {
  staff: Staff;
  cohort: Cohort;
  sessions: { id: string; title: string }[];
}) {
  const gs = staff.grants.filter((g) => g.cohortId === cohort.id);
  const central = gs.some((g) => g.role === "L");
  const leadOnly = !gs.some((g) => ["D", "P"].includes(g.role));
  const [role, choose] = useState<Role>("R");
  const options = (Object.keys(names) as Role[]).filter(
    (r) => !leadOnly || ["R", "C"].includes(r) || (central && r === "B"),
  );
  return (
    <>
      <TextInput
        type="email"
        label="อีเมลบัญชีเจ้าหน้าที่ที่มีอยู่"
        name="contact"
        required
      />
      <AdminSelect
        name="role"
        label="บทบาทที่ต้องการ"
        value={role}
        data={options.map((value) => ({ value, label: names[value] }))}
        onChange={(nextValue) => choose(nextValue as Role)}
      />
      <Text size="sm">
        {role === "S" ? "สิทธิ์ระดับระบบ" : cohort.label} ·
        ผู้รับสิทธิ์และผู้ยื่นคำขออนุมัติเองไม่ได้
      </Text>
      <input type="hidden" name="cohortId" value={cohort.id} />
      {["R", "C", "H"].includes(role) &&
        (leadOnly && !central ? (
          <AdminSelect
            name="team"
            label="ทีมดูแล"
            data={[
              ...new Set(
                gs.flatMap((g) => (g.role === "H" && g.team ? [g.team] : [])),
              ),
            ]}
          />
        ) : (
          <TextInput name="team" label="ทีมดูแล" defaultValue="main" required />
        ))}
      {role === "C" && (
        <AdminSelect
          label="คิวภาษา"
          name="queue"
          data={[
            { value: "th", label: "ไทย" },
            { value: "zh", label: "จีน" },
            { value: "en", label: "อังกฤษ" },
          ]}
        />
      )}
      {role === "E" && (
        <AdminSelect
          label="คาบเรียนที่มอบหมาย"
          name="taskId"
          required
          data={[
            { value: "", label: "เลือกคาบเรียน" },
            ...sessions.map((s) => ({ value: s.id, label: s.title })),
          ]}
        />
      )}
      <AdminDate
        label="เริ่มใช้ (เวลาไทย)"
        description="เว้นว่างเพื่อเริ่มทันทีที่เปิดสิทธิ์"
        withTime
        name="startsAt"
      />
      <AdminDate label="สิ้นสุด (เวลาไทย)" withTime name="endsAt" required />
    </>
  );
}
export function StaffPermissions({
  page,
  staff,
  cohort,
  sessions,
}: {
  page: AccessPage;
  staff: Staff;
  cohort?: Cohort;
  sessions: { id: string; title: string }[];
}) {
  const system = staff.grants.some((g) => g.role === "S");
  const cache = useQueryClient();
  const [cmd, open] = useState<Command>();
  const [notice, notify] = useState("");
  const query = useQuery({
    queryKey: ["access", staff.id, staff.grants.map((g) => g.id).sort()],
    gcTime: 0,
    queryFn: ({ signal }) => apiRequest<Dashboard>("/admin/access", { signal }),
    refetchInterval: 30000,
  });
  const write = useMutation({
    mutationFn: ({ to, body }: { to: string; body: unknown }) =>
      submit("/access/" + to, body),
    onSuccess: async () => {
      notify(verbs[cmd!.action] + "เรียบร้อยแล้ว");
      open(undefined);
      await cache.invalidateQueries();
    },
    onError: (error) => {
      if (error instanceof PortalApiError && [401, 403].includes(error.status))
        void cache.invalidateQueries({ queryKey: ["staff"] });
    },
  });
  const show = (item?: Command) => {
    write.reset();
    notify("");
    open(item);
  };
  const data = query.data;
  if (query.isError)
    return (
      <Alert color="red">
        {message(query.error)}{" "}
        <Button onClick={() => void query.refetch()}>โหลดใหม่</Button>
      </Alert>
    );
  if (!data) return <Loader />;
  const eligible = cohort && data.requestCohorts.includes(cohort.id);
  const grant = cmd?.entry;
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!cmd || write.isPending) return;
    const v = Object.fromEntries(new FormData(e.currentTarget));
    const send = (to: string, body: unknown) => write.mutate({ to, body });
    switch (cmd.action) {
      case "create":
        return send("accounts", v);
      case "request":
        return send("requests", {
          ...v,
          startsAt: v.startsAt ? bangkok(v.startsAt) : undefined,
          endsAt: bangkok(v.endsAt),
        });
      case "disable":
        return send("accounts/" + cmd.account!.id + "/disable", v);
      case "revoke":
        return send("grants/" + grant!.id + "/revoke", v);
      case "apply":
        return send("requests/" + grant!.id + "/apply", {});
      default:
        return send("requests/" + grant!.id + "/review", {
          approve: cmd.action === "review",
          ...v,
        });
    }
  }
  return (
    <div className="tech-desk">
      {notice && (
        <Alert
          color="teal"
          role="status"
          mb="sm"
          withCloseButton
          onClose={() => notify("")}
          closeButtonLabel="ปิดข้อความ"
        >
          {notice}
        </Alert>
      )}
      {page === "matrix" ? (
        <TechMatrix
          cards={data.roles}
          initial={
            system
              ? "S"
              : (staff.grants.find((g) => g.cohortId === cohort?.id)?.role ??
                "L")
          }
        />
      ) : (
        <AccessDesk
          key={page}
          page={page}
          data={data}
          staff={staff}
          cohort={cohort}
          eligible={!!eligible}
          show={show}
          system={system}
        />
      )}
      <Modal
        opened={!!cmd}
        onClose={() => !write.isPending && show()}
        title={cmd && verbs[cmd.action]}
        closeButtonProps={{ "aria-label": "ปิดหน้าต่าง" }}
        size="min(460px,96vw)"
        centered
      >
        {cmd && (
          <form className="tech-detail" onSubmit={save}>
            <Stack>
              {cmd.action === "create" && (
                <TextInput
                  name="contact"
                  type="email"
                  label="อีเมลเจ้าหน้าที่ใหม่"
                  description="เมื่อสร้างแล้ว ให้หัวหน้าทีมหรือผู้ดูแลรุ่นขอสิทธิ์ด้วยอีเมลนี้"
                  required
                />
              )}
              {cmd.action === "request" && eligible && (
                <Proposal staff={staff} cohort={cohort} sessions={sessions} />
              )}
              {cmd.account && (
                <Alert color="red">
                  {cmd.account.contact} จะออกจากระบบทุกเครื่องและเสียสิทธิ์ทุกบทบาท
                  ตรวจการส่งมอบเคสและดีลก่อนยืนยัน
                </Alert>
              )}
              {grant && (
                <div>
                  <Text fw={600}>{grant.administrator.contact}</Text>
                  <Text>{scope(grant)}</Text>
                  <Text>เหตุผล {grant.reason}</Text>
                  <Text size="sm">เริ่ม {formatDate(grant.startsAt)}</Text>
                  {cmd.action === "review" && (
                    <Text size="sm" c="dimmed">
                      หลังอนุมัติ ต้องให้ Tech Admin คนอื่นเปิดสิทธิ์
                    </Text>
                  )}
                  {cmd.action === "revoke" && grant.role === "R" && (
                    <Text size="sm" c="red">
                      การถอนสิทธิ์จะนำผู้เรียนและเคสที่ดูแลกลับไปที่คิวกลาง
                    </Text>
                  )}
                  {grant.endsAt && (
                    <Text size="sm">
                      ถึง {dates.format(new Date(grant.endsAt))}
                    </Text>
                  )}
                  {grant.evidence && <Text>หลักฐาน {grant.evidence}</Text>}
                </div>
              )}
              {["request", "disable", "revoke"].includes(cmd.action) && (
                <Textarea
                  label="เหตุผล"
                  name="reason"
                  minLength={3}
                  maxLength={300}
                  required
                />
              )}
              {cmd.action === "review" && grant?.high && (
                <TextInput
                  name="evidence"
                  label="เลขอ้างอิงการอนุมัติจากเจ้าของโครงการ"
                  minLength={3}
                  maxLength={300}
                  required
                />
              )}
              {write.error && <Alert color="red">{message(write.error)}</Alert>}
              <Group justify="flex-end">
                <Button
                  variant="default"
                  type="button"
                  onClick={() => show()}
                  disabled={write.isPending}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  loading={write.isPending}
                  color={
                    ["disable", "revoke", "reject"].includes(cmd.action)
                      ? "red"
                      : undefined
                  }
                >
                  ยืนยัน{verbs[cmd.action]}
                </Button>
              </Group>
            </Stack>
          </form>
        )}
      </Modal>
    </div>
  );
}

type Account = Dashboard["accounts"][number];
type Event = Dashboard["audit"][number];
type DeskProps = {
  page: AccessPage;
  data: Dashboard;
  staff: Staff;
  cohort?: Cohort;
  system: boolean;
  eligible: boolean;
  show: (command: Command) => void;
};
const expiryWindow = 7 * 86400000;
const grantStates = {
  ...states,
  scheduled: "รอเริ่ม",
  expired: "หมดอายุ",
};
const statusOf = (entry: Entry, now: number) => {
  if (entry.state === "revoked" || entry.state === "rejected")
    return entry.state;
  if (entry.endsAt && Date.parse(entry.endsAt) <= now) return "expired";
  if (entry.state === "active" && Date.parse(entry.startsAt) > now)
    return "scheduled";
  return entry.state;
};
const actionable = (entry: Entry) => entry.canApply || entry.canReview;
const matches = (query: string, ...fields: (string | null | undefined)[]) =>
  fields.join(" ").toLowerCase().includes(query.trim().toLowerCase());
const formatDate = (text: string) => dates.format(new Date(text));
const filters = (options: Record<string, string>) =>
  Object.entries(options).map(([value, label]) => ({ value, label }));

function GrantRowActions({
  entry,
  show,
}: {
  entry: Entry;
  show: DeskProps["show"];
}) {
  return (
    <Group gap={6}>
      {entry.canReview && (
        <>
          <Button size="xs" onClick={() => show({ action: "review", entry })}>
            อนุมัติ
          </Button>
          <Button
            variant="default"
            size="xs"
            onClick={() => show({ action: "reject", entry })}
          >
            ไม่อนุมัติ
          </Button>
        </>
      )}
      {entry.canApply && (
        <Button size="xs" onClick={() => show({ action: "apply", entry })}>
          เปิดสิทธิ์
        </Button>
      )}
      {entry.canRevoke && (
        <Button
          color="red"
          size="xs"
          variant="subtle"
          onClick={() => show({ action: "revoke", entry })}
        >
          ถอนสิทธิ์
        </Button>
      )}
    </Group>
  );
}
function Status({ entry, now }: { entry: Entry; now: number }) {
  const value = statusOf(entry, now);
  return (
    <span className="tech-chip" data-state={value}>
      {grantStates[value]}
    </span>
  );
}
function AccessDesk({
  page,
  data,
  staff,
  cohort,
  system,
  eligible,
  show,
}: DeskProps) {
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [role, setRole] = useState(params.get("role") ?? "");
  const [filter, setFilter] = useState(params.get("filter") ?? "");
  const [selection, select] = useState<Account>();
  const [current, setCurrent] = useState(1);
  const [detail, view] = useState<Entry>();
  const now = Date.now();
  const active = data.grants.filter((g) => statusOf(g, now) === "active");
  const activeAccounts = new Set(active.map((g) => g.administratorId));
  const pending = data.grants.filter(
    (g) => actionable(g) && statusOf(g, now) !== "expired",
  );
  const unassigned = data.accounts.filter(
    (a) => a.enabled && !activeAccounts.has(a.id),
  );
  const expiring = active
    .filter((g) => g.endsAt && Date.parse(g.endsAt) <= now + expiryWindow)
    .sort((a, b) => Date.parse(a.endsAt!) - Date.parse(b.endsAt!));
  const url = (page: AccessPage, suffix = "") =>
    destination(page, cohort?.id) + suffix;
  const person = (id: string) =>
    data.accounts.find((a) => a.id === id)?.contact;
  const subject = (event: Event) => {
    if (event.entityId === event.administratorId) return undefined;
    const entry = data.grants.find((g) => g.id === event.entityId);
    return entry
      ? entry.administrator.contact + " · " + names[entry.role]
      : person(event.entityId);
  };
  const roles = data.roles
    .map((c) => ({
      role: c.role,
      count: new Set(
        active.filter((g) => g.role === c.role).map((g) => g.administratorId),
      ).size,
    }))
    .filter((r) => r.count)
    .sort((a, b) => b.count - a.count);
  const pageSize = 15;
  const account = selection && data.accounts.find((a) => a.id === selection.id);
  const grant = detail && data.grants.find((g) => g.id === detail.id);
  const command = (cmd: Command) => {
    select(undefined);
    view(undefined);
    show(cmd);
  };
  const create = (
    <Button
      size="sm"
      leftSection={<UserRoundPlus size={16} />}
      onClick={() => show({ action: "create" })}
    >
      สร้างบัญชี
    </Button>
  );
  const metrics = [
    {
      label: "บัญชีที่เปิดอยู่",
      value: data.accounts.filter((a) => a.enabled).length,
      link: url("people", "&filter=enabled"),
      Icon: Users,
    },
    {
      label: "รอคุณดำเนินการ",
      value: pending.length,
      link: url("requests", "&filter=action"),
      Icon: ShieldCheck,
    },
    {
      label: "สิทธิ์หมดใน 7 วัน",
      value: expiring.length,
      link: url("requests", "&filter=expiring"),
      Icon: Clock3,
    },
    {
      label: "บัญชีที่ยังไม่มีสิทธิ์",
      value: unassigned.length,
      link: url("people", "&filter=unassigned"),
      Icon: UserRoundPlus,
    },
  ];
  if (page === "system" && system)
    return (
      <Stack gap="md">
        <Group justify="space-between" gap="sm">
          <p className="tech-muted">
            Tech Admin ดูแลบัญชีและสิทธิ์ทุกรุ่น การดูข้อมูลผู้เรียนต้องมีบทบาทเพิ่มเติม
          </p>
          {create}
        </Group>
        <div className="tech-metrics tech-surface">
          {metrics.map(({ label, value, link, Icon }) => (
            <Link to={link} key={label}>
              <span>
                <Icon size={16} aria-hidden />
                {label}
              </span>
              <b>
                {value}
                <ArrowUpRight size={16} aria-hidden />
              </b>
            </Link>
          ))}
        </div>
        <section className="tech-surface">
          <header className="tech-section">
            <h2>คิวงานของฉัน</h2>
            <Link to={url("requests")}>
              รายการสิทธิ์ทั้งหมด <ChevronRight size={15} />
            </Link>
          </header>
          {!pending.length && (
            <p className="tech-empty">
              <CircleCheck size={18} aria-hidden />
              ไม่มีคำขอรอคุณอนุมัติหรือเปิดสิทธิ์
            </p>
          )}
          {pending.slice(0, 5).map((g) => (
            <div className="tech-queue" key={g.id}>
              <div>
                <b>{g.administrator.contact}</b>
                <p className="tech-muted">{scope(g)}</p>
              </div>
              <Status entry={g} now={now} />
              <GrantRowActions entry={g} show={show} />
            </div>
          ))}
          {pending.length > 5 && (
            <Link className="tech-all" to={url("requests", "&filter=action")}>
              ดูอีก {pending.length - 5} รายการ
            </Link>
          )}
        </section>
        <div className="tech-split">
          <section className="tech-surface">
            <header className="tech-section">
              <h2>ทีมงานตามบทบาท</h2>
              <Link to={url("people")}>
                จัดการบัญชี <ChevronRight size={15} />
              </Link>
            </header>
            {!roles.length && <p className="tech-empty">ยังไม่มีสิทธิ์ที่ใช้งานอยู่</p>}
            {roles.map((r) => (
              <Link
                key={r.role}
                className="tech-role-row"
                to={url("people", "&filter=enabled&role=" + r.role)}
              >
                <span>{names[r.role]}</span>
                <Progress
                  size={6}
                  value={(100 * r.count) / Math.max(1, roles[0].count)}
                  aria-hidden
                />
                <b>{r.count} คน</b>
              </Link>
            ))}
            <p className="tech-foot">นับสิทธิ์ที่ใช้งานอยู่ หนึ่งคนมีได้หลายบทบาท</p>
          </section>
          <section className="tech-surface">
            <header className="tech-section">
              <h2>ความเคลื่อนไหวล่าสุด</h2>
              <Link to={url("audit")}>
                ดูประวัติ <ChevronRight size={15} />
              </Link>
            </header>
            {!data.audit.length && <p className="tech-empty">ยังไม่มีประวัติ</p>}
            {data.audit.slice(0, 6).map((e) => (
              <div className="tech-event" key={e.id}>
                <History size={15} aria-hidden />
                <div>
                  <b>{auditNames[e.action] ?? e.action}</b>{" "}
                  {e.action !== "staff.login" && subject(e)}
                  <p className="tech-muted">
                    {person(e.administratorId) ?? "ระบบ"} ·{" "}
                    {formatDate(e.occurredAt)}
                  </p>
                </div>
              </div>
            ))}
          </section>
        </div>
      </Stack>
    );

  const requests = page === "requests";
  const people = page === "people";
  const options = requests
    ? filters({
        "": "ทุกสถานะ",
        action: "รอคุณดำเนินการ",
        expiring: "สิทธิ์หมดใน 7 วัน",
        ...grantStates,
      })
    : people
      ? filters({
          "": "ทุกสถานะ",
          enabled: "บัญชีที่เปิดอยู่",
          unassigned: "ยังไม่มีสิทธิ์ใช้งาน",
          disabled: "ระงับแล้ว",
        })
      : filters({
          "": "ทุกเหตุการณ์",
          ...Object.fromEntries(
            [...new Set(data.audit.map((e) => e.action))].map((action) => [
              action,
              auditNames[action] ?? action,
            ]),
          ),
        });
  const status = options.some((o) => o.value === filter) ? filter : "";
  const selectedRole = data.roles.some((c) => c.role === role) ? role : "";
  const roleIndex = new Map<string, Entry[]>();
  for (const g of active) {
    const grants = roleIndex.get(g.administratorId) ?? [];
    grants.push(g);
    roleIndex.set(g.administratorId, grants);
  }
  const scopeRoles = (account: Account) => roleIndex.get(account.id) ?? [];
  const accounts = data.accounts.filter((a) => {
    if (
      (status === "enabled" && !a.enabled) ||
      (status === "disabled" && a.enabled) ||
      (status === "unassigned" && !unassigned.includes(a))
    )
      return false;
    const grants = scopeRoles(a);
    return (
      (!selectedRole || grants.some((g) => g.role === selectedRole)) &&
      matches(search, a.contact, ...grants.map(scope))
    );
  });
  const entries = (status === "expiring" ? expiring : data.grants)
    .filter(
      (g) =>
        (!selectedRole || g.role === selectedRole) &&
        (!status ||
          status === "expiring" ||
          (status === "action"
            ? pending.includes(g)
            : statusOf(g, now) === status)) &&
        matches(search, scope(g), g.administrator.contact, g.reason),
    )
    .sort((a, b) => Number(actionable(b)) - Number(actionable(a)));
  const events = data.audit.filter(
    (e) =>
      (!status || e.action === status) &&
      matches(
        search,
        person(e.administratorId),
        subject(e),
        auditNames[e.action],
        e.action,
        e.reason,
      ),
  );
  const count = requests
    ? entries.length
    : people
      ? accounts.length
      : events.length;
  const total = Math.max(1, Math.ceil(count / pageSize));
  const number = Math.min(total, current);
  const from = (number - 1) * pageSize;
  const targets = events.some((e) => subject(e));
  const hasReasons = events.some((e) => e.reason);
  const headings = requests
    ? ["ผู้รับสิทธิ์", "บทบาทและรุ่น", "สถานะ", "สิ้นสุด (ไทย)", "ดำเนินการ"]
    : people
      ? ["บัญชีเจ้าหน้าที่", "บทบาทที่ใช้งาน", "สถานะบัญชี", "รายละเอียด"]
      : [
          "เวลา (ไทย)",
          "ผู้ดำเนินการ",
          "เหตุการณ์",
          ...(targets ? ["บัญชีที่เกี่ยวข้อง"] : []),
          ...(hasReasons ? ["เหตุผล / หลักฐาน"] : []),
        ];
  return (
    <Stack gap={14}>
      <Group justify="space-between" gap={10}>
        <p className="tech-muted">
          {requests
            ? system
              ? "พิจารณาคำขอระดับสูง และเปิดสิทธิ์ที่ผู้อื่นอนุมัติแล้ว"
              : "รายการที่คุณส่งหรือพิจารณาได้ทุกรุ่น ขอสิทธิ์ใหม่ในรุ่นที่เลือกไว้ด้านบน"
            : people
              ? "เลือกบัญชีเพื่อดูบทบาท ขอบเขต และประวัติการให้สิทธิ์"
              : "แสดงเหตุการณ์บัญชีและสิทธิ์ล่าสุดสูงสุด 60 รายการ"}
        </p>
        <Group gap={8}>
          {system && (people || requests) && create}
          {eligible && requests && (
            <Button
              leftSection={<Plus size={16} />}
              onClick={() => show({ action: "request" })}
            >
              ขอสิทธิ์
            </Button>
          )}
        </Group>
      </Group>
      <div className="tech-toolbar">
        <TextInput
          type="search"
          aria-label={
            requests ? "ค้นหารายการสิทธิ์" : people ? "ค้นหาบัญชี" : "ค้นหาประวัติ"
          }
          placeholder={
            page === "audit"
              ? "ค้นหาอีเมล เหตุการณ์ หรือเหตุผล"
              : "ค้นหาอีเมล บทบาท หรือรุ่น"
          }
          leftSection={<Search size={16} />}
          value={search}
          onChange={(e) => {
            setSearch(e.currentTarget.value);
            setCurrent(1);
          }}
        />
        {(people || requests) && (
          <AdminSelect
            aria-label="กรองบทบาท"
            value={selectedRole}
            data={[
              { value: "", label: "ทุกบทบาท" },
              ...data.roles.map((c) => ({
                value: c.role,
                label: names[c.role],
              })),
            ]}
            onChange={(nextValue) => {
              setRole(nextValue);
              setCurrent(1);
            }}
          />
        )}
        <AdminSelect
          aria-label={page === "audit" ? "กรองเหตุการณ์" : "กรองสถานะ"}
          value={status}
          data={options}
          onChange={(nextValue) => {
            setFilter(nextValue);
            setCurrent(1);
          }}
        />
      </div>
      <div className="tech-surface">
        {!count ? (
          <div className="tech-empty">
            {search || selectedRole || status ? (
              <>
                ไม่พบรายการที่ตรงกับเงื่อนไข
                <Button
                  size="xs"
                  variant="default"
                  onClick={() => {
                    setSearch("");
                    setRole("");
                    setFilter("");
                    setCurrent(1);
                  }}
                >
                  ล้างตัวกรอง
                </Button>
              </>
            ) : (
              "ยังไม่มีรายการ"
            )}
          </div>
        ) : (
          <Table
            className="tech-grid tech-ledger"
            data-page={page}
            aria-label={
              people ? "บัญชีเจ้าหน้าที่" : requests ? "รายการสิทธิ์" : "ประวัติการใช้สิทธิ์"
            }
          >
            <Table.Thead>
              <Table.Tr>
                {headings.map((h) => (
                  <Table.Th key={h}>{h}</Table.Th>
                ))}
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {people &&
                accounts.slice(from, from + pageSize).map((a) => (
                  <Table.Tr key={a.id}>
                    <Table.Td>
                      <MantineAnchor
                        component="button"
                        type="button"
                        className="tech-open"
                        onClick={() => select(a)}
                      >
                        {a.contact}
                      </MantineAnchor>
                      {staff.id === a.id && <small>บัญชีของฉัน</small>}
                    </Table.Td>
                    <Table.Td>
                      {[
                        ...new Set(scopeRoles(a).map((g) => names[g.role])),
                      ].join(", ") || (
                        <span className="tech-muted">ยังไม่มีสิทธิ์</span>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <span
                        className="tech-chip"
                        data-state={a.enabled ? "active" : "disabled"}
                      >
                        {a.enabled ? "เปิดอยู่" : "ระงับแล้ว"}
                      </span>
                    </Table.Td>
                    <Table.Td>
                      <Button
                        variant="default"
                        size="xs"
                        onClick={() => select(a)}
                      >
                        ดูบัญชี
                      </Button>
                    </Table.Td>
                  </Table.Tr>
                ))}
              {requests &&
                entries.slice(from, from + pageSize).map((g) => (
                  <Table.Tr key={g.id}>
                    <Table.Td>
                      <MantineAnchor
                        component="button"
                        type="button"
                        className="tech-open"
                        onClick={() => view(g)}
                      >
                        {g.administrator.contact}
                      </MantineAnchor>
                    </Table.Td>
                    <Table.Td>
                      <b>{names[g.role]}</b>
                      <small>
                        {scope(g).split(" · ").slice(1).join(" · ")}
                      </small>
                      {g.high && g.state === "requested" && (
                        <small>ต้องแนบหลักฐานเมื่ออนุมัติ</small>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Status entry={g} now={now} />
                    </Table.Td>
                    <Table.Td data-label="สิ้นสุด">
                      {g.endsAt ? formatDate(g.endsAt) : "ไม่มีกำหนด"}
                    </Table.Td>
                    <Table.Td data-action={actionable(g)}>
                      {g.canReview || g.canApply ? (
                        <GrantRowActions entry={g} show={show} />
                      ) : (
                        <Button
                          variant="default"
                          size="xs"
                          onClick={() => view(g)}
                        >
                          รายละเอียด
                        </Button>
                      )}
                    </Table.Td>
                  </Table.Tr>
                ))}
              {page === "audit" &&
                events.slice(from, from + pageSize).map((e) => (
                  <Table.Tr key={e.id}>
                    <Table.Td>{formatDate(e.occurredAt)}</Table.Td>
                    <Table.Td data-label="ผู้ดำเนินการ">
                      {person(e.administratorId) ?? "ระบบ"}
                    </Table.Td>
                    <Table.Td data-label="เหตุการณ์">
                      <b>{auditNames[e.action] ?? e.action}</b>
                    </Table.Td>
                    {targets && (
                      <Table.Td
                        data-empty={!subject(e)}
                        data-label="บัญชีที่เกี่ยวข้อง"
                      >
                        {subject(e) ?? "—"}
                      </Table.Td>
                    )}
                    {hasReasons && (
                      <Table.Td data-empty={!e.reason} data-label="เหตุผล">
                        {e.reason || "—"}
                      </Table.Td>
                    )}
                  </Table.Tr>
                ))}
            </Table.Tbody>
          </Table>
        )}
        {!!count && (
          <div className="tech-foot">
            <span role="status">
              {from + 1}–{Math.min(from + pageSize, count)} จาก {count} รายการ
            </span>
            {total > 1 && (
              <Pagination
                total={total}
                value={number}
                onChange={setCurrent}
                size="sm"
                siblings={0}
                boundaries={0}
              />
            )}
          </div>
        )}
      </div>
      <Drawer
        opened={!!(account || grant)}
        onClose={() => {
          select(undefined);
          view(undefined);
        }}
        position="right"
        title={account ? "รายละเอียดบัญชี" : "รายละเอียดสิทธิ์"}
        size="min(440px,100vw)"
        closeButtonProps={{ "aria-label": "ปิดรายละเอียด" }}
      >
        <Stack className="tech-detail">
          {account && (
            <>
              <div>
                <b>{account.contact}</b>
                <p className="tech-muted">
                  {account.enabled ? "บัญชีเปิดอยู่" : "ระงับแล้ว"} ·{" "}
                  {scopeRoles(account).length} สิทธิ์ที่ใช้งานอยู่
                </p>
              </div>
              {!data.grants.some((g) => g.administratorId === account.id) && (
                <p>
                  ยังไม่มีคำขอสิทธิ์สำหรับบัญชีนี้
                  ให้หัวหน้าทีมหรือผู้ดูแลรุ่นใช้เมนูรายการสิทธิ์เพื่อยื่นคำขอ
                </p>
              )}
            </>
          )}
          {(account
            ? data.grants.filter((g) => g.administratorId === account.id)
            : grant
              ? [grant]
              : []
          ).map((g) => (
            <Stack key={g.id} className="tech-entry" gap={8}>
              {!account && <b>{g.administrator.contact}</b>}
              <Group justify="space-between" gap={8}>
                <b>{scope(g)}</b>
                <Status entry={g} now={now} />
              </Group>
              <p>
                เริ่ม {formatDate(g.startsAt)} ·{" "}
                {g.endsAt ? "ถึง " + formatDate(g.endsAt) : "ไม่มีกำหนดสิ้นสุด"}
              </p>
              <p>เหตุผล {g.reason}</p>
              <div>
                <b>ประวัติคำขอ</b>
                {(data.timelineEvents ?? []).filter(
                  (event) => event.entityId === g.id,
                ).length ? (
                  <ol>
                    {(data.timelineEvents ?? [])
                      .filter((event) => event.entityId === g.id)
                      .map((event, index) => (
                        <li
                          key={`${event.action}-${event.occurredAt}-${index}`}
                        >
                          {auditNames[event.action] ?? event.action} ·{" "}
                          {formatDate(event.occurredAt)}
                        </li>
                      ))}
                  </ol>
                ) : (
                  <p className="tech-muted">ไม่มีประวัติสำหรับรายการนี้</p>
                )}
              </div>
              {system && g.requestedBy && (
                <p className="tech-muted">ผู้ยื่นคำขอ {person(g.requestedBy)}</p>
              )}
              {system && g.reviewedBy && (
                <p className="tech-muted">ผู้พิจารณา {person(g.reviewedBy)}</p>
              )}
              {system && g.appliedBy && (
                <p className="tech-muted">ผู้เปิดสิทธิ์ {person(g.appliedBy)}</p>
              )}
              {statusOf(g, now) === "approved" && !g.canApply && (
                <p>รอ Tech Admin ที่ไม่ได้ยื่นคำขอหรืออนุมัติเป็นผู้เปิดสิทธิ์</p>
              )}
              {statusOf(g, now) === "requested" && !g.canReview && (
                <p>
                  {g.high
                    ? "รอ Tech Admin ตรวจหลักฐานการอนุมัติ"
                    : "รอ Program Director พิจารณา"}
                </p>
              )}
              {g.evidence && <p>หลักฐาน {g.evidence}</p>}
              <GrantRowActions entry={g} show={command} />
            </Stack>
          ))}
          {account?.enabled && account.id !== staff.id && (
            <Button
              variant="light"
              color="red"
              onClick={() => command({ action: "disable", account })}
            >
              ระงับบัญชี
            </Button>
          )}
        </Stack>
      </Drawer>
    </Stack>
  );
}
