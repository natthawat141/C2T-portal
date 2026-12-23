import { dealBucket } from "@/features/deals/public";
import { lazy, Suspense, useEffect, useState, type FormEvent } from "react";
import {
  Alert,
  Checkbox,
  Select,
  Button,
  Divider,
  Group,
  Loader,
  Modal,
  Paper,
  Stack,
  Text,
  Pagination,
  Textarea,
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
import { apiRequest, PortalApiError } from "@c2t/api-client";
import type { Role } from "@c2t/permissions";
import type { Staff, Cohort } from "@c2t/types";
import {
  menuPages,
  canSee,
  isAccess,
  destination,
  type MenuItem,
  type AccessPage,
} from "@/shared/menuPolicy";
import { StaffShell } from "@/components/layout/StaffShell";
import { SessionDesk } from "@/features/sessions/pages/SessionDesk";
import { Deals } from "@/features/deals/pages/Deals";
import { StaffLogin } from "@/features/auth/pages/StaffLogin";
import { Rounds } from "@/features/assessment/pages/Rounds";
import { CareInbox } from "@/features/care/pages/CareInbox";
import { SupportInbox } from "@/features/care/pages/SupportInbox";
import { Overview, Reports } from "@/features/overview/pages/WorkBoard";
import { Classroom } from "@/features/classroom/pages/Classroom";
import { MemberRegister } from "@/features/members/components/MemberRegister";
import { LearnerDrawer } from "@/features/members/components/LearnerDrawer";
import { ScheduleDesk } from "@/features/sessions/pages/ScheduleDesk";
import { StaffPermissions } from "@/features/permissions/pages/StaffPermissions";
import { EditorFields } from "@/components/ui/EditorFields";
import { titles, kinds, type Editor, type Dialog } from "@/shared/editing";
import type { Detail, Meeting, Person } from "@/api/cohortTypes";
import { message, submit } from "@/api/staffApi";

function Console({ staff }: { staff: Staff }) {
  const cache = useQueryClient();
  const [params, navigate] = useSearchParams();
  const choice = params.get("cohort");
  const requested = params.get("view");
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
    refetchInterval: requested === "conversations" ? false : 20000,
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
      item.count = data.deals.filter((d) => dealBucket(d) === "new").length;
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

  const answering = dialog?.answer;
  const heldTicket = answering
    ? data?.requests.find(
        (t) =>
          dialog.path === "/requests/" + t.id &&
          t.subject &&
          t.status === "in_progress",
      )
    : undefined;
  const thread = heldTicket?.messages ?? [];
  const latest = thread.at(-1)?.id ?? "";
  const changed =
    answering && heldTicket && latest !== dialog.body.expectedLatest;
  const newMessages = changed
    ? thread.slice(
        thread.findIndex((m) => m.id === dialog.body.expectedLatest) + 1,
      )
    : [];
  const blocked = Boolean(answering && (!heldTicket || changed));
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
            {id && data && active === "conversations" && (
              <CareInbox
                data={data}
                patch={patch}
                busy={write.isPending}
                key={[
                  staff.id,
                  id,
                  ...staff.grants.map((g) => g.id).sort(),
                ].join("|")}
                cohort={id}
                staff={staff.id}
              />
            )}
            {data && active === "tickets" && (
              <SupportInbox
                key={id}
                scope={[staff.id, ...staff.grants.map((g) => g.id).sort()]}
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
                    <Stack className="registry-panel">
                      <Group
                        className="reg-tools"
                        justify="space-between"
                        gap="xs"
                      >
                        <TextInput
                          size="sm"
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
                        <Select
                          allowDeselect={false}
                          checkIconPosition="right"
                          aria-label="กรองทะเบียน"
                          size="sm"
                          value={memberStatus || "all"}
                          onChange={(v) => {
                            chooseStatus(v === "all" ? "" : (v ?? ""));
                            paginate(1);
                          }}
                          data={[
                            { value: "all", label: "ทุกสถานะ" },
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
                      {assignable &&
                        rows &&
                        (rows.length > 0 || selectedMembers.length > 0) && (
                          <Group gap="sm">
                            {rows.length > 0 && (
                              <Checkbox
                                label={`เลือกทั้งหมด ${rows.length} คนตามตัวกรอง`}
                                indeterminate={
                                  rows.some((r) =>
                                    selectedMembers.includes(r.id),
                                  ) &&
                                  !rows.every((r) =>
                                    selectedMembers.includes(r.id),
                                  )
                                }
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
                                          (id) =>
                                            !rows.some((r) => r.id === id),
                                        ),
                                  )
                                }
                              />
                            )}
                            {selectedMembers.length > 0 && (
                              <>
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
                                <Button
                                  variant="subtle"
                                  onClick={() => setSelectedMembers([])}
                                >
                                  ล้างที่เลือก
                                </Button>
                              </>
                            )}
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
                        <MemberRegister
                          data={data}
                          members={rows.slice((page - 1) * 15, page * 15)}
                          total={rows.length}
                          selected={selectedMembers}
                          onSelect={setSelectedMembers}
                          assignable={!!assignable}
                          canManage={!!ops}
                          busy={write.isPending}
                          review={review}
                          patch={patch}
                        />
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
          <Select
            label="ผู้ดูแลใหม่"
            placeholder="เลือกผู้ดูแล"
            nothingFoundMessage="ไม่มีผู้ดูแลที่รับทุกคนในชุดนี้ได้"
            value={bulkTarget || null}
            onChange={(v) => setBulkTarget(v ?? "")}
            data={[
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
              if (blocked || write.isPending) return;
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
              {answering && !heldTicket ? (
                <Alert color="red">
                  ตรวจสอบสิทธิ์รับผิดชอบเรื่องนี้ไม่ได้ กรุณากลับไปตรวจสถานะในกล่องบริการ
                </Alert>
              ) : changed ? (
                <Alert color="orange" title="มีข้อความใหม่ กรุณาอ่านก่อนส่งคำตอบ">
                  <Stack gap="xs">
                    {newMessages.map((m) => (
                      <Text
                        key={m.id}
                        size="sm"
                        style={{
                          whiteSpace: "pre-wrap",
                          overflowWrap: "anywhere",
                        }}
                      >
                        {m.author === "member" ? "ผู้เรียน" : "ทีมดูแล"} · {m.text}
                      </Text>
                    ))}
                    <Button
                      variant="default"
                      type="button"
                      onClick={() => {
                        write.reset();
                        confirm({
                          ...dialog,
                          body: { ...dialog.body, expectedLatest: latest },
                        });
                      }}
                    >
                      ตรวจข้อความใหม่แล้ว
                    </Button>
                  </Stack>
                </Alert>
              ) : (
                warning
              )}
              <Button
                type="submit"
                disabled={blocked}
                loading={write.isPending}
              >
                {dialog.request ? "ส่งให้พิจารณา" : "ยืนยัน" + dialog.title}
              </Button>
            </Stack>
          </form>
        )}
      </Modal>
    </StaffShell>
  );
}
const LocalSetup =
  import.meta.env.DEV && import.meta.env.VITE_C2T_LOCAL_SETUP === "true"
    ? lazy(() => import("@/features/auth/pages/LocalSetup"))
    : null;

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
  const screen = result.data ? (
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
  if (LocalSetup && !result.data?.grants.length) {
    return (
      <Suspense fallback={<Loader m="xl" />}>
        <LocalSetup staff={result.data}>{screen}</LocalSetup>
      </Suspense>
    );
  }
  return screen;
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
