import { useMediaQuery } from "@mantine/hooks";
import { useState, type FormEvent } from "react";
import {
  Alert,
  Badge,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  NativeSelect,
  Paper,
  Stack,
  Tabs,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { apiRequest, PortalApiError } from "@/api/portal";
import {
  bangkok,
  dates,
  names,
  message,
  submit,
  type Staff,
  type Cohort,
  type Grant,
  type Role,
} from "./staffApi";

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
  evidence?: string;
};
type Card = {
  role: Role;
  title: string;
  name: string;
  desc: string;
  denied: string;
  rights: { code: string; scope: string; action: string; condition: string }[];
};
type Dashboard = {
  roles: Card[];
  accounts: { id: string; contact: string; enabled: boolean }[];
  grants: Entry[];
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
function Catalogue({ cards }: { cards: Card[] }) {
  const [selected, pick] = useState("P");
  const [q, search] = useState("");
  const role = cards.find((r) => r.role === selected)!;
  const rights = role.rights.filter((r) =>
    [r.code, r.scope, r.action, r.condition]
      .join(" ")
      .toLowerCase()
      .includes(q.trim().toLowerCase()),
  );
  return (
    <Stack>
      <NativeSelect
        label="บทบาท"
        data={cards.map((c) => ({
          value: c.role,
          label: c.name + " · " + c.rights.length + " สิทธิ์",
        }))}
        value={selected}
        onChange={(e) => {
          pick(e.target.value);
          search("");
        }}
      />
      <div>
        <Title order={3} size="h4">
          {role.title}
        </Title>
        <Text>{role.desc}</Text>
        <Text c="gray.7">{role.denied}</Text>
      </div>
      <Text size="sm" c="gray.7">
        ขอบเขตตามแผน 108 รายการ บางฟีเจอร์ยังไม่เปิดใช้งาน
      </Text>
      <TextInput
        leftSection={<Search size={16} />}
        aria-label="ค้นหาสิทธิ์"
        placeholder="ค้นหาด้วยรหัสหรือชื่องาน"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {rights.length === 0 && <Text>ไม่พบสิทธิ์ที่ค้นหา</Text>}
      {rights.map((r) => (
        <div key={r.code}>
          <Group gap="xs">
            <Badge color="gray" variant="light">
              {r.code}
            </Badge>
            <Text fw={600}>{r.action}</Text>
          </Group>
          <Text size="sm" c="gray.7" mt={4}>
            {r.scope} · {r.condition}
          </Text>
        </div>
      ))}
    </Stack>
  );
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
  const leadOnly = !gs.some((g) => ["D", "P"].includes(g.role));
  const [role, choose] = useState<Role>("R");
  const options = (Object.keys(names) as Role[]).filter(
    (r) => !leadOnly || ["R", "C"].includes(r),
  );
  return (
    <>
      <TextInput
        type="email"
        label="อีเมลบัญชีเจ้าหน้าที่ที่มีอยู่"
        name="contact"
        required
      />
      <NativeSelect
        name="role"
        label="บทบาทที่ต้องการ"
        value={role}
        data={options.map((value) => ({ value, label: names[value] }))}
        onChange={(e) => choose(e.target.value as Role)}
      />
      <Text size="sm">
        {role === "S" ? "สิทธิ์ระดับระบบ" : cohort.label} ·
        ผู้รับสิทธิ์และผู้ยื่นคำขออนุมัติเองไม่ได้
      </Text>
      <input type="hidden" name="cohortId" value={cohort.id} />
      {["R", "C", "H"].includes(role) &&
        (leadOnly ? (
          <NativeSelect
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
        <NativeSelect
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
        <NativeSelect
          label="คาบเรียนที่มอบหมาย"
          name="taskId"
          required
          data={[
            { value: "", label: "เลือกคาบเรียน" },
            ...sessions.map((s) => ({ value: s.id, label: s.title })),
          ]}
        />
      )}
      <TextInput
        label="เริ่มใช้ (เวลาไทย)"
        description="เว้นว่างเพื่อเริ่มทันทีที่เปิดสิทธิ์"
        type="datetime-local"
        name="startsAt"
      />
      <TextInput
        label="สิ้นสุด (เวลาไทย)"
        type="datetime-local"
        name="endsAt"
        required
      />
    </>
  );
}
export function StaffPermissions({
  staff,
  cohort,
  sessions,
}: {
  staff: Staff;
  cohort?: Cohort;
  sessions: { id: string; title: string }[];
}) {
  const narrow = useMediaQuery("(max-width: 409px)");
  const system = staff.grants.some((g) => g.role === "S");
  const cache = useQueryClient();
  const [cmd, open] = useState<Command>();
  const [notice, notify] = useState("");
  const [filter, setFilter] = useState("");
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
  const person = (id: string) =>
    data.accounts.find((a) => a.id === id)?.contact;
  const entries = data.grants
    .filter((g) =>
      [scope(g), g.administrator.contact]
        .join(" ")
        .toLowerCase()
        .includes(filter.toLowerCase().trim()),
    )
    .sort(
      (a, b) =>
        Number(b.canApply || b.canReview) - Number(a.canApply || a.canReview),
    );
  return (
    <Stack>
      <Group justify="space-between">
        <Title order={1} size="h2">
          ทีมงานและสิทธิ์
        </Title>
        <Group gap="xs">
          {system && (
            <Button
              leftSection={<Plus size={16} />}
              onClick={() => show({ action: "create" })}
            >
              สร้างบัญชี
            </Button>
          )}
          {eligible && (
            <Button onClick={() => show({ action: "request" })}>ขอสิทธิ์</Button>
          )}
        </Group>
      </Group>
      {notice && (
        <Alert color="teal" role="status">
          {notice}
        </Alert>
      )}
      <Paper p="md" radius="md" shadow="xs">
        <Tabs variant="pills" defaultValue="requests">
          <Tabs.List
            bg="gray.0"
            p={4}
            style={{
              borderRadius: 10,
              display: "grid",
              gridTemplateColumns:
                system && !narrow ? "repeat(4,1fr)" : "repeat(2,1fr)",
            }}
          >
            <Tabs.Tab
              mih={44}
              px={8}

              value="requests"
            >
              รายการสิทธิ์
            </Tabs.Tab>
            {system && (
              <Tabs.Tab
                mih={44}
                px={8}

                value="people"
              >
                บัญชี
              </Tabs.Tab>
            )}
            <Tabs.Tab
              mih={44}
              px={8}

              value="matrix"
            >
              ดูตามบทบาท
            </Tabs.Tab>
            {system && (
              <Tabs.Tab
                mih={44}
                px={8}

                value="audit"
              >
                ประวัติ
              </Tabs.Tab>
            )}
          </Tabs.List>
          <Tabs.Panel value="requests" pt="md">
            <Stack>
              <Text size="sm" c="gray.7">
                {system
                  ? "ตรวจคำขอและเปิดสิทธิ์ที่ผ่านอนุมัติแล้ว"
                  : "คำขอที่คุณส่งและรายการที่คุณพิจารณาได้ในทุกรุ่นที่รับผิดชอบ"}
              </Text>
              <TextInput
                aria-label="ค้นหารายการสิทธิ์"
                placeholder="ค้นหาอีเมล บทบาท หรือรุ่น"
                leftSection={<Search size={18} />}
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
              />
              {!entries.length && (
                <Text py="md" ta="center" c="gray.7">
                  {filter ? "ไม่พบรายการที่ค้นหา" : "ยังไม่มีคำขอ"}
                </Text>
              )}
              {entries.map((g) => {
                const expired =
                  !!g.endsAt && Date.parse(g.endsAt) <= Date.now();
                const active = g.state === "active" && !expired;
                return (
                  <div key={g.id}>
                    <Divider mb="sm" />
                    <Group justify="space-between" gap="sm">
                      <Stack gap={3} flex="1 1 270px" miw={0}>
                        <Group gap="xs">
                          <Text fw={600}>{g.administrator.contact}</Text>
                          <Badge
                            variant="light"
                            color={
                              expired
                                ? "gray"
                                : active
                                  ? "teal"
                                  : g.state === "requested" ||
                                      g.state === "approved"
                                    ? "orange"
                                    : "gray"
                            }
                          >
                            {expired
                              ? "หมดอายุ"
                              : active && Date.parse(g.startsAt) > Date.now()
                                ? "รอเริ่ม"
                                : states[g.state]}
                          </Badge>
                        </Group>
                        <Text>{scope(g)}</Text>
                        <Text size="sm" c="gray.7">
                          {g.endsAt
                            ? dates.format(new Date(g.startsAt)) +
                              " – " +
                              dates.format(new Date(g.endsAt))
                            : "ไม่มีกำหนดสิ้นสุด"}
                        </Text>
                        {g.state !== "active" && (
                          <Text size="sm">{g.reason}</Text>
                        )}
                        {g.high && g.state === "requested" && (
                          <Text size="sm" c="orange.9">
                            ต้องมีหลักฐานอนุมัติจากเจ้าของโครงการ
                          </Text>
                        )}
                      </Stack>
                      <Group gap="xs">
                        {g.canReview && (
                          <>
                            <Button
                              onClick={() =>
                                show({ action: "review", entry: g })
                              }
                            >
                              อนุมัติ
                            </Button>
                            <Button
                              variant="light"
                              color="red"
                              onClick={() =>
                                show({ action: "reject", entry: g })
                              }
                            >
                              ไม่อนุมัติ
                            </Button>
                          </>
                        )}
                        {g.canApply && (
                          <Button
                            onClick={() => show({ action: "apply", entry: g })}
                          >
                            เปิดสิทธิ์
                          </Button>
                        )}
                        {g.canRevoke && (
                          <Button
                            variant="subtle"
                            color="red"
                            onClick={() => show({ action: "revoke", entry: g })}
                          >
                            ถอนสิทธิ์
                          </Button>
                        )}
                      </Group>
                    </Group>
                  </div>
                );
              })}
            </Stack>
          </Tabs.Panel>
          <Tabs.Panel value="people" pt="md">
            <Stack>
              {data.accounts.map((a) => (
                <Group key={a.id} justify="space-between">
                  <Text>{a.contact}</Text>
                  {!a.enabled ? (
                    <Badge color="gray">ระงับแล้ว</Badge>
                  ) : (
                    a.id !== staff.id && (
                      <Button
                        color="red"
                        variant="subtle"
                        onClick={() => show({ action: "disable", account: a })}
                      >
                        ระงับบัญชี
                      </Button>
                    )
                  )}
                </Group>
              ))}
            </Stack>
          </Tabs.Panel>
          <Tabs.Panel value="matrix" pt="md">
            <Catalogue cards={data.roles} />
          </Tabs.Panel>
          <Tabs.Panel value="audit" pt="md">
            <Stack>
              {data.audit.map((a) => {
                const subject =
                  data.grants.find((g) => g.id === a.entityId)?.administrator
                    .contact ?? person(a.entityId);
                return (
                  <div key={a.id}>
                    <Text fw={600}>
                      {auditNames[a.action] ?? a.action}{" "}
                      {a.action !== "staff.login" && subject}
                    </Text>
                    <Text c="gray.7" size="sm">
                      {person(a.administratorId)} ·{" "}
                      {dates.format(new Date(a.occurredAt))}
                    </Text>
                    {a.reason && <Text size="sm">{a.reason}</Text>}
                  </div>
                );
              })}
            </Stack>
          </Tabs.Panel>
        </Tabs>
      </Paper>
      <Modal
        opened={!!cmd}
        onClose={() => !write.isPending && show()}
        title={cmd && verbs[cmd.action]}
        centered
      >
        {cmd && (
          <form onSubmit={save}>
            <Stack>
              {cmd.action === "create" && (
                <TextInput
                  name="contact"
                  type="email"
                  label="อีเมลเจ้าหน้าที่ใหม่"
                  description="บัญชีจะยังไม่เห็นข้อมูลจนกว่าจะได้รับสิทธิ์"
                  required
                />
              )}
              {cmd.action === "request" && eligible && (
                <Proposal staff={staff} cohort={cohort} sessions={sessions} />
              )}
              {cmd.account && (
                <Alert color="red">
                  {cmd.account.contact} จะออกจากระบบทุกเครื่องและเสียสิทธิ์ทุกบทบาท
                </Alert>
              )}
              {grant && (
                <div>
                  <Text fw={600}>{grant.administrator.contact}</Text>
                  <Text>{scope(grant)}</Text>
                  <Text>{grant.reason}</Text>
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
            </Stack>
          </form>
        )}
      </Modal>
    </Stack>
  );
}
