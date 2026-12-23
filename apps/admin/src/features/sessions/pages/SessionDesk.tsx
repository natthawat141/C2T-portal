import { AdminSelect } from "@/components/ui/AdminSelect";
import { Disclosure } from "@/components/ui/Disclosure";
import { AdminDate } from "@/components/ui/AdminDate";
import { TeamResults } from "../components/TeamResults";
import { Appeals } from "../components/Appeals";
import { useWorkClock } from "@/hooks/useWorkClock";
import { useState, type FormEvent, type ReactNode } from "react";
import { useSearchParams } from "react-router";
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Group,
  Modal,
  Paper,
  SegmentedControl,
  Stack,
  Table,
  Text,
  TextInput,
  ThemeIcon,
  NumberInput,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { Inbox, Phone, Search } from "lucide-react";
import type { Detail, Mark, Call } from "@/api/cohortTypes";
import { message } from "@/api/staffApi";
import { dates, bangkok } from "@/shared/dates";
import { useSave } from "@/hooks/useSave";
import { Referral } from "@/features/deals/public";

const outcomes = {
  confirmed: "ยืนยันมาเรียน",
  unavailable: "มาไม่ได้",
  retry: "โทรซ้ำ",
} satisfies Record<Call["outcome"], string>;
type Member = Detail["members"][number];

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
    <MantineAnchor
      className="staff-contact"
      href={(mail ? "mailto:" : "tel:") + contact}
    >
      {!mail && <Phone size={15} />}
      {contact}
    </MantineAnchor>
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
  const now = useWorkClock();
  const events = data.sessions.filter(
    (s) =>
      s.publishedAt &&
      Date.parse(s.publishedAt) <= now &&
      (scoring || Date.parse(s.endsAt) > now),
  );
  if (scoring)
    events.sort((a, b) => {
      const endA = Date.parse(a.endsAt),
        endB = Date.parse(b.endsAt);
      if (endA <= now && endB <= now) return endB - endA;
      if (endA > now && endB > now) return endA - endB;
      return endA <= now ? -1 : 1;
    });
  const [params, change] = useSearchParams();
  const director = data.roles.includes("D");
  const team = scoring && (!director || params.get("mode") === "team");
  const [initial] = useState(() => params.get("session") ?? events[0]?.id);
  const event = events.find((s) => s.id === initial);
  const update = (session: string, state: string) => {
    const next = new URLSearchParams(params);
    if (session) next.set("session", session);
    else next.delete("session");
    if (state) next.set("filter", state);
    else next.delete("filter");
    change(next, { replace: true });
  };
  const [search, filter] = useState("");
  const state = params.get("filter") ?? "";
  const finished = !!event && Date.parse(event.endsAt) <= now;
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
  const registered =
    scoring && data.scoringRosters?.find((r) => r.sessionId === event?.id);
  const people = data.members
    .filter(
      (p) =>
        p.status === "approved" &&
        (!registered || registered.enrollmentIds.includes(p.id)) &&
        (scoring || p.canContact),
    )
    .map((member) => ({
      member,
      mark: marks.get(member.id),
      call: calls.get(member.id),
    }));
  const statuses: Record<string, string> = scoring
    ? { waiting: "ยังไม่ให้คะแนน", draft: "ร่าง", published: "ประกาศแล้ว" }
    : { due: "ถึงเวลาโทรซ้ำ", waiting: "ยังไม่ติดต่อ", ...outcomes };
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
      (!state ||
        (state === "due"
          ? !!r.call?.nextAt && Date.parse(r.call.nextAt) <= now
          : state === statusOf(r))) &&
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
          reason: f.reason || undefined,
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
        {events.length ? (
          <Alert color="orange">
            คาบนี้ไม่อยู่ในรายการแล้ว{" "}
            <Button variant="subtle" onClick={() => update(events[0].id, "")}>
              เลือกคาบใหม่
            </Button>
          </Alert>
        ) : (
          <Empty>
            {scoring ? "ยังไม่มีคาบที่เผยแพร่ให้ลงคะแนน" : "ยังไม่มีคาบที่ต้องโทรตาม"}
          </Empty>
        )}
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
        {scoring && director && (
          <SegmentedControl
            aria-label="ประเภทคะแนน"
            value={team ? "team" : "person"}
            data={[
              { label: "รายบุคคล", value: "person" },
              { label: "รายทีม", value: "team" },
            ]}
            onChange={(mode) => {
              const next = new URLSearchParams(params);
              next.set("mode", mode);
              next.set("session", event.id);
              next.delete("filter");
              change(next, { replace: true });
            }}
          />
        )}
        {scoring && !team && <Appeals data={data} />}
        {!team && registered && registered.legacy && (
          <Alert color="orange">ตรวจรายชื่อคาบเก่ากับต้นฉบับก่อนประกาศคะแนน</Alert>
        )}
        <Group align="flex-end" gap="md">
          <AdminSelect
            label="คาบเรียน"
            size="md"
            miw={0}
            flex="1 1 280px"
            value={event.id}
            onChange={(nextValue) => {
              update(nextValue, "");
              save.reset();
            }}
            data={events.map((s) => ({
              value: s.id,
              label: s.title + " · " + dates.format(new Date(s.startsAt)),
            }))}
          />
          {!team && (
            <Text c="gray.7" py={8}>
              {scoring ? "ประกาศแล้ว" : "ได้ข้อสรุปแล้ว"} {completed} /{" "}
              {people.length} คน
            </Text>
          )}
        </Group>
        <Text size="sm" c="gray.7">
          {dates.format(new Date(event.startsAt))} · {event.venue}
          {scoring && !team && !finished ? " · เก็บได้เฉพาะร่างจนกว่าจะจบคาบ" : ""}
        </Text>
        {team ? (
          <TeamResults
            cohortId={data.id}
            sessionId={event.id}
            finished={finished}
          />
        ) : (
          <>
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
              <AdminSelect
                aria-label="กรองสถานะ"
                data={filters({ "": "ทุกสถานะ", ...statuses })}
                value={state}
                onChange={(nextValue) => update(event.id, nextValue)}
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
              <Table
                className="staff-table"
                verticalSpacing="md"
                highlightOnHover
              >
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
                            {!scoring && (
                              <Referral data={data} member={member} />
                            )}
                            <Button
                              size="sm"
                              onClick={() => {
                                save.reset();
                                setRetry(call?.outcome === "retry");
                                edit({ ...row, sessionId: event.id });
                              }}
                            >
                              {scoring
                                ? mark
                                  ? "แก้คะแนน"
                                  : "ให้คะแนน"
                                : "บันทึกผล"}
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
                        {event.title} · {dates.format(new Date(event.startsAt))}
                      </Text>
                    </div>
                    {scoring ? (
                      <>
                        <NumberInput
                          role="spinbutton"
                          allowDecimal={false}
                          name="points"
                          label="คะแนนเต็ม 100"

                          min={0}
                          max={100}
                          step={1}
                          required
                          defaultValue={editing.mark?.points}
                        />
                        {editing.mark?.published ? (
                          <>
                            <TextInput
                              name="reason"
                              label="เหตุผลที่แก้คะแนน"
                              minLength={3}
                              maxLength={300}
                              required
                            />
                            <input name="publish" type="hidden" value="on" />
                            <Alert color="orange">
                              การแก้ไขจะเปลี่ยนคะแนนที่ผู้เรียนเห็นทันที
                            </Alert>
                          </>
                        ) : (
                          <Checkbox
                            name="publish"
                            disabled={!finished}
                            label="ประกาศให้ผู้เรียนคนนี้เห็นทันที"
                            description={
                              finished
                                ? "เว้นไว้เพื่อเก็บเป็นร่าง"
                                : "ประกาศได้หลังจบคาบเท่านั้น"
                            }
                          />
                        )}
                      </>
                    ) : (
                      <>
                        <AdminSelect
                          label="ผลการติดต่อ"
                          required
                          name="outcome"
                          data={filters({ "": "เลือกผลการติดต่อ", ...outcomes })}
                          defaultValue={editing.call?.outcome ?? ""}
                          onChange={(nextValue) =>
                            setRetry(nextValue === "retry")
                          }
                        />
                        {data.callHistory?.some(
                          (h) => h.enrollmentId === editing.member.id,
                        ) && (
                          <Disclosure summary={<>ประวัติการติดตาม</>}>
                            {data.callHistory
                              .filter(
                                (h) => h.enrollmentId === editing.member.id,
                              )
                              .map((h) => (
                                <Text key={h.id} size="sm" mt={6}>
                                  {dates.format(new Date(h.at))} · {h.session} ·{" "}
                                  {outcomes[h.outcome]}
                                </Text>
                              ))}
                          </Disclosure>
                        )}
                        {retry && (
                          <AdminDate
                            name="nextAt"
                            withTime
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
                    {save.error && (
                      <Alert color="red">{message(save.error)}</Alert>
                    )}
                    <Button loading={save.isPending} type="submit">
                      {scoring ? "บันทึกคะแนน" : "ยืนยันผลการติดต่อ"}
                    </Button>
                  </Stack>
                </form>
              )}
            </Modal>
          </>
        )}
      </Stack>
    </Paper>
  );
}
