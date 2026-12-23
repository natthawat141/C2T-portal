import { AdminSelect } from "@/components/ui/AdminSelect";
import { useState } from "react";
import {
  Button,
  Drawer,
  Group,
  Stack,
  Text,
  TextInput,
  Indicator,
  SegmentedControl,
  Badge,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { Calendar } from "@mantine/dates";
import { CalendarDays, Plus, Search, MapPin, List } from "lucide-react";
import { Link } from "react-router";
import type { Detail } from "@/api/cohortTypes";
import { useRecord } from "@/hooks/useRecord";
import { dates, dateInput } from "@/shared/dates";
import { destination } from "@/shared/menuPolicy";

type Meeting = Detail["sessions"][number];

function Impact({ session }: { session: Meeting }) {
  const impact = session.impact;
  if (!impact) return null;
  return (
    <>
      <Text size="sm" c="dimmed" mt={4}>
        มีสิทธิ์ {impact.eligible} คน · ยืนยัน {impact.confirmed} · บันทึกเข้าเรียน{" "}
        {impact.attendance} · ส่งแบบประเมิน {impact.replies} · บันทึกคะแนน{" "}
        {impact.marks}
      </Text>
      {impact.locked && (
        <Text size="sm" c="dimmed">
          เก็บประวัติการเรียนไว้ คาบที่เริ่มแล้วหรือมีบันทึกผลจะหยุดเผยแพร่ไม่ได้
        </Text>
      )}
    </>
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
        <AdminSelect
          aria-label="กรองคาบ"
          value={state}
          onChange={(nextValue) => filter(nextValue)}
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
                <MantineAnchor
                  component="button"
                  type="button"
                  className="wb-link"
                  onClick={() => select(m.id)}
                >
                  {m.title}
                </MantineAnchor>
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
                <Impact session={m} />
              </div>
              <Badge variant="light" color={m.publishedAt ? "teal" : "orange"}>
                {m.impact?.stage === "completed"
                  ? "จบแล้ว"
                  : m.impact?.stage === "active"
                    ? "กำลังเรียน"
                    : m.publishedAt
                      ? "เผยแพร่แล้ว"
                      : "ฉบับร่าง"}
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
                      disabled={busy || m.impact?.locked}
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
            <Impact session={record} />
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
