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

type Staff = { contact: string };
type Cohort = { id: string; number: number; label: string };
type Person = {
  id: string;
  name: string;
  contact: string;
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
  name: string;
  subject: string;
  description: string;
  reference: string;
  status: "received" | "in_progress" | "resolved";
};
type Detail = Cohort & {
  members: Person[];
  sessions: Meeting[];
  requests: Ticket[];
};
const labels = {
  approved: "อนุมัติแล้ว",
  pending: "รออนุมัติ",
  suspended: "ระงับแล้ว",
  received: "เรื่องใหม่",
  in_progress: "กำลังดูแล",
  resolved: "เรียบร้อย",
};
const dates = new Intl.DateTimeFormat("th-TH", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Bangkok",
});
function message(error: unknown) {
  if (error instanceof PortalApiError) {
    switch (error.status) {
      case 401:
        return "รหัสไม่ถูกต้องหรือหมดอายุ กรุณาลองใหม่";
      case 403:
        return "บัญชีนี้ไม่มีสิทธิ์เจ้าหน้าที่";
      case 409:
        return "เลขรุ่นหรือข้อมูลสมาชิกซ้ำ หรือสถานะเปลี่ยนแล้ว โปรดตรวจสอบอีกครั้ง";
      case 422:
        return "ตรวจสอบข้อมูล อีเมลหรือเบอร์โทร และเวลาเริ่มและสิ้นสุดอีกครั้ง";
      case 429:
        return "โปรดรอ 30 วินาทีก่อนขอรหัสใหม่";
    }
  }
  return "ติดต่อระบบไม่ได้ กรุณาลองอีกครั้ง";
}
function submit<T>(path: string, body: unknown, method = "POST") {
  return apiRequest<T>("/admin" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}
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
      <Text c="dimmed" size="sm">
        ระบบจะบันทึกเป็นฉบับร่าง ให้กดเผยแพร่เมื่อพร้อม
      </Text>
    </>
  );
}

function Console({ staff }: { staff: Staff }) {
  const cache = useQueryClient();
  const [choice, select] = useState("");
  const [editor, edit] = useState<Editor>();
  const [search, filter] = useState("");
  const [suspend, confirm] = useState<Person>();
  const cohorts = useQuery({
    queryKey: ["cohorts"],
    queryFn: ({ signal }) => apiRequest<Cohort[]>("/admin/cohorts", { signal }),
  });
  const id = choice || cohorts.data?.[0]?.id;
  const path = "/cohorts/" + id;
  const detail = useQuery({
    queryKey: ["cohorts", id],
    queryFn: ({ signal }) => apiRequest<Detail>("/admin" + path, { signal }),
    enabled: !!id,
  });
  const data = detail.data;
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
      await cache.invalidateQueries({ queryKey: ["cohorts"] });
    },
  });
  function show(editor?: Editor, person?: Person) {
    write.reset();
    edit(editor);
    confirm(person);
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
      cache.removeQueries({ queryKey: ["cohorts"] });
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
      cache.removeQueries({ queryKey: ["cohorts"] });
    }
  }, [cache, error]);
  const warning = error ? (
    <Alert color="red" role="alert">
      {message(error)}
    </Alert>
  ) : null;
  return (
    <div lang="th" className="min-h-dvh bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <Container size="md" py="md">
          <Group justify="space-between">
            <Group>
              <img src={logo} alt="C2T" width={70} />
              <Text fw={600}>ทีมหลักสูตร</Text>
            </Group>
            <Group gap="xs">
              <Text size="sm" c="dimmed">
                {staff.contact}
              </Text>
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
        </Container>
      </header>
      <Container size="md" py="xl" component="main">
        <Stack gap="lg">
          <Group justify="space-between">
            <Title order={1} size="h2">
              จัดการรุ่นเรียน
            </Title>
            <Button
              variant="default"
              leftSection={<Plus size={18} />}
              onClick={() => show("cohort")}
            >
              สร้างรุ่น
            </Button>
          </Group>
          <Group gap="sm" wrap="nowrap">
            <NativeSelect
              flex={1}
              size="md"
              style={{ minWidth: 0 }}
              aria-label="รุ่นเรียน"
              value={id ?? ""}
              data={(cohorts.data ?? []).map((c) => ({
                value: c.id,
                label: "รุ่น " + c.number + " · " + c.label,
              }))}
              onChange={(e) => {
                select(e.target.value);
                filter("");
                write.reset();
              }}
              disabled={!id || write.isPending}
            />
            <Button
              variant="light"
              aria-label="โหลดข้อมูลใหม่"
              onClick={() =>
                void cache.invalidateQueries({ queryKey: ["cohorts"] })
              }
            >
              <RefreshCw size={18} />
            </Button>
          </Group>
          {!editor && !suspend && warning}
          {(cohorts.isLoading || detail.isLoading) && <Loader />}
          {cohorts.data?.length === 0 && (
            <Text>เริ่มจากสร้างรุ่นเรียน แล้วเพิ่มรายชื่อสมาชิก</Text>
          )}
          {data && (
            <Paper p="md" shadow="xs">
              <Tabs defaultValue="members">
                <Tabs.List grow style={{ flexWrap: "nowrap" }}>
                  <Tabs.Tab value="members" px={4} fz="sm" mih={44}>
                    สมาชิก ({data.members.length})
                  </Tabs.Tab>
                  <Tabs.Tab value="sessions" px={4} fz="sm" mih={44}>
                    ตารางเรียน
                  </Tabs.Tab>
                  <Tabs.Tab value="tickets" px={4} fz="sm" mih={44}>
                    คำขอ (
                    {
                      data.requests.filter((r) => r.status !== "resolved")
                        .length
                    }
                    )
                  </Tabs.Tab>
                </Tabs.List>
                <Tabs.Panel value="members" pt="lg">
                  <Stack>
                    <Group justify="space-between">
                      <TextInput
                        size="md"
                        flex={1}
                        miw={180}
                        aria-label="ค้นหาสมาชิก"
                        placeholder="ค้นหาชื่อ อีเมล เบอร์โทร หรือรหัส"
                        value={search}
                        onChange={(e) => filter(e.target.value)}
                      />
                      <Button
                        leftSection={<Plus size={18} />}
                        onClick={() => show("member")}
                      >
                        เพิ่มสมาชิก
                      </Button>
                    </Group>
                    {rows?.length === 0 && (
                      <Text py="xl" ta="center" c="dimmed">
                        {search ? "ไม่พบสมาชิก" : "รุ่นนี้ยังไม่มีสมาชิก"}
                      </Text>
                    )}
                    {rows?.map((p) => (
                      <Stack gap="md" key={p.id}>
                        <Divider />
                        <Group justify="space-between">
                          <Stack gap={3} style={{ overflowWrap: "anywhere" }}>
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
                            <Text size="sm" c="dimmed">
                              {p.contact}
                              {p.studentId && " · " + p.studentId}
                            </Text>
                          </Stack>
                          {p.status === "approved" ? (
                            <Button
                              color="red"
                              variant="subtle"
                              disabled={write.isPending}
                              onClick={() => show(undefined, p)}
                            >
                              ระงับสิทธิ์
                            </Button>
                          ) : (
                            <Button
                              variant="light"
                              disabled={write.isPending}
                              onClick={() =>
                                patch("/members/" + p.id, {
                                  status: "approved",
                                })
                              }
                            >
                              {p.status === "pending" ? "อนุมัติ" : "คืนสิทธิ์"}
                            </Button>
                          )}
                        </Group>
                      </Stack>
                    ))}
                  </Stack>
                </Tabs.Panel>
                <Tabs.Panel value="sessions" pt="lg">
                  <Stack>
                    <Group justify="space-between">
                      <Text c="dimmed">เวลากรุงเทพฯ</Text>
                      <Button
                        leftSection={<Plus size={18} />}
                        onClick={() => show("session")}
                      >
                        เพิ่มนัดหมาย
                      </Button>
                    </Group>
                    {data.sessions.length === 0 && (
                      <Text c="dimmed" ta="center" py="xl">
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
                          <Button
                            variant="light"
                            disabled={write.isPending}
                            onClick={() =>
                              patch("/sessions/" + m.id, {
                                published: !m.publishedAt,
                              })
                            }
                          >
                            {m.publishedAt ? "หยุดเผยแพร่" : "เผยแพร่"}
                          </Button>
                        </Group>
                      </Stack>
                    ))}
                  </Stack>
                </Tabs.Panel>
                <Tabs.Panel value="tickets" pt="lg">
                  <Stack>
                    {!data.requests.length && (
                      <Text c="dimmed" py="xl" ta="center">
                        ยังไม่มีคำขอช่วยเหลือ
                      </Text>
                    )}
                    {data.requests.map((r) => (
                      <Stack
                        key={r.id}
                        gap="xs"
                        style={{ overflowWrap: "anywhere" }}
                      >
                        <Text fw={600}>{r.subject}</Text>
                        <Text size="sm" c="dimmed">
                          {r.name} · {r.reference}
                        </Text>
                        <Text style={{ whiteSpace: "pre-wrap" }}>
                          {r.description}
                        </Text>
                        <Group justify="space-between">
                          <Badge variant="light">{labels[r.status]}</Badge>
                          {r.status !== "resolved" && (
                            <Button
                              disabled={write.isPending}
                              variant="light"
                              onClick={() =>
                                patch("/requests/" + r.id, {
                                  status:
                                    r.status === "received"
                                      ? "in_progress"
                                      : "resolved",
                                })
                              }
                            >
                              {r.status === "received" ? "รับเรื่อง" : "ปิดเรื่อง"}
                            </Button>
                          )}
                        </Group>
                        <Divider />
                      </Stack>
                    ))}
                  </Stack>
                </Tabs.Panel>
              </Tabs>
            </Paper>
          )}
        </Stack>
      </Container>
      <Modal
        opened={!!editor || !!suspend}
        onClose={() => show()}
        closeOnClickOutside={false}
        title={editor ? titles[editor] : "ระงับสิทธิ์สมาชิก"}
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
        {suspend && (
          <Stack>
            <Text>{suspend.name} จะถูกออกจากระบบของรุ่นนี้ทันที</Text>
            {warning}
            <Button
              color="red"
              loading={write.isPending}
              onClick={() =>
                patch("/members/" + suspend.id, { status: "suspended" })
              }
            >
              ยืนยันระงับสิทธิ์
            </Button>
          </Stack>
        )}
      </Modal>
    </div>
  );
}

function StaffSession() {
  const result = useQuery({
    queryKey: ["staff"],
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
  return result.data ? <Console staff={result.data} /> : <StaffLogin />;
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
