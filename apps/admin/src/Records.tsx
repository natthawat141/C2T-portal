import { useState, type ReactNode } from "react";
import {
  Button,
  Drawer,
  Group,
  NativeSelect,
  Stack,
  Text,
  TextInput,
  Indicator,
  SegmentedControl,
  Badge,
} from "@mantine/core";
import { Calendar } from "@mantine/dates";
import { CalendarDays, Plus, Search, MapPin, List } from "lucide-react";
import { useRecord, dateInput } from "./useRecord";
import { Link } from "react-router";
import { dates, destination } from "./staffApi";
import { Referral } from "./Operations";
import type { Detail } from "./ConnectedAdmin";
import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@c2t/api-client";
import type { ClassroomData } from "./Classroom";

type Meeting = Detail["sessions"][number];
type Learner = Detail["members"][number];
function Facts({ children }: { children: ReactNode }) {
  return <div className="wb-facts">{children}</div>;
}
const status = { approved: "อนุมัติแล้ว", pending: "รออนุมัติ", suspended: "ระงับแล้ว" };
const callOutcome = {
  confirmed: "ยืนยันมาเรียน",
  unavailable: "มาไม่ได้",
  retry: "โทรซ้ำ",
};
const attendance = {
  present: "มาเรียน",
  late: "มาสาย",
  excused: "ลา",
  absent: "ขาด",
};
function LearnerDetail({ data, person }: { data: Detail; person: Learner }) {
  const canSee = data.roles.some((r) => ["D", "L", "P"].includes(r));
  const query = useQuery({
    queryKey: ["classroom", data.id],
    queryFn: ({ signal }) =>
      apiRequest<ClassroomData>("/admin/cohorts/" + data.id + "/classroom", {
        signal,
      }),
    enabled: canSee,
    gcTime: 0,
  });
  const classroom = canSee ? query.data : undefined;
  const group = classroom?.groups.find(
    (g) =>
      g.id ===
      classroom.placements.find((p) => p.enrollmentId === person.id)?.groupId,
  );
  const owner = data.rmOptions.find((r) => r.id === person.rmGrantId);
  return (
    <Stack gap="md">
      <Text fw={650} size="xl">
        {person.name}
      </Text>
      <Facts>
        <div>
          สถานะ <b>{status[person.status]}</b>
        </div>
        <div>
          รหัสผู้เรียน <b>{person.studentId ?? "ยังไม่ออกเลข"}</b>
        </div>
        {person.contact && (
          <div>
            ติดต่อ
            <a
              className="staff-contact"
              href={
                (person.contact.includes("@") ? "mailto:" : "tel:") +
                person.contact
              }
            >
              {person.contact}
            </a>
          </div>
        )}
        {person.team && (
          <div>
            ผู้ดูแล<b>{owner?.administrator.contact ?? "ยังไม่มีผู้ดูแล"}</b>
          </div>
        )}
        {classroom && (
          <div>
            กลุ่มผู้เรียน<b>{group?.name ?? "ยังไม่จัดกลุ่ม"}</b>
          </div>
        )}
      </Facts>
      {canSee && query.isError && (
        <Button onClick={() => void query.refetch()} variant="light">
          โหลดข้อมูลกลุ่มและการเข้าเรียนอีกครั้ง
        </Button>
      )}
      {person.canContact && <Referral data={data} member={person} />}
      {person.status === "approved" && (
        <>
          <Text fw={600}>ประวัติรายคาบ</Text>
          {data.sessions.filter((s) => s.publishedAt).length === 0 && (
            <Text size="sm">ยังไม่มีคาบที่เผยแพร่</Text>
          )}
          {data.sessions
            .filter((s) => s.publishedAt)
            .map((s) => {
              const roll = classroom?.attendance.find(
                (a) => a.enrollmentId === person.id && a.sessionId === s.id,
              );
              const call = data.calls.find(
                (c) => c.enrollmentId === person.id && c.sessionId === s.id,
              );
              const score = data.marks.find(
                (m) => m.enrollmentId === person.id && m.sessionId === s.id,
              );
              return (
                <div key={s.id} className="wb-log">
                  <Text fw={550} size="sm">
                    {s.title}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {dates.format(new Date(s.startsAt))}
                  </Text>
                  <Group gap={5} mt={6}>
                    {classroom && (
                      <Badge variant="light" color={roll ? "teal" : "gray"}>
                        {roll ? attendance[roll.status] : "ยังไม่เช็กชื่อ"}
                      </Badge>
                    )}
                    {call && (
                      <Badge variant="light">
                        {callOutcome[call.outcome]}{" "}
                        {call.nextAt && dates.format(new Date(call.nextAt))}
                      </Badge>
                    )}
                    {score && (
                      <Badge variant="light" color="violet">
                        {score.published ? "ประกาศแล้ว" : "ร่าง"} {score.points}
                        /100
                      </Badge>
                    )}
                  </Group>
                </div>
              );
            })}
        </>
      )}
    </Stack>
  );
}
export function LearnerDrawer({ data }: { data: Detail }) {
  const [id, select] = useRecord();
  const person = data.members.find((m) => m.id === id);
  return (
    <Drawer title="ข้อมูลผู้เรียน" opened={!!id} onClose={() => select()}>
      {person ? (
        <LearnerDetail key={person.id} data={data} person={person} />
      ) : (
        <Text>ไม่พบผู้เรียนในขอบเขตงานของคุณ</Text>
      )}
    </Drawer>
  );
}
export function ScheduleDesk({
  data,
  ops,
  busy,
  create,
  edit,
  publish,
}: {
  data: Detail;
  ops: boolean;
  busy: boolean;
  create: () => void;
  edit: (m: Meeting) => void;
  publish: (m: Meeting) => void;
}) {
  const [id, select] = useRecord();
  const [view, mode] = useState("list");
  const [query, search] = useState("");
  const [state, filter] = useState("");
  const [selected, choose] = useState("");
  const record = data.sessions.find((s) => s.id === id);
  const sessions = data.sessions.filter(
    (s) =>
      (s.title + " " + s.venue)
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (!state ||
        (state === "draft"
          ? !s.publishedAt
          : state === "published"
            ? !!s.publishedAt
            : state === "upcoming"
              ? Date.parse(s.endsAt) > Date.now()
              : Date.parse(s.endsAt) <= Date.now())),
  );
  const days = new Set(sessions.map((m) => dateInput(m.startsAt).slice(0, 10)));
  const filtered =
    view === "calendar" && selected
      ? sessions.filter((m) => dateInput(m.startsAt).startsWith(selected))
      : sessions;
  const hasClassroom = data.roles.some((r) => ["L", "P", "D"].includes(r));
  return (
    <Stack>
      <Group justify="space-between" gap="xs">
        <SegmentedControl
          aria-label="มุมมองตารางเรียน"
          size="sm"
          value={view}
          onChange={mode}
          data={[
            {
              value: "list",
              label: (
                <Group gap={5}>
                  <List size={15} />
                  รายการ
                </Group>
              ),
            },
            {
              value: "calendar",
              label: (
                <Group gap={5}>
                  <CalendarDays size={15} />
                  ปฏิทิน
                </Group>
              ),
            },
          ]}
        />
        {ops && (
          <Button leftSection={<Plus size={16} />} onClick={create}>
            เพิ่มนัดหมาย
          </Button>
        )}
      </Group>
      <Group gap="xs">
        <TextInput
          flex={1}
          miw={155}
          aria-label="ค้นหานัดหมาย"
          placeholder="ค้นหาชื่อคาบหรือสถานที่"
          leftSection={<Search size={16} />}
          value={query}
          onChange={(e) => search(e.target.value)}
        />
        <NativeSelect
          aria-label="กรองคาบ"
          value={state}
          onChange={(e) => filter(e.currentTarget.value)}
          data={[
            { value: "", label: "ทุกคาบ" },
            { value: "upcoming", label: "กำลังจะถึง" },
            { value: "past", label: "จบแล้ว" },
            ...(ops
              ? [
                  { value: "draft", label: "ร่าง" },
                  { value: "published", label: "ประกาศแล้ว" },
                ]
              : []),
          ]}
        />
      </Group>
      <div className={view === "calendar" ? "wb-calendar" : ""}>
        {view === "calendar" && (
          <div>
            <Calendar
              size="xs"
              defaultDate={
                selected ||
                dateInput(
                  (
                    sessions.find((m) => Date.parse(m.endsAt) > Date.now()) ??
                    sessions[0]
                  )?.startsAt ?? new Date().toISOString(),
                ).slice(0, 10)
              }
              getDayProps={(day) => ({
                selected: selected === day,
                onClick: () => choose(day === selected ? "" : day),
              })}
              renderDay={(day) => (
                <Indicator
                  size={5}
                  offset={-2}
                  color="blue"
                  disabled={!days.has(day)}
                >
                  {Number(day.slice(-2))}
                </Indicator>
              )}
            />
            {selected && (
              <Button variant="subtle" onClick={() => choose("")}>
                ดูทุกวัน
              </Button>
            )}
          </div>
        )}
        <div style={{ minWidth: 0 }}>
          <Text size="sm" c="gray.7" mb="xs">
            {filtered.length} คาบ · เวลากรุงเทพฯ
          </Text>
          {!filtered.length && (
            <Text ta="center" size="sm" py={30}>
              {selected ? "ไม่มีคาบในวันที่เลือก" : "ไม่พบนัดหมาย"}
            </Text>
          )}
          {filtered.map((m) => (
            <div className="wb-event" key={m.id}>
              <div style={{ flex: 1, minWidth: 164 }}>
                <button className="wb-link" onClick={() => select(m.id)}>
                  {m.title}
                </button>
                <Text size="sm" mt={5}>
                  {dates.formatRange(new Date(m.startsAt), new Date(m.endsAt))}
                </Text>
                <Text c="dimmed" size="sm" mt={4}>
                  <MapPin
                    size={14}
                    style={{ display: "inline", verticalAlign: "middle" }}
                  />{" "}
                  {m.venue}
                </Text>
              </div>
              <Badge variant="light" color={m.publishedAt ? "teal" : "orange"}>
                {m.publishedAt ? "เผยแพร่แล้ว" : "ฉบับร่าง"}
              </Badge>
              {ops && (
                <Group gap={4}>
                  {!m.publishedAt && (
                    <Button variant="default" onClick={() => edit(m)}>
                      แก้ไขร่าง
                    </Button>
                  )}
                  {data.reviews.some((r) => r.entityId === m.id) ? (
                    <Text size="sm">รอพิจารณา</Text>
                  ) : (
                    <Button
                      variant={m.publishedAt ? "subtle" : "filled"}
                      disabled={busy}
                      onClick={() => publish(m)}
                    >
                      {m.publishedAt ? "ขอหยุดเผยแพร่" : "เผยแพร่"}
                    </Button>
                  )}
                </Group>
              )}
            </div>
          ))}
        </div>
      </div>
      <Drawer title="รายละเอียดคาบเรียน" opened={!!id} onClose={() => select()}>
        {record ? (
          <Stack>
            <Text fw={650} size="xl">
              {record.title}
            </Text>
            <Text>
              {dates.formatRange(
                new Date(record.startsAt),
                new Date(record.endsAt),
              )}{" "}
              · {record.venue}
            </Text>
            <Text style={{ whiteSpace: "pre-wrap" }}>
              {record.description || "ยังไม่ได้เพิ่มรายละเอียด"}
            </Text>
            {record.publishedAt && (
              <Group>
                {data.roles.some((r) => ["L", "R"].includes(r)) &&
                  Date.parse(record.endsAt) > Date.now() && (
                    <Button
                      component={Link}
                      to={
                        destination("calls", data.id) + "&session=" + record.id
                      }
                    >
                      โทรตามผู้เรียน
                    </Button>
                  )}
                {hasClassroom && (
                  <Button
                    component={Link}
                    to={
                      destination("attendance", data.id) +
                      "&session=" +
                      record.id
                    }
                  >
                    เช็กชื่อ
                  </Button>
                )}
                {data.roles.includes("D") && (
                  <Button
                    component={Link}
                    variant="default"
                    to={destination("marks", data.id) + "&session=" + record.id}
                  >
                    ให้คะแนน
                  </Button>
                )}
              </Group>
            )}
          </Stack>
        ) : (
          <Text>ไม่พบนัดหมายที่เปิดดูได้</Text>
        )}
      </Drawer>
    </Stack>
  );
}
