import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Badge,
  Button,
  Container,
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
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Plus, RefreshCw } from "lucide-react";
import { apiRequest, PortalApiError } from "@/api/portal";
import logo from "@/assets/brand/c2t-wordmark.svg";

import { DevRolePicker } from "./DevRolePicker";
import { StaffPermissions } from "./StaffPermissions";
import {
  names,
  dates,
  message,
  submit,
  type Role,
  type Staff,
  type Cohort,
} from "./staffApi";
type Person = {
  id: string;
  name: string;
  contact?: string;
  team?: string;
  rmGrantId?: string | null;
  studentId: string | null;
  status: "approved" | "pending" | "suspended";
};
type Meeting = {
  id: string;
  title: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  publishedAt: string | null;
};
type Ticket = {
  id: string;
  name?: string;
  subject?: string;
  description?: string;
  category: string;
  language: string;
  createdAt: string;
  canAssign: boolean;
  canTake: boolean;
  reference: string;
  status: "received" | "in_progress" | "resolved";
};
type Detail = Cohort & {
  members: Person[];
  sessions: Meeting[];
  requests: Ticket[];
  roles: Role[];
  rmOptions: { id: string; team: string; administrator: { contact: string } }[];
  summary?: { learners: number; classes: number; open: number };
  reviews: {
    id: string;
    kind: "suspend" | "restore" | "unpublish";
    entityId: string;
    reason: string;
    state: string;
    canReview: boolean;
    canApply: boolean;
  }[];
};
const labels = {
  approved: "อนุมัติแล้ว",
  pending: "รออนุมัติ",
  suspended: "ระงับแล้ว",
  received: "เรื่องใหม่",
  in_progress: "กำลังดูแล",
  resolved: "เรียบร้อย",
};
function StaffLogin() {
  const cache = useQueryClient();
  const [contact, setContact] = useState("admin@c2t.test");
  const [testCode, setTestCode] = useState("");
  const [code, setCode] = useState("");
  const login = useMutation({
    mutationFn: async () => {
      if (!testCode) {
        const result = await submit<{ localCode: string }>(
          "/auth/otp/request",
          { contact },
        );
        setTestCode(result.localCode);
        return;
      }
      const staff = await submit<Staff>("/auth/otp/verify", { contact, code });
      cache.setQueryData(["staff"], staff);
    },
  });
  return (
    <Container size={440} py="12vh" lang="th">
      <Paper
        p="xl"
        shadow="xs"
        component="form"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          if (!login.isPending) login.mutate();
        }}
      >
        <Stack gap="lg">
          <img src={logo} width={80} alt="C2T" />
          <Title order={1} size="h2">
            เข้าสู่ระบบเจ้าหน้าที่
          </Title>
          {!testCode && <DevRolePicker disabled={login.isPending} />}
          <TextInput
            label="อีเมลเจ้าหน้าที่"
            type="email"
            autoComplete="username"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
            readOnly={!!testCode}
            size="md"
          />
          {testCode && (
            <>
              <TextInput
                size="md"
                label="รหัสยืนยัน 6 หลัก"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                pattern="[0-9]{6}"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
              />
              <Button
                type="button"
                variant="light"
                onClick={() => setCode(testCode)}
              >
                กรอกรหัสทดสอบ
              </Button>
            </>
          )}
          {login.isError && <Alert color="red">{message(login.error)}</Alert>}
          <Button type="submit" loading={login.isPending}>
            {testCode ? "เข้าสู่ระบบ" : "ขอรหัสยืนยัน"}
          </Button>
          {testCode && (
            <Button
              type="button"
              variant="subtle"
              onClick={() => {
                setCode("");
                setTestCode("");
                login.reset();
              }}
            >
              เปลี่ยนอีเมลหรือขอรหัสใหม่
            </Button>
          )}
          <Text c="gray.7" size="sm">
            ทดสอบในเครื่องเท่านั้น ระบบจะไม่ส่งอีเมล
          </Text>
        </Stack>
      </Paper>
    </Container>
  );
}
type Editor = "cohort" | "member" | "session";
const titles = { cohort: "สร้างรุ่น", member: "เพิ่มสมาชิก", session: "เพิ่มนัดหมาย" };
function EditorFields({ editor }: { editor: Editor }) {
  if (editor === "cohort")
    return (
      <>
        <TextInput
          type="number"
          label="เลขรุ่น"
          name="number"
          min={1}
          max={999}
          required
        />
        <TextInput name="label" label="ชื่อรุ่น" maxLength={150} required />
      </>
    );
  if (editor === "member")
    return (
      <>
        <TextInput name="name" label="ชื่อที่ลงทะเบียน" maxLength={100} required />
        <TextInput name="contact" label="อีเมลหรือเบอร์โทร" required />
        <NativeSelect
          name="status"
          label="สิทธิ์เข้าใช้"
          data={[
            { value: "pending", label: "รออนุมัติ" },
            { value: "approved", label: "อนุมัติทันที" },
          ]}
        />
      </>
    );
  return (
    <>
      <TextInput label="ชื่อนัดหมาย" name="title" maxLength={150} required />
      <TextInput label="สถานที่" name="venue" required maxLength={150} />
      <TextInput
        label="เริ่ม (เวลากรุงเทพฯ)"
        name="startsAt"
        type="datetime-local"
        required
      />
      <TextInput
        label="สิ้นสุด (เวลากรุงเทพฯ)"
        name="endsAt"
        type="datetime-local"
        required
      />
      <Textarea name="description" label="รายละเอียด" maxLength={2000} />
      <Text c="gray.7" size="sm">
        ระบบจะบันทึกเป็นฉบับร่าง ให้กดเผยแพร่เมื่อพร้อม
      </Text>
    </>
  );
}

type Dialog = {
  title: string;
  target: string;
  path: string;
  body: Record<string, string>;
  answer?: boolean;
  request?: boolean;
};
const kinds = { suspend: "ระงับสิทธิ์", restore: "คืนสิทธิ์", unpublish: "หยุดเผยแพร่" };
const categories: Record<string, string> = {
  membership: "สมาชิก",
  programme: "หลักสูตร",
  account: "บัญชี",
  other: "ทั่วไป",
};
function Console({ staff }: { staff: Staff }) {
  const cache = useQueryClient();
  const [choice, select] = useState("");
  const [editor, edit] = useState<Editor>();
  const [search, filter] = useState("");
  const [dialog, confirm] = useState<Dialog>();
  const [notice, notify] = useState("");
  const [access, switchArea] = useState(false);
  const canManage = staff.grants.some((g) =>
    ["D", "P", "H", "S"].includes(g.role),
  );
  const systemOnly =
    staff.grants.length > 0 && staff.grants.every((g) => g.role === "S");
  const permissions = systemOnly || (access && canManage);
  const cohorts = useQuery({
    queryKey: ["cohorts", staff.id],
    queryFn: ({ signal }) => apiRequest<Cohort[]>("/admin/cohorts", { signal }),
    refetchInterval: 30000,
  });
  const usable =
    cohorts.data?.filter((c) =>
      staff.grants.some((g) => g.cohortId === c.id),
    ) ?? [];
  const cohort = usable.find((c) => c.id === choice) ?? usable[0];
  const id = cohort?.id;
  const path = "/cohorts/" + id;
  const detail = useQuery({
    queryKey: ["cohorts", staff.id, id, staff.grants.map((g) => g.id).sort()],
    queryFn: ({ signal }) => apiRequest<Detail>("/admin" + path, { signal }),
    enabled: !!id,
    refetchInterval: 20000,
    gcTime: 0,
  });
  const data = detail.isError || cohorts.isError ? undefined : detail.data;
  const has = (...roles: Role[]) => data?.roles.some((r) => roles.includes(r));
  const ops = has("P");
  const tickets = has("C", "R", "H");
  const roster = has("P", "D", "R", "H");
  const reviews = has("P", "D");
  const showSchedule = has("P", "D", "H", "C", "R", "E");
  const write = useMutation({
    mutationFn: ({
      to,
      body,
      method,
    }: {
      to: string;
      body: unknown;
      method?: "PATCH";
    }) => submit<{ id: string }>(to, body, method),
    onSuccess: async (result, vars) => {
      if (vars.to === "/cohorts") {
        select(result.id);
        filter("");
      }
      if (vars.to.endsWith("/members")) filter("");
      edit(undefined);
      confirm(undefined);
      notify(
        vars.to.endsWith("/reviews")
          ? "ส่งคำขอให้ผู้อำนวยการพิจารณาแล้ว"
          : "บันทึกเรียบร้อยแล้ว",
      );
      await cache.invalidateQueries();
    },
    onError: () => void cache.invalidateQueries(),
  });
  function show(editor?: Editor, modal?: Dialog) {
    write.reset();
    notify("");
    edit(editor);
    confirm(modal);
  }
  function review(kind: keyof typeof kinds, entityId: string, target: string) {
    show(undefined, {
      title: "ขอ" + kinds[kind],
      target,
      path: "/reviews",
      body: { kind, entityId },
      request: true,
    });
  }
  function patch(to: string, body: unknown) {
    write.mutate({ to: path + to, body, method: "PATCH" });
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (write.isPending || !editor) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    if (editor === "cohort")
      write.mutate({
        to: "/cohorts",
        body: { ...values, number: Number(values.number) },
      });
    else if (editor === "member")
      write.mutate({ to: path + "/members", body: values });
    else
      write.mutate({
        to: path + "/sessions",
        body: {
          ...values,
          startsAt: values.startsAt + ":00+07:00",
          endsAt: values.endsAt + ":00+07:00",
        },
      });
  }
  const logout = useMutation({
    mutationFn: () => apiRequest<void>("/admin/session", { method: "DELETE" }),
    onSuccess: () => {
      cache.setQueryData(["staff"], null);
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "staff" });
      cache.getMutationCache().clear();
    },
  });
  const rows = data?.members.filter((p) =>
    (p.name + " " + p.contact + " " + (p.studentId ?? ""))
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  const error = write.error || cohorts.error || detail.error || logout.error;
  useEffect(() => {
    if (error instanceof PortalApiError && error.status === 401) {
      cache.setQueryData(["staff"], null);
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "staff" });
    }
  }, [cache, error]);

  const warning = error ? <Alert color="red">{message(error)}</Alert> : null;
  const tab =
    tickets && !ops
      ? "tickets"
      : has("D") && !ops && data?.reviews.length
        ? "reviews"
        : roster
          ? "members"
          : showSchedule
            ? "sessions"
            : "summary";
  return (
    <div
      lang="th"
      className="min-h-dvh bg-slate-50 text-slate-900"
      style={{ overflowWrap: "anywhere" }}
    >
      <header className="bg-white border-b border-slate-200">
        <Container size="md" py="md">
          <Group justify="space-between" gap="xs">
            <Group gap="sm">
              <img src={logo} alt="C2T" width={64} />
              <Text fw={600} visibleFrom="xs">
                ทีมหลักสูตร
              </Text>
            </Group>
            <DevRolePicker
              staff={staff}
              disabled={logout.isPending || write.isPending}
            />
            <Group gap="xs">
              <Text size="sm">{staff.contact}</Text>
              <Button
                variant="subtle"
                size="sm"
                loading={logout.isPending}
                onClick={() => logout.mutate()}
              >
                ออกจากระบบ
              </Button>
            </Group>
          </Group>
          {canManage && !systemOnly && (
            <Group mt="md" gap={6}>
              <Button
                flex="1 0 auto"
                variant={!permissions ? "filled" : "light"}
                onClick={() => switchArea(false)}
              >
                งานประจำรุ่น
              </Button>
              <Button
                flex="1 0 auto"
                variant={permissions ? "filled" : "light"}
                onClick={() => switchArea(true)}
              >
                ทีมงานและสิทธิ์
              </Button>
            </Group>
          )}
        </Container>
      </header>
      <Container component="main" size="md" py="lg">
        <Stack gap="md">
          {!editor && !dialog && warning}
          {cohorts.isLoading && <Loader />}
          {staff.grants.length === 0 && (
            <Alert title="ยังไม่มีสิทธิ์ที่ใช้งานได้">
              ติดต่อผู้ดูแลเพื่อขอบทบาทและรุ่นที่รับผิดชอบ แล้วโหลดข้อมูลอีกครั้ง{" "}
              <Button
                mt="sm"
                variant="light"
                onClick={() => void cache.invalidateQueries()}
              >
                โหลดข้อมูลใหม่
              </Button>
            </Alert>
          )}
          {!systemOnly && !!id && (
            <>
              <Group wrap="nowrap" gap="xs">
                <NativeSelect
                  flex={1}
                  size="md"
                  miw={0}
                  aria-label="รุ่นเรียน"
                  value={id}
                  data={usable.map((c) => ({
                    value: c.id,
                    label: "รุ่น " + c.number + " · " + c.label,
                  }))}
                  onChange={(e) => {
                    select(e.target.value);
                    filter("");
                    show();
                  }}
                  disabled={write.isPending}
                />
                <Button
                  variant="light"
                  aria-label="โหลดข้อมูลใหม่"
                  loading={detail.isFetching}
                  onClick={() => void cache.invalidateQueries()}
                >
                  <RefreshCw size={18} />
                </Button>
              </Group>
              <Group gap={6} justify="space-between">
                <Text size="sm" c="gray.7">
                  {(data?.roles ?? []).map((r) => names[r]).join(" · ")}
                </Text>
                {!permissions && has("D") && (
                  <Button
                    variant="default"
                    leftSection={<Plus size={16} />}
                    onClick={() => show("cohort")}
                  >
                    สร้างรุ่น
                  </Button>
                )}
              </Group>
            </>
          )}
          {permissions ? (
            <StaffPermissions
              key={id}
              staff={staff}
              cohort={cohort}
              sessions={data?.sessions ?? []}
            />
          ) : (
            <>
              {notice && (
                <Alert
                  role="status"
                  color="teal"
                  withCloseButton
                  onClose={() => notify("")}
                >
                  {notice}
                </Alert>
              )}
              {detail.isLoading && <Loader />}
              {data && (
                <Paper p="md" radius="md" shadow="xs">
                  <Tabs
                    defaultValue={tab}
                    key={id + data.roles.join()}
                    keepMounted={false}
                  >
                    <Tabs.List grow>
                      {data.summary && (
                        <Tabs.Tab px={5} mih={44} value="summary">
                          ภาพรวม
                        </Tabs.Tab>
                      )}
                      {roster && (
                        <Tabs.Tab px={5} mih={44} value="members">
                          สมาชิก ({data.members.length})
                        </Tabs.Tab>
                      )}
                      {showSchedule && (
                        <Tabs.Tab px={5} mih={44} value="sessions">
                          {has("E") && !roster
                            ? "คาบที่ได้รับมอบหมาย"
                            : "ตารางเรียน"}
                        </Tabs.Tab>
                      )}
                      {tickets && (
                        <Tabs.Tab px={5} mih={44} value="tickets">
                          คำขอ ({data.requests.length})
                        </Tabs.Tab>
                      )}
                      {reviews && (
                        <Tabs.Tab px={5} mih={44} value="reviews">
                          รอพิจารณา ({data.reviews.length})
                        </Tabs.Tab>
                      )}
                    </Tabs.List>
                    {data.summary && (
                      <Tabs.Panel value="summary" pt="lg">
                        <Stack>
                          <Group justify="space-between">
                            <Text>สมาชิกที่ลงทะเบียน</Text>
                            <Title order={3}>{data.summary.learners}</Title>
                          </Group>
                          <Group justify="space-between">
                            <Text>นัดที่เผยแพร่</Text>
                            <Title order={3}>{data.summary.classes}</Title>
                          </Group>
                          <Group justify="space-between">
                            <Text>คำขอที่ยังไม่ปิด</Text>
                            <Title order={3}>{data.summary.open}</Title>
                          </Group>
                        </Stack>
                      </Tabs.Panel>
                    )}
                    <Tabs.Panel value="members" pt="lg">
                      <Stack>
                        <Group justify="space-between">
                          <TextInput
                            size="md"
                            flex={1}
                            miw={180}
                            aria-label="ค้นหาสมาชิก"
                            placeholder={
                              has("P", "R")
                                ? "ค้นหาชื่อ อีเมล เบอร์โทร หรือรหัส"
                                : "ค้นหาชื่อหรือรหัส"
                            }
                            value={search}
                            onChange={(e) => filter(e.target.value)}
                          />
                          {ops && (
                            <Button
                              leftSection={<Plus size={18} />}
                              onClick={() => show("member")}
                            >
                              เพิ่มสมาชิก
                            </Button>
                          )}
                        </Group>
                        {rows?.length === 0 && (
                          <Text py="xl" ta="center" c="gray.7">
                            {search ? "ไม่พบสมาชิก" : "รุ่นนี้ยังไม่มีสมาชิก"}
                          </Text>
                        )}
                        {rows?.map((p) => (
                          <Stack gap="md" key={p.id}>
                            <Divider />
                            <Group justify="space-between">
                              <Stack
                                gap={3}
                                style={{ overflowWrap: "anywhere" }}
                              >
                                <Group gap="sm">
                                  <Text fw={600}>{p.name}</Text>
                                  <Badge
                                    color={
                                      p.status === "approved"
                                        ? "teal"
                                        : p.status === "pending"
                                          ? "orange"
                                          : "red"
                                    }
                                    variant="light"
                                  >
                                    {labels[p.status]}
                                  </Badge>
                                </Group>
                                <Text size="sm" c="gray.7">
                                  {p.contact}
                                  {p.studentId &&
                                    (p.contact ? " · " : "") + p.studentId}
                                </Text>
                              </Stack>

                              {p.team && (
                                <NativeSelect
                                  label="RM ประจำตัว"
                                  value={p.rmGrantId ?? ""}
                                  data={[
                                    { value: "", label: "ยังไม่มี RM" },
                                    ...data.rmOptions
                                      .filter((r) => r.team === p.team)
                                      .map((r) => ({
                                        value: r.id,
                                        label: r.administrator.contact,
                                      })),
                                  ]}
                                  disabled={write.isPending}
                                  onChange={(e) =>
                                    patch("/members/" + p.id + "/rm", {
                                      grantId: e.target.value || null,
                                    })
                                  }
                                />
                              )}
                              {ops &&
                                (data.reviews.some(
                                  (r) => r.entityId === p.id,
                                ) ? (
                                  <Text c="gray.7">มีคำขอแล้ว</Text>
                                ) : p.status === "pending" ? (
                                  <Button
                                    disabled={write.isPending}
                                    onClick={() =>
                                      patch("/members/" + p.id, {
                                        status: "approved",
                                      })
                                    }
                                  >
                                    อนุมัติ
                                  </Button>
                                ) : (
                                  <Button
                                    variant="subtle"
                                    color={
                                      p.status === "approved"
                                        ? "red"
                                        : undefined
                                    }
                                    onClick={() =>
                                      review(
                                        p.status === "approved"
                                          ? "suspend"
                                          : "restore",
                                        p.id,
                                        p.name,
                                      )
                                    }
                                  >
                                    {p.status === "approved"
                                      ? "ขอระงับสิทธิ์"
                                      : "ขอคืนสิทธิ์"}
                                  </Button>
                                ))}
                            </Group>
                          </Stack>
                        ))}
                      </Stack>
                    </Tabs.Panel>
                    <Tabs.Panel value="sessions" pt="lg">
                      <Stack>
                        <Group justify="space-between">
                          <Text c="gray.7">เวลากรุงเทพฯ</Text>
                          {ops && (
                            <Button
                              leftSection={<Plus size={18} />}
                              onClick={() => show("session")}
                            >
                              เพิ่มนัดหมาย
                            </Button>
                          )}
                        </Group>
                        {data.sessions.length === 0 && (
                          <Text c="gray.7" ta="center" py="xl">
                            ยังไม่มีนัดหมาย
                          </Text>
                        )}
                        {data.sessions.map((m) => (
                          <Stack gap="md" key={m.id}>
                            <Divider />
                            <Group justify="space-between">
                              <Stack gap={4}>
                                <Text fw={600}>{m.title}</Text>
                                <Text c="gray.7" size="sm">
                                  {dates.formatRange(
                                    new Date(m.startsAt),
                                    new Date(m.endsAt),
                                  )}{" "}
                                  · {m.venue}
                                </Text>
                                <Text
                                  size="sm"
                                  c={m.publishedAt ? "teal.9" : "orange.9"}
                                >
                                  {m.publishedAt ? "เผยแพร่แล้ว" : "ฉบับร่าง"}
                                </Text>
                              </Stack>

                              {ops &&
                                (data.reviews.some(
                                  (r) => r.entityId === m.id,
                                ) ? (
                                  <Text>รอพิจารณา</Text>
                                ) : (
                                  <Button
                                    variant="light"
                                    disabled={write.isPending}
                                    onClick={() =>
                                      m.publishedAt
                                        ? review("unpublish", m.id, m.title)
                                        : patch("/sessions/" + m.id, {
                                            published: true,
                                          })
                                    }
                                  >
                                    {m.publishedAt ? "ขอหยุดเผยแพร่" : "เผยแพร่"}
                                  </Button>
                                ))}
                            </Group>
                          </Stack>
                        ))}
                      </Stack>
                    </Tabs.Panel>
                    <Tabs.Panel value="tickets" pt="lg">
                      <Stack>
                        {data.requests.length === 0 ? (
                          <Text py="lg" ta="center" c="gray.7">
                            ไม่มีคำขอที่ต้องดูแล
                          </Text>
                        ) : (
                          <Text size="sm" c="gray.7">
                            เปิดอ่านรายละเอียดได้เมื่อเป็นผู้รับผิดชอบเรื่องนั้น
                          </Text>
                        )}
                        {data.requests.map((t) => (
                          <Stack gap={6} key={t.id}>
                            <Divider mb={8} />
                            <Group gap="xs">
                              <Text fw={600}>{t.reference}</Text>
                              <Badge variant="light">{labels[t.status]}</Badge>
                            </Group>
                            <Text size="sm" c="gray.7">
                              {categories[t.category]} ·{" "}
                              {t.language.toUpperCase()} ·{" "}
                              {dates.format(new Date(t.createdAt))}
                            </Text>
                            {t.subject && (
                              <>
                                <Text fw={600}>
                                  {t.subject} · {t.name}
                                </Text>
                                <Text style={{ whiteSpace: "pre-wrap" }}>
                                  {t.description}
                                </Text>
                              </>
                            )}
                            <Group gap="xs" mt={6}>
                              {t.status === "received" && (
                                <Button
                                  disabled={write.isPending}
                                  onClick={() =>
                                    patch("/requests/" + t.id, {
                                      status: "in_progress",
                                    })
                                  }
                                >
                                  รับเรื่อง
                                </Button>
                              )}
                              {t.subject && (
                                <Button
                                  onClick={() =>
                                    show(undefined, {
                                      title: "ตอบและปิดเรื่อง",
                                      target: t.subject!,
                                      path: "/requests/" + t.id,
                                      body: { status: "resolved" },
                                      answer: true,
                                    })
                                  }
                                >
                                  ตอบและปิดเรื่อง
                                </Button>
                              )}
                              {t.canTake && (
                                <Button
                                  variant="light"
                                  onClick={() =>
                                    show(undefined, {
                                      title: "รับช่วง",
                                      target: t.reference,
                                      path: "/requests/" + t.id,
                                      body: {
                                        status: "transfer",
                                        target: "self",
                                      },
                                    })
                                  }
                                >
                                  รับช่วง
                                </Button>
                              )}
                              {t.canAssign && (
                                <Button
                                  variant="light"
                                  onClick={() =>
                                    show(undefined, {
                                      title: "ส่งให้ RM ประจำตัว",
                                      target: t.reference,
                                      path: "/requests/" + t.id,
                                      body: {
                                        status: "transfer",
                                        target: "rm",
                                      },
                                    })
                                  }
                                >
                                  ส่งให้ RM ประจำตัว
                                </Button>
                              )}
                            </Group>
                          </Stack>
                        ))}
                      </Stack>
                    </Tabs.Panel>
                    <Tabs.Panel value="reviews" pt="lg">
                      <Stack>
                        {data.reviews.length === 0 && (
                          <Text py="lg" ta="center" c="gray.7">
                            ไม่มีคำขอรอพิจารณา
                          </Text>
                        )}
                        {data.reviews.map((r) => (
                          <Stack gap={6} key={r.id}>
                            <Text fw={600}>
                              {kinds[r.kind]} ·{" "}
                              {data.members.find((p) => p.id === r.entityId)
                                ?.name ??
                                data.sessions.find((m) => m.id === r.entityId)
                                  ?.title}
                            </Text>
                            <Text>{r.reason}</Text>
                            <Text c="gray.7" size="sm">
                              {r.state === "requested"
                                ? "รอผู้อำนวยการพิจารณา"
                                : "อนุมัติแล้ว รอเจ้าหน้าที่หลักสูตรดำเนินการ"}
                            </Text>
                            <Group gap="xs">
                              {r.canReview && (
                                <>
                                  <Button
                                    disabled={write.isPending}
                                    onClick={() =>
                                      patch("/reviews/" + r.id, {
                                        decision: "approve",
                                      })
                                    }
                                  >
                                    {r.kind === "unpublish"
                                      ? "อนุมัติและหยุดเผยแพร่"
                                      : "อนุมัติคำขอ"}
                                  </Button>
                                  <Button
                                    variant="light"
                                    color="red"
                                    disabled={write.isPending}
                                    onClick={() =>
                                      patch("/reviews/" + r.id, {
                                        decision: "reject",
                                      })
                                    }
                                  >
                                    ไม่อนุมัติ
                                  </Button>
                                </>
                              )}
                              {r.canApply && (
                                <Button
                                  disabled={write.isPending}
                                  onClick={() =>
                                    patch("/reviews/" + r.id, {
                                      decision: "apply",
                                    })
                                  }
                                >
                                  ยืนยัน{kinds[r.kind]}
                                </Button>
                              )}
                            </Group>
                            <Divider my="xs" />
                          </Stack>
                        ))}
                      </Stack>
                    </Tabs.Panel>
                  </Tabs>
                </Paper>
              )}
            </>
          )}
        </Stack>
      </Container>
      <Modal
        opened={!!editor || !!dialog}
        title={editor ? titles[editor] : dialog?.title}
        centered
        onClose={() => !write.isPending && show()}
      >
        {editor && (
          <form onSubmit={save}>
            <Stack>
              <EditorFields editor={editor} />
              {warning}
              <Button type="submit" loading={write.isPending}>
                บันทึก
              </Button>
            </Stack>
          </form>
        )}
        {dialog && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const body = {
                ...dialog.body,
                ...Object.fromEntries(new FormData(e.currentTarget)),
              };
              if (dialog.request)
                write.mutate({ to: path + dialog.path, body });
              else patch(dialog.path, body);
            }}
          >
            <Stack>
              <Text fw={600}>{dialog.target}</Text>
              {dialog.answer && (
                <Textarea
                  name="answer"
                  label="คำตอบที่ผู้เรียนจะเห็น"
                  minRows={3}
                  maxLength={3000}
                  required
                />
              )}
              <Textarea
                label={dialog.answer ? "เหตุผลปิดเรื่องสำหรับทีม" : "เหตุผล"}
                name="reason"
                minLength={3}
                maxLength={300}
                required
              />
              {warning}
              <Button type="submit" loading={write.isPending}>
                {dialog.request ? "ส่งให้พิจารณา" : "ยืนยัน" + dialog.title}
              </Button>
            </Stack>
          </form>
        )}
      </Modal>
    </div>
  );
}
function StaffSession() {
  const result = useQuery<Staff | null>({
    queryKey: ["staff"],
    refetchInterval: (query) => {
      const staff = query.state.data;
      if (!staff) return false;
      const expiries = staff.grants.flatMap((g) =>
        g.endsAt ? [Date.parse(g.endsAt) - Date.now()] : [],
      );
      return Math.max(500, Math.min(15000, ...expiries));
    },
    queryFn: async ({ signal }) => {
      try {
        return await apiRequest<Staff>("/admin/session", { signal });
      } catch (error) {
        if (error instanceof PortalApiError && error.status === 401)
          return null;
        throw error;
      }
    },
  });
  if (result.isPending) return <Loader m="xl" />;
  if (result.isError)
    return (
      <Alert color="red">
        {message(result.error)}{" "}
        <Button onClick={() => void result.refetch()}>ลองใหม่</Button>
      </Alert>
    );
  return result.data ? (
    <Console
      key={
        result.data.id +
        "-" +
        result.data.grants
          .map((g) => g.id)
          .sort()
          .join(",")
      }
      staff={result.data}
    />
  ) : (
    <StaffLogin />
  );
}

export function ConnectedAdmin() {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: true },
          mutations: { retry: false },
        },
      }),
  );
  return (
    <QueryClientProvider client={client}>
      <StaffSession />
    </QueryClientProvider>
  );
}
