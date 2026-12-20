import { useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Checkbox,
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
  Text,
  Table,
  Pagination,
  Textarea,
  Title,
  TextInput,
} from "@mantine/core";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { Plus, Search } from "lucide-react";
import { useSearchParams } from "react-router";
import { menuPages, canSee, isAccess } from "./menuPolicy";
import { StaffShell, type MenuItem, type AccessPage } from "./StaffShell";
import { SessionDesk, Deals, Referral, type OperationData } from "./Operations";
import { apiRequest, PortalApiError } from "@c2t/api-client";
import logo from "@c2t/brand/c2t-wordmark.svg";

import { DevRolePicker } from "./DevRolePicker";
import { Rounds } from "./Rounds";
import { SupportInbox } from "./SupportInbox";
import { Overview, Reports } from "./WorkBoard";
import { Classroom } from "./Classroom";
import { useRecord, dateInput } from "./useRecord";
import { LearnerDrawer, ScheduleDesk } from "./Records";
import { StaffPermissions } from "./StaffPermissions";
import {
  destination,
  message,
  submit,
  type Role,
  type Staff,
  type Cohort,
} from "./staffApi";
import type { AccessStatus } from "@c2t/types";
type Person = {
  id: string;
  name: string;
  contact?: string;
  canContact: boolean;
  team?: string;
  rmGrantId?: string | null;
  openCases?: number;
  studentId: string | null;
  status: Exclude<AccessStatus, "not_invited">;
};
type Meeting = {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  venue: string;
  publishedAt: string | null;
};
type Ticket = {
  answer?: string;
  messages?: { id: string; author: string; text: string; createdAt: string }[];
  id: string;
  name?: string;
  subject?: string;
  description?: string;
  category: string;
  language: string;
  createdAt: string;
  canAssign: boolean;
  canTake: boolean;
  expectedOwner?: string;
  reference: string;
  status: "received" | "in_progress" | "resolved";
};
export type Detail = Cohort &
  OperationData & {
    referrals: {
      nextAt: string | null;
      id: string;
      enrollmentId: string;
      stage: string;
      owner: string | null;
    }[];
    members: Person[];
    sessions: Meeting[];
    requests: Ticket[];
    resolved: Ticket[];
    history: { id: string; action: string; occurredAt: string }[];
    roles: Role[];
    rmOptions: {
      id: string;
      team: string;
      administrator: { contact: string };
    }[];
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
  const [contact, setContact] = useState(
    import.meta.env.DEV ? "admin@c2t.test" : "",
  );
  const [testCode, setTestCode] = useState("");
  const [requested, setRequested] = useState(false);
  const [code, setCode] = useState("");
  const login = useMutation({
    mutationFn: async () => {
      if (!requested) {
        const result = await submit<{ localCode?: string }>(
          "/auth/otp/request",
          { contact },
        );
        if (import.meta.env.DEV) setTestCode(result.localCode ?? "");
        setRequested(true);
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
          {import.meta.env.DEV && !requested && (
            <DevRolePicker disabled={login.isPending} />
          )}
          <TextInput
            label="อีเมลเจ้าหน้าที่"
            type="email"
            autoComplete="username"
            value={contact}
            onChange={(e) => setContact(e.target.value)}
            required
            readOnly={requested}
            size="md"
          />
          {requested && (
            <>
              <Text size="sm">หากอีเมลนี้ใช้งานได้ โปรดตรวจสอบรหัสยืนยันในอีเมล</Text>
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
              {import.meta.env.DEV && testCode && (
                <Button
                  type="button"
                  variant="light"
                  onClick={() => setCode(testCode)}
                >
                  กรอกรหัสทดสอบ
                </Button>
              )}
            </>
          )}
          {login.isError && <Alert color="red">{message(login.error)}</Alert>}
          <Button type="submit" loading={login.isPending}>
            {requested ? "เข้าสู่ระบบ" : "ขอรหัสยืนยัน"}
          </Button>
          {requested && (
            <Button
              type="button"
              variant="subtle"
              onClick={() => {
                setCode("");
                setTestCode("");
                setRequested(false);
                login.reset();
              }}
            >
              เปลี่ยนอีเมลหรือขอรหัสใหม่
            </Button>
          )}
          {import.meta.env.DEV && testCode && (
            <Text c="gray.7" size="sm">
              ทดสอบในเครื่องเท่านั้น ระบบจะไม่ส่งอีเมล
            </Text>
          )}
        </Stack>
      </Paper>
    </Container>
  );
}
type Editor = "cohort" | "member" | "session";
const titles = { cohort: "สร้างรุ่น", member: "เพิ่มสมาชิก", session: "เพิ่มนัดหมาย" };
function EditorFields({ editor, draft }: { editor: Editor; draft?: Meeting }) {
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
      <TextInput
        label="ชื่อนัดหมาย"
        name="title"
        defaultValue={draft?.title}
        maxLength={150}
        required
      />
      <TextInput
        label="สถานที่"
        name="venue"
        defaultValue={draft?.venue}
        required
        maxLength={150}
      />
      <TextInput
        label="เริ่ม (เวลากรุงเทพฯ)"
        name="startsAt"
        defaultValue={draft ? dateInput(draft.startsAt) : undefined}
        type="datetime-local"
        required
      />
      <TextInput
        label="สิ้นสุด (เวลากรุงเทพฯ)"
        name="endsAt"
        defaultValue={draft ? dateInput(draft.endsAt) : undefined}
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

export type Dialog = {
  title: string;
  target: string;
  path: string;
  body: Record<string, string>;
  answer?: boolean;
  request?: boolean;
};
const kinds = { suspend: "ระงับสิทธิ์", restore: "คืนสิทธิ์", unpublish: "หยุดเผยแพร่" };
function Console({ staff }: { staff: Staff }) {
  const cache = useQueryClient();
  const [params, navigate] = useSearchParams();
  const choice = params.get("cohort");
  const requested = params.get("view");
  const [, record] = useRecord();
  const [draft, loadDraft] = useState<Meeting>();
  const [editor, edit] = useState<Editor>();
  const [search, filter] = useState("");
  const [memberStatus, chooseStatus] = useState(params.get("filter") ?? "");
  const [pageNumber, paginate] = useState(1);
  const [selectedMembers, setSelectedMembers] = useState<string[]>([]);
  const [bulkTarget, setBulkTarget] = useState("");
  const [bulkReview, setBulkReview] = useState(false);
  const [bulkSnapshot, setBulkSnapshot] = useState<Person[]>([]);
  const [dialog, confirm] = useState<Dialog>();
  const [notice, notify] = useState("");
  const [handoffs, setHandoffs] = useState<{
    cohort: string;
    refs: string[];
  }>();
  const viewKey = requested + "|" + params.get("filter");
  const [lastPage, setLastPage] = useState(viewKey);
  if (lastPage !== viewKey) {
    setLastPage(viewKey);
    chooseStatus(params.get("filter") ?? "");
    paginate(1);
    filter("");
    edit(undefined);
    confirm(undefined);
    notify("");
  }
  const system = staff.grants.some((g) => g.role === "S");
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
  const ops = has("P", "L");
  const work: MenuItem[] = [];
  const access: (MenuItem & { page: AccessPage })[] = [];
  const roles: Role[] = [
    ...(data?.roles ?? []),
    ...(system ? ["S" as const] : []),
  ];
  for (const page of menuPages) {
    if (!canSee(page, roles)) continue;
    if (isAccess(page)) {
      access.push({ page });
      continue;
    }
    if (!data) continue;
    const item: MenuItem = { page };
    if (page === "tickets") item.count = data.requests.length;
    if (page === "deals")
      item.count = data.deals.filter((d) => d.stage === "new").length;
    if (page === "reviews") item.count = data.reviews.length;
    if (page === "members" && has("R") && !has("L", "H", "D", "P"))
      item.label = "ผู้เรียนของฉัน";
    if (page === "sessions" && has("E") && !has("L", "P", "D", "R", "H", "C"))
      item.label = "คาบที่ได้รับมอบหมาย";
    work.push(item);
  }
  const defaultPage = has("P")
    ? "members"
    : has("R") && !has("L", "D", "H", "C")
      ? "calls"
      : has("C", "H") && !has("L")
        ? "tickets"
        : (work[0]?.page ?? access[0]?.page);
  const active =
    [...work, ...access].find((m) => m.page === requested)?.page ?? defaultPage;
  const permissions = access.find((item) => item.page === active)?.page;
  function select(cohort: string) {
    setSelectedMembers([]);
    if (active) navigate(destination(active, cohort));
  }
  const write = useMutation({
    mutationFn: ({
      to,
      body,
      method,
    }: {
      to: string;
      body: unknown;
      method?: "PATCH";
    }) => submit<{ id: string; handoffs?: string[] }>(to, body, method),
    onSuccess: async (result, vars) => {
      if (result.handoffs?.length && id)
        setHandoffs({ cohort: id, refs: result.handoffs });
      if (vars.to === "/cohorts") {
        await cache.invalidateQueries();
        navigate(destination("members", result.id));
        filter("");
      }
      if (vars.to.endsWith("/members")) {
        filter("");
        chooseStatus("");
        paginate(1);
      }
      edit(undefined);
      confirm(undefined);
      notify(
        vars.to.endsWith("/reviews")
          ? "ส่งคำขอให้ผู้อำนวยการพิจารณาแล้ว"
          : "บันทึกเรียบร้อยแล้ว",
      );
      await cache.invalidateQueries();
    },
    onError: (error) => {
      void cache.invalidateQueries();
      if (
        error instanceof PortalApiError &&
        error.status === 409 &&
        dialog?.body.status === "transfer"
      ) {
        confirm(undefined);
        write.reset();
        notify("สถานะเรื่องหรือผู้ดูแลเปลี่ยนแล้ว โปรดตรวจข้อมูลล่าสุดก่อนส่งต่ออีกครั้ง");
      }
    },
  });
  function show(editor?: Editor, modal?: Dialog) {
    write.reset();
    notify("");
    loadDraft(undefined);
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
    else {
      const changes = {
        ...values,
        startsAt: values.startsAt + ":00+07:00",
        endsAt: values.endsAt + ":00+07:00",
      };
      if (draft) {
        const { title, venue, description, startsAt, endsAt } = draft;
        patch("/sessions/" + draft.id + "/draft", {
          previous: { title, venue, description, startsAt, endsAt },
          changes,
        });
      } else write.mutate({ to: path + "/sessions", body: changes });
    }
  }
  const logout = useMutation({
    mutationFn: () => apiRequest<void>("/admin/session", { method: "DELETE" }),
    onSuccess: () => {
      navigate({}, { replace: true });
      cache.setQueryData(["staff"], null);
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "staff" });
      cache.getMutationCache().clear();
    },
  });
  const assignable = has("L", "H");
  const rows = data?.members.filter(
    (p) =>
      (!memberStatus ||
        (memberStatus === "available"
          ? p.status === "approved" &&
            (!p.rmGrantId || !data.rmOptions.some((r) => r.id === p.rmGrantId))
          : p.status === memberStatus)) &&
      (p.name + " " + (p.contact ?? "") + " " + (p.studentId ?? ""))
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const selectedRows =
    data?.members.filter((m) => selectedMembers.includes(m.id)) ?? [];
  const pages = Math.max(1, Math.ceil((rows?.length ?? 0) / 15));
  const page = Math.min(pageNumber, pages);
  const error = write.error || cohorts.error || detail.error || logout.error;
  useEffect(() => {
    if (error instanceof PortalApiError && error.status === 401) {
      cache.setQueryData(["staff"], null);
      cache.removeQueries({ predicate: (q) => q.queryKey[0] !== "staff" });
    }
  }, [cache, error]);

  const warning = error ? <Alert color="red">{message(error)}</Alert> : null;
  return (
    <StaffShell
      data={data}
      staff={staff}
      active={active}
      work={work}
      access={access}
      cohorts={usable}
      cohort={cohort}
      select={select}
      refresh={() => void cache.invalidateQueries()}
      create={has("D") ? () => show("cohort") : undefined}
      busy={write.isPending}
      signingOut={logout.isPending}
      logout={() => logout.mutate()}
    >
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
        {choice && id && choice !== id && (
          <Alert color="orange">รุ่นเดิมไม่พร้อมใช้งาน ขณะนี้แสดง {cohort.label}</Alert>
        )}
        {requested && active && requested !== active && (
          <Alert color="orange">
            เมนูนี้ไม่พร้อมสำหรับสิทธิ์ปัจจุบัน กรุณาเลือกเมนูที่เปิดใช้งานได้
          </Alert>
        )}
        {permissions ? (
          <StaffPermissions
            page={permissions}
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
            {active === "members" && handoffs && handoffs.cohort === id && (
              <Alert
                color="blue"
                withCloseButton
                onClose={() => setHandoffs(undefined)}
                title={"คุณรับช่วงจากผู้ดูแลเดิม " + handoffs.refs.length + " เรื่อง"}
              >
                <Text size="sm">เปิดเรื่องเพื่อตอบหรือส่งต่อให้ผู้ดูแลใหม่</Text>
                <Group gap="xs" mah="30vh" style={{ overflowY: "auto" }}>
                  {handoffs.refs.map((ref) => (
                    <Button
                      variant="subtle"
                      key={ref}
                      onClick={() =>
                        navigate(
                          destination("tickets", id) +
                            "&reference=" +
                            encodeURIComponent(ref),
                        )
                      }
                    >
                      {ref}
                    </Button>
                  ))}
                </Group>
              </Alert>
            )}
            {detail.isLoading && <Loader />}
            {data && active === "summary" && data.summary && (
              <Overview data={data} />
            )}
            {data && (active === "calls" || active === "marks") && (
              <SessionDesk key={params.toString()} data={data} page={active} />
            )}
            {data && (active === "attendance" || active === "groups") && (
              <Classroom
                key={params.get("session")}
                data={data}
                page={active}
              />
            )}
            {data && active === "rounds" && <Rounds data={data} />}
            {data && active === "tickets" && (
              <SupportInbox
                data={data}
                busy={write.isPending}
                patch={patch}
                show={show}
              />
            )}
            {data && active === "reports" && <Reports data={data} />}
            {data && active === "deals" && <Deals data={data} />}
            {data &&
              ["members", "sessions", "reviews"].includes(active ?? "") && (
                <Paper p="md" radius="md" shadow="xs">
                  {active === "members" && <LearnerDrawer data={data} />}
                  {active === "members" && (
                    <Stack>
                      <Group justify="space-between">
                        <TextInput
                          size="sm"
                          flex={1}
                          miw={180}
                          aria-label="ค้นหาสมาชิก"
                          leftSection={<Search size={19} />}
                          placeholder={
                            has("P", "L", "R")
                              ? "ค้นหาชื่อ อีเมล เบอร์โทร หรือรหัส"
                              : "ค้นหาชื่อหรือรหัส"
                          }
                          value={search}
                          onChange={(e) => {
                            filter(e.target.value);
                            paginate(1);
                          }}
                        />
                        <NativeSelect
                          aria-label="กรองทะเบียน"
                          size="sm"
                          value={memberStatus}
                          onChange={(e) => {
                            chooseStatus(e.currentTarget.value);
                            paginate(1);
                          }}
                          data={[
                            { value: "", label: "ทุกสถานะ" },
                            ...(assignable
                              ? [{ value: "available", label: "ยังไม่มีผู้ดูแล" }]
                              : []),
                            { value: "pending", label: "รอตรวจทะเบียน" },
                            { value: "approved", label: "เปิดสิทธิ์แล้ว" },
                            { value: "suspended", label: "พักสิทธิ์" },
                          ]}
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
                      {assignable && rows && rows.length > 0 && (
                        <Group>
                          <Checkbox
                            label={`เลือกทั้งหมด ${rows.length} คนตามตัวกรอง`}
                            checked={rows.every((r) =>
                              selectedMembers.includes(r.id),
                            )}
                            onChange={(e) =>
                              setSelectedMembers(
                                e.currentTarget.checked
                                  ? [
                                      ...new Set([
                                        ...selectedMembers,
                                        ...rows.map((r) => r.id),
                                      ]),
                                    ]
                                  : selectedMembers.filter(
                                      (id) => !rows.some((r) => r.id === id),
                                    ),
                              )
                            }
                          />
                          <Text size="sm">
                            เลือกแล้ว {selectedMembers.length} คน
                          </Text>
                          <Button
                            disabled={!selectedMembers.length}
                            onClick={() => {
                              setBulkTarget("");
                              setBulkSnapshot(
                                selectedRows.map((m) => ({ ...m })),
                              );
                              setBulkReview(true);
                            }}
                          >
                            ตรวจและมอบหมาย
                          </Button>
                        </Group>
                      )}
                      {rows?.length === 0 && (
                        <Text py="xl" ta="center" c="gray.7">
                          {search || memberStatus
                            ? "ไม่พบสมาชิก"
                            : "รุ่นนี้ยังไม่มีสมาชิก"}
                        </Text>
                      )}
                      {rows && rows.length > 0 && (
                        <Table
                          className="staff-table"
                          verticalSpacing="md"
                          highlightOnHover
                        >
                          <Table.Thead>
                            <Table.Tr>
                              {assignable && <Table.Th>เลือก</Table.Th>}
                              <Table.Th>ผู้เรียน ({rows.length})</Table.Th>
                              <Table.Th>สถานะ</Table.Th>
                              {assignable && <Table.Th>ผู้ดูแลหลัก</Table.Th>}
                              {(ops || has("R")) && (
                                <Table.Th ta="right">ดำเนินการ</Table.Th>
                              )}
                            </Table.Tr>
                          </Table.Thead>
                          <Table.Tbody>
                            {rows.slice((page - 1) * 15, page * 15).map((p) => (
                              <Table.Tr key={p.id}>
                                {assignable && (
                                  <Table.Td>
                                    <Checkbox
                                      aria-label={"เลือก " + p.name}
                                      checked={selectedMembers.includes(p.id)}
                                      onChange={(e) =>
                                        setSelectedMembers(
                                          e.currentTarget.checked
                                            ? [...selectedMembers, p.id]
                                            : selectedMembers.filter(
                                                (id) => id !== p.id,
                                              ),
                                        )
                                      }
                                    />
                                  </Table.Td>
                                )}
                                <Table.Td>
                                  <button
                                    className="wb-link"
                                    onClick={() => record(p.id)}
                                  >
                                    {p.name}
                                  </button>
                                  <Text size="sm" c="gray.7">
                                    {[p.contact, p.studentId]
                                      .filter(Boolean)
                                      .join(" · ")}
                                  </Text>
                                </Table.Td>
                                <Table.Td>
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
                                </Table.Td>
                                {assignable && (
                                  <Table.Td>
                                    {p.team ? (
                                      <NativeSelect
                                        aria-label={"ผู้ดูแลหลัก " + p.name}
                                        maw={225}
                                        value={
                                          data.rmOptions.some(
                                            (o) => o.id === p.rmGrantId,
                                          )
                                            ? (p.rmGrantId ?? "")
                                            : ""
                                        }
                                        data={[
                                          { value: "", label: "ยังไม่ได้มอบหมาย" },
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
                                            previousGrantId:
                                              p.rmGrantId ?? null,
                                          })
                                        }
                                      />
                                    ) : (
                                      "—"
                                    )}
                                  </Table.Td>
                                )}
                                {(ops || has("R")) && (
                                  <Table.Td>
                                    <Group gap={6} justify="flex-end">
                                      {p.canContact && (
                                        <Referral data={data} member={p} />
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
                                            size="sm"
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
                                  </Table.Td>
                                )}
                              </Table.Tr>
                            ))}
                          </Table.Tbody>
                        </Table>
                      )}
                      {pages > 1 && (
                        <Pagination
                          value={page}
                          total={pages}
                          onChange={paginate}
                          siblings={1}
                        />
                      )}
                    </Stack>
                  )}
                  {active === "sessions" && (
                    <ScheduleDesk
                      data={data}
                      ops={!!ops}
                      busy={write.isPending}
                      create={() => show("session")}
                      edit={(m) => {
                        show("session");
                        loadDraft(m);
                      }}
                      publish={(m) =>
                        m.publishedAt
                          ? review("unpublish", m.id, m.title)
                          : patch("/sessions/" + m.id, { published: true })
                      }
                    />
                  )}
                  {active === "reviews" && (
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
                  )}
                </Paper>
              )}
          </>
        )}
      </Stack>
      <Modal
        opened={bulkReview}
        onClose={() => setBulkReview(false)}
        title="ตรวจการมอบหมายผู้ดูแล"
      >
        <Stack>
          <Text>
            เลือก {bulkSnapshot.length} คน · ตรวจรายชื่อและเรื่องที่ยังเปิดก่อนยืนยัน
          </Text>
          <div style={{ maxHeight: "36vh", overflowY: "auto" }}>
            {bulkSnapshot.map((m) => (
              <Text key={m.id} size="sm">
                {m.name} · {m.openCases ?? 0} เรื่องเปิด
              </Text>
            ))}
          </div>
          <Text size="sm">
            หากเปลี่ยนผู้ดูแล เรื่องที่ผู้ดูแลเดิมรับไว้จะส่งกลับให้ผู้มอบหมายดูแลต่อ
          </Text>
          <NativeSelect
            label="ผู้ดูแลใหม่"
            value={bulkTarget}
            onChange={(e) => setBulkTarget(e.currentTarget.value)}
            data={[
              { value: "", label: "เลือกผู้ดูแล" },
              ...(data?.rmOptions ?? [])
                .filter((r) => bulkSnapshot.every((m) => m.team === r.team))
                .map((r) => ({ value: r.id, label: r.administrator.contact })),
            ]}
          />
          {warning}
          <Button
            disabled={!bulkTarget || !bulkSnapshot.length || write.isPending}
            onClick={() => {
              write.mutate(
                {
                  to: path + "/members/rm/bulk",
                  body: {
                    grantId: bulkTarget,
                    members: bulkSnapshot.map((m) => ({
                      id: m.id,
                      previousGrantId: m.rmGrantId ?? null,
                      openCases: m.openCases ?? 0,
                    })),
                  },
                },
                {
                  onSuccess: () => {
                    setBulkReview(false);
                    setSelectedMembers([]);
                  },
                },
              );
            }}
          >
            ยืนยันมอบหมาย
          </Button>
        </Stack>
      </Modal>
      <Modal
        opened={!!editor || !!dialog}
        title={
          editor === "session" && draft
            ? "แก้ไขร่างนัดหมาย"
            : editor
              ? titles[editor]
              : dialog?.title
        }
        centered
        onClose={() => !write.isPending && show()}
      >
        {editor && (
          <form onSubmit={save}>
            <Stack>
              <EditorFields editor={editor} draft={draft} />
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
                label={
                  dialog.answer
                    ? dialog.body.status === "reply"
                      ? "บันทึกสำหรับทีม"
                      : "เหตุผลปิดเรื่องสำหรับทีม"
                    : "เหตุผล"
                }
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
    </StaffShell>
  );
}
function StaffSession() {
  const [params] = useSearchParams();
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
        [params.get("cohort"), result.data.id].join("|") +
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

export default function ConnectedAdmin() {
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
