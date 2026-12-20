import { useState, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  NativeSelect,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import {
  ArrowRight,
  CalendarDays,
  CheckCheck,
  ClipboardCheck,
  Headset,
  Inbox,
  Phone,
  Search,
  Send,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Detail } from "./ConnectedAdmin";
import { dates, message, submit, bangkok } from "./staffApi";
import type { Page } from "./StaffShell";
import { destination } from "./staffApi";

const outcomes = {
  confirmed: "ยืนยันมาเรียน",
  unavailable: "มาไม่ได้",
  retry: "โทรซ้ำ",
};
const stages = {
  new: "รอติดต่อ",
  contacted: "ติดต่อแล้ว",
  negotiating: "กำลังเจรจา",
  won: "ปิดดีลสำเร็จ",
  lost: "ยุติดีล",
};
type Member = Detail["members"][number];
type Target = { enrollmentId: string; sessionId: string; version: number };
type Mark = Target & { points: number; published: boolean };
type Call = Target & { outcome: keyof typeof outcomes; nextAt: string | null };
type Deal = {
  id: string;
  topic: string;
  displayName: string;
  contact: string;
  version: number;
  stage: keyof typeof stages;
  canEdit: boolean;
  nextStep: string | null;
  updatedAt: string;
};
export type OperationData = { calls: Call[]; marks: Mark[]; deals: Deal[] };
function useSave(data: Detail, close: () => void) {
  const cache = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      body,
      method = "POST",
    }: {
      path: string;
      body: unknown;
      method?: "PATCH" | "POST";
    }) => submit("/cohorts/" + data.id + "/" + path, body, method),
    onSuccess: async () => {
      await cache.invalidateQueries({ queryKey: ["cohorts"] });
      close();
    },
    onError: () => void cache.invalidateQueries(),
  });
}
function Empty({ children }: { children: ReactNode }) {
  return (
    <Stack align="center" py={40} gap="xs">
      <ThemeIcon size={48} color="gray" radius="xl" variant="light">
        <Inbox size={24} />
      </ThemeIcon>
      <Text c="gray.7" ta="center">
        {children}
      </Text>
    </Stack>
  );
}
function Contact({ contact }: { contact?: string }) {
  if (!contact)
    return (
      <Text c="dimmed" size="sm">
        ไม่มีช่องทางติดต่อ
      </Text>
    );
  const mail = contact.includes("@");
  return (
    <a className="staff-contact" href={(mail ? "mailto:" : "tel:") + contact}>
      {!mail && <Phone size={15} />}
      {contact}
    </a>
  );
}
export function Overview({ data }: { data: Detail }) {
  const summary = data.summary!;
  const lead = data.roles.includes("L"),
    director = data.roles.includes("D");
  const next = data.sessions
    .filter((s) => s.publishedAt && Date.parse(s.endsAt) > Date.now())
    .slice(0, 4);
  const pending = data.reviews.filter((r) => r.canApply || r.canReview).length;
  const unassigned = data.members.filter(
    (m) => m.status === "approved" && !m.rmGrantId,
  ).length;
  function metric(
    title: string,
    count: number,
    Icon: LucideIcon,
    color: string,
    page?: Page,
  ) {
    const content = (
      <>
        <Group justify="space-between" gap="xs">
          <ThemeIcon size={36} radius="md" color={color} variant="light">
            <Icon size={20} />
          </ThemeIcon>
          {page && <ArrowRight size={18} color="#627998" />}
        </Group>
        <Text size="sm" c="gray.7" mt="md">
          {title}
        </Text>
        <Text size="30px" fw={650} lh={1.3}>
          {count}
        </Text>
      </>
    );
    return page ? (
      <Paper
        component={Link}
        className="staff-metric"
        to={destination(page, data.id)}
      >
        {content}
      </Paper>
    ) : (
      <Paper>{content}</Paper>
    );
  }
  return (
    <Stack gap="lg">
      <SimpleGrid
        cols={{ base: 2, sm: lead || director ? 4 : 3 }}
        spacing={{ base: 10, sm: 16 }}
      >
        {metric(
          "สมาชิกที่ลงทะเบียน",
          summary.learners,
          Users,
          "blue",
          lead || director ? "members" : undefined,
        )}
        {metric(
          "นัดที่เผยแพร่",
          summary.classes,
          CalendarDays,
          "teal",
          lead || director ? "sessions" : undefined,
        )}
        {metric(
          "คำขอที่ยังไม่ปิด",
          summary.open,
          Headset,
          "orange",
          lead ? "tickets" : undefined,
        )}
        {(lead || director) &&
          metric("รอคุณดำเนินการ", pending, ClipboardCheck, "grape", "reviews")}
      </SimpleGrid>
      {(lead || director) && (
        <SimpleGrid cols={{ base: 1, lg: 2 }} spacing="md">
          <Paper>
            <Title order={2} size="h4">
              งานของคุณ
            </Title>
            {lead && (
              <>
                <Link className="staff-task" to={destination("calls", data.id)}>
                  <Phone size={19} />
                  โทรตามผู้เรียน <ArrowRight size={17} />
                </Link>
                <Link
                  className="staff-task"
                  to={destination("members", data.id)}
                >
                  <Users size={19} />
                  มอบหมายผู้ดูแล · เหลือ {unassigned} คน
                  <ArrowRight size={17} />
                </Link>
              </>
            )}
            {director && (
              <Link className="staff-task" to={destination("marks", data.id)}>
                <CheckCheck size={19} />
                ให้คะแนนผู้เรียน <ArrowRight size={17} />
              </Link>
            )}
            <Link className="staff-task" to={destination("requests", data.id)}>
              <ClipboardCheck size={19} />
              ตรวจคำขอสิทธิ์ทีมงาน
              <ArrowRight size={17} />
            </Link>
            {data.reviews
              .filter((r) => r.canApply || r.canReview)
              .slice(0, 3)
              .map((r) => (
                <Link
                  className="staff-task"
                  key={r.id}
                  to={destination("reviews", data.id)}
                >
                  <ClipboardCheck size={19} />
                  {r.reason}
                  <ArrowRight size={17} />
                </Link>
              ))}
          </Paper>
          <Paper>
            <Group justify="space-between">
              <Title order={2} size="h4">
                คาบเรียนถัดไป
              </Title>
              <Button
                variant="subtle"
                size="sm"
                component={Link}
                to={destination("sessions", data.id)}
              >
                ดูตาราง
              </Button>
            </Group>
            {next.length === 0 && <Empty>ยังไม่มีคาบเรียนที่กำลังจะถึง</Empty>}
            {next.map((s) => (
              <div key={s.id} className="staff-task">
                <ThemeIcon size={45} variant="light" radius="md">
                  <CalendarDays size={23} />
                </ThemeIcon>
                <div>
                  <Text fw={600}>{s.title}</Text>
                  <Text size="sm" c="gray.7">
                    {dates.format(new Date(s.startsAt))} · {s.venue}
                  </Text>
                </div>
              </div>
            ))}
          </Paper>
        </SimpleGrid>
      )}
    </Stack>
  );
}
export function Referral({ data, member }: { data: Detail; member: Member }) {
  const [open, setOpen] = useState(false);
  const save = useSave(data, () => setOpen(false));
  return (
    <>
      <Button
        variant="light"
        size="sm"
        leftSection={<Send size={15} />}
        onClick={() => {
          save.reset();
          setOpen(true);
        }}
      >
        {save.isSuccess ? "ส่งแล้ว · ส่งเรื่องใหม่" : "ส่งต่อ BD"}
      </Button>
      <Modal
        title="ส่งต่อให้ทีม BD"
        opened={open}
        onClose={() => !save.isPending && setOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({
              path: "deals",
              body: {
                enrollmentId: member.id,
                topic: new FormData(e.currentTarget).get("topic"),
                agreed: true,
              },
            });
          }}
        >
          <Stack>
            <Text>
              {member.name} · {member.contact}
            </Text>
            <TextInput
              name="topic"
              required
              minLength={3}
              maxLength={200}
              label="หัวข้อที่ต้องการให้ BD ติดต่อ"
            />
            <Checkbox
              required
              label="ผู้เรียนตกลงให้ส่งชื่อ ช่องทางติดต่อ และหัวข้อนี้ให้ทีม BD ในรุ่นแล้ว"
            />
            {save.error && <Alert color="red">{message(save.error)}</Alert>}
            <Button type="submit" loading={save.isPending}>
              ยืนยันส่งต่อ
            </Button>
          </Stack>
        </form>
      </Modal>
    </>
  );
}
function filters<T extends string>(options: Record<T, string>) {
  return Object.entries<string>(options).map(([value, label]) => ({
    value,
    label,
  }));
}
type Row = { member: Member; mark?: Mark; call?: Call };
export function SessionDesk({
  data,
  page,
}: {
  data: Detail;
  page: "calls" | "marks";
}) {
  const scoring = page === "marks";
  const events = data.sessions.filter(
    (s) => s.publishedAt && (scoring || Date.parse(s.endsAt) > Date.now()),
  );
  if (scoring) events.reverse();
  const [choice, select] = useState("");
  const event = events.find((s) => s.id === choice) ?? events[0];
  const [search, filter] = useState("");
  const [state, setState] = useState("");
  const [editing, edit] = useState<Row & { sessionId: string }>();
  const [retry, setRetry] = useState(false);
  const save = useSave(data, () => edit(undefined));
  const marks = new Map(
    data.marks
      .filter((m) => m.sessionId === event?.id)
      .map((m) => [m.enrollmentId, m]),
  );
  const calls = new Map(
    data.calls
      .filter((c) => c.sessionId === event?.id)
      .map((c) => [c.enrollmentId, c]),
  );
  const people = data.members
    .filter((p) => p.status === "approved" && (scoring || p.canContact))
    .map((member) => ({
      member,
      mark: marks.get(member.id),
      call: calls.get(member.id),
    }));
  const statuses: Record<string, string> = scoring
    ? { waiting: "ยังไม่ให้คะแนน", draft: "ร่าง", published: "ประกาศแล้ว" }
    : { waiting: "ยังไม่ติดต่อ", ...outcomes };
  const statusOf = ({ mark, call }: Row) =>
    scoring
      ? mark
        ? mark.published
          ? "published"
          : "draft"
        : "waiting"
      : (call?.outcome ?? "waiting");
  const rows = people.filter(
    (r) =>
      (!state || state === statusOf(r)) &&
      [r.member.name, r.member.contact, r.member.studentId]
        .join(" ")
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  const urgency = (r: Row) =>
    r.call?.nextAt ? Date.parse(r.call.nextAt) : r.call ? Infinity : Date.now();
  if (!scoring) rows.sort((a, b) => urgency(a) - urgency(b));
  function apply(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editing || save.isPending) return;
    const f = Object.fromEntries(new FormData(e.currentTarget));
    const key = {
      sessionId: editing.sessionId,
      enrollmentId: editing.member.id,
    };
    if (scoring)
      save.mutate({
        path: "marks",
        body: {
          ...key,
          version: editing.mark?.version ?? 0,
          points: Number(f.points),
          publish: f.publish === "on",
        },
      });
    else
      save.mutate({
        path: "calls",
        body: {
          ...key,
          version: editing.call?.version ?? 0,
          outcome: f.outcome,
          nextAt: f.nextAt ? bangkok(f.nextAt) : undefined,
        },
      });
  }
  if (!event)
    return (
      <Paper>
        <Empty>
          {scoring ? "ยังไม่มีคาบที่เผยแพร่ให้ลงคะแนน" : "ยังไม่มีคาบที่ต้องโทรตาม"}
        </Empty>
      </Paper>
    );
  const completed = people.filter((r) =>
    scoring ? r.mark?.published : r.call && r.call.outcome !== "retry",
  ).length;
  const editingValid =
    editing &&
    editing.sessionId === event.id &&
    people.some((p) => p.member.id === editing.member.id);
  return (
    <Paper>
      <Stack gap="md">
        <Group align="flex-end" gap="md">
          <NativeSelect
            label="คาบเรียน"
            size="md"
            miw={0}
            flex="1 1 280px"
            value={event.id}
            onChange={(e) => {
              select(e.currentTarget.value);
              setState("");
              save.reset();
            }}
            data={events.map((s) => ({
              value: s.id,
              label: s.title + " · " + dates.format(new Date(s.startsAt)),
            }))}
          />
          <Text c="gray.7" py={8}>
            {scoring ? "ประกาศแล้ว" : "ได้ข้อสรุปแล้ว"} {completed} / {people.length}{" "}
            คน
          </Text>
        </Group>
        <Group gap="sm">
          <TextInput
            leftSection={<Search size={17} />}
            aria-label="ค้นหาผู้เรียน"
            placeholder="ค้นหาผู้เรียน"
            value={search}
            onChange={(e) => filter(e.currentTarget.value)}
            flex="1 1 210px"
            miw={0}
          />
          <NativeSelect
            aria-label="กรองสถานะ"
            data={filters({ "": "ทุกสถานะ", ...statuses })}
            value={state}
            onChange={(e) => setState(e.currentTarget.value)}
          />
        </Group>
        {save.isSuccess && (
          <Alert
            color="teal"
            withCloseButton
            onClose={save.reset}
            role="status"
          >
            บันทึกเรียบร้อยแล้ว
          </Alert>
        )}
        {!rows.length ? (
          <Empty>
            {!people.length
              ? scoring
                ? "ยังไม่มีผู้เรียนที่อนุมัติแล้ว"
                : "ยังไม่มีผู้เรียนในความดูแล"
              : "ไม่พบผู้เรียนตามเงื่อนไขนี้"}
          </Empty>
        ) : (
          <Table className="staff-table" verticalSpacing="md" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>ผู้เรียน</Table.Th>
                <Table.Th>{scoring ? "คะแนน" : "ช่องทางติดต่อ"}</Table.Th>
                <Table.Th>สถานะ</Table.Th>
                <Table.Th ta="right">ดำเนินการ</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((row) => {
                const { member, mark, call } = row;
                const status = statusOf(row);
                return (
                  <Table.Tr key={member.id}>
                    <Table.Td>
                      <Text fw={600}>{member.name}</Text>
                      <Text size="sm" c="gray.7">
                        {member.studentId}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      {scoring ? (
                        mark ? (
                          mark.points + " / 100"
                        ) : (
                          "—"
                        )
                      ) : (
                        <Contact contact={member.contact} />
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        variant="light"
                        color={
                          status === "waiting"
                            ? "gray"
                            : status === "retry" || status === "draft"
                              ? "orange"
                              : status === "unavailable"
                                ? "red"
                                : "teal"
                        }
                      >
                        {(statuses as Record<string, string>)[status]}
                      </Badge>
                      {!scoring && call?.nextAt && (
                        <Text size="sm" c="orange.9">
                          {dates.format(new Date(call.nextAt))}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Group gap={8} justify="flex-end">
                        {!scoring && <Referral data={data} member={member} />}
                        <Button
                          size="sm"
                          onClick={() => {
                            save.reset();
                            setRetry(call?.outcome === "retry");
                            edit({ ...row, sessionId: event.id });
                          }}
                        >
                          {scoring ? (mark ? "แก้คะแนน" : "ให้คะแนน") : "บันทึกผล"}
                        </Button>
                      </Group>
                    </Table.Td>
                  </Table.Tr>
                );
              })}
            </Table.Tbody>
          </Table>
        )}
        <Modal
          opened={!!editingValid}
          onClose={() => !save.isPending && edit(undefined)}
          title={scoring ? "คะแนนรายคาบ" : "ผลการติดต่อ"}
        >
          {editing && (
            <form onSubmit={apply}>
              <Stack>
                <div>
                  <Text fw={600}>{editing.member.name}</Text>
                  <Text size="sm" c="gray.7">
                    {event.title}
                  </Text>
                </div>
                {scoring ? (
                  <>
                    <TextInput
                      name="points"
                      label="คะแนนเต็ม 100"
                      type="number"
                      min={0}
                      max={100}
                      step={1}
                      required
                      defaultValue={editing.mark?.points}
                    />
                    {editing.mark?.published ? (
                      <>
                        <input name="publish" type="hidden" value="on" />
                        <Alert color="orange">
                          การแก้ไขจะเปลี่ยนคะแนนที่ผู้เรียนเห็นทันที
                        </Alert>
                      </>
                    ) : (
                      <Checkbox
                        name="publish"
                        label="ประกาศให้ผู้เรียนคนนี้เห็นทันที"
                        description="เว้นไว้เพื่อเก็บเป็นร่าง"
                      />
                    )}
                  </>
                ) : (
                  <>
                    <NativeSelect
                      label="ผลการติดต่อ"
                      required
                      name="outcome"
                      data={filters({ "": "เลือกผลการติดต่อ", ...outcomes })}
                      defaultValue={editing.call?.outcome ?? ""}
                      onChange={(e) =>
                        setRetry(e.currentTarget.value === "retry")
                      }
                    />
                    {retry && (
                      <TextInput
                        name="nextAt"
                        type="datetime-local"
                        required
                        label="โทรซ้ำเมื่อไร (เวลาไทย)"
                        description="เลือกเวลาในอนาคตก่อนจบคาบ"
                        max={new Date(
                          Date.parse(event.endsAt) + 7 * 3600000 - 60000,
                        )
                          .toISOString()
                          .slice(0, 16)}
                      />
                    )}
                  </>
                )}
                {save.error && <Alert color="red">{message(save.error)}</Alert>}
                <Button loading={save.isPending} type="submit">
                  {scoring ? "บันทึกคะแนน" : "ยืนยันผลการติดต่อ"}
                </Button>
              </Stack>
            </form>
          )}
        </Modal>
      </Stack>
    </Paper>
  );
}

export function Deals({ data }: { data: Detail }) {
  const [filter, choose] = useState("");
  const [deal, edit] = useState<Deal>();
  const save = useSave(data, () => edit(undefined));
  const rows = data.deals.filter((d) => !filter || d.stage === filter);
  return (
    <Paper>
      <Stack>
        <Group justify="space-between">
          <Title order={2} size="h4">
            ดีลที่ได้รับ ({rows.length})
          </Title>
          <NativeSelect
            aria-label="กรองดีล"
            value={filter}
            onChange={(e) => choose(e.currentTarget.value)}
            data={filters({ "": "ทุกสถานะ", ...stages })}
          />
        </Group>
        {save.isSuccess && (
          <Alert color="teal" withCloseButton onClose={save.reset}>
            อัปเดตดีลแล้ว
          </Alert>
        )}
        {!rows.length ? (
          <Empty>
            {filter ? "ไม่พบดีลในสถานะนี้" : "ยังไม่มีผู้เรียนที่ขอให้ BD ติดต่อกลับ"}
          </Empty>
        ) : (
          <Table className="staff-table" verticalSpacing="md" highlightOnHover>
            <Table.Thead>
              <Table.Tr>
                <Table.Th>ผู้ติดต่อ</Table.Th>
                <Table.Th>หัวข้อและขั้นตอนถัดไป</Table.Th>
                <Table.Th>สถานะ</Table.Th>
                <Table.Th ta="right">ผู้รับผิดชอบ</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {rows.map((d) => (
                <Table.Tr key={d.id}>
                  <Table.Td>
                    <Text fw={600}>{d.displayName}</Text>
                    <Contact contact={d.contact} />
                  </Table.Td>
                  <Table.Td>
                    {d.topic}
                    <Text size="sm" c="gray.7">
                      {d.nextStep}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Badge
                      variant="light"
                      color={
                        d.stage === "won"
                          ? "teal"
                          : d.stage === "lost"
                            ? "gray"
                            : "blue"
                      }
                    >
                      {stages[d.stage]}
                    </Badge>
                    <Text c="gray.7" size="sm">
                      {dates.format(new Date(d.updatedAt))}
                    </Text>
                  </Table.Td>
                  <Table.Td ta="right">
                    {d.stage === "won" || d.stage === "lost" ? (
                      "ปิดแล้ว"
                    ) : d.canEdit ? (
                      <Button
                        size="sm"
                        onClick={() => {
                          save.reset();
                          edit(d);
                        }}
                      >
                        {d.stage === "new" ? "รับดีล" : "อัปเดตดีล"}
                      </Button>
                    ) : (
                      "มีผู้ดูแลแล้ว"
                    )}
                  </Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
        <Modal
          opened={!!deal}
          onClose={() => !save.isPending && edit(undefined)}
          title="อัปเดตดีล"
        >
          {deal && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save.mutate({
                  path: "deals/" + deal.id,
                  method: "PATCH",
                  body: {
                    ...Object.fromEntries(new FormData(e.currentTarget)),
                    version: deal.version,
                  },
                });
              }}
            >
              <Stack>
                <Text fw={600}>
                  {deal.topic} · {deal.displayName}
                </Text>
                <NativeSelect
                  label="สถานะดีล"
                  name="stage"
                  data={filters(stages).filter((s) => s.value !== "new")}
                  defaultValue={deal.stage === "new" ? "contacted" : deal.stage}
                />
                <TextInput
                  name="nextStep"
                  label="ขั้นตอนถัดไปหรือผลที่ตกลง"
                  minLength={2}
                  maxLength={250}
                  required
                  defaultValue={deal.nextStep ?? ""}
                />
                {save.error && <Alert color="red">{message(save.error)}</Alert>}
                <Button loading={save.isPending} type="submit">
                  บันทึกดีล
                </Button>
              </Stack>
            </form>
          )}
        </Modal>
      </Stack>
    </Paper>
  );
}
