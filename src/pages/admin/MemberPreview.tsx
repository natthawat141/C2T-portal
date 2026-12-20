import { useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Checkbox,
  Divider,
  Drawer,
  Group,
  Paper,
  Select,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { BookOpenCheck, CalendarDays, MapPin, Users } from "lucide-react";
import logo from "@/assets/brand/c2t-wordmark.svg";
import avatar from "@/assets/samples/rm-demo.jpg";
import {
  activeSession,
  dateLabel,
  localDay,
  type Cohort,
  type Work,
} from "./workspace";

type Props = {
  cohort: Cohort;
  pending?: Work;
  close: () => void;
  confirm?: () => Promise<void>;
  saving?: boolean;
  error?: boolean;
};
export function MemberPreview({
  cohort: c,
  pending,
  close,
  confirm,
  saving,
  error,
}: Props) {
  const active = c.people.filter((p) => p.active);
  const single = pending?.kind === "people";
  const [name, setName] = useState(single ? pending.person : active[0].name);
  const [checked, setChecked] = useState(false);
  const person = active.find((p) => p.name === name) ?? active[0];
  const next = activeSession(c);
  const meeting = pending?.kind === "session" ? pending : next;
  const team =
    c.tasks.some((t) => t.kind === "groups" && t.done) && person.team;
  const survey = c.tasks.find(
    (t) => t.kind === "survey" && t.done && t.deadline >= localDay(),
  );
  const care = c.tasks.find(
    (t) => t.kind === "care" && t.done && t.person === person.name,
  );
  return (
    <Drawer
      opened
      onClose={close}
      title={pending ? "ตรวจสอบก่อนยืนยัน" : "มุมมองสมาชิก"}
    >
      <Stack lang="th" gap="lg">
        <Text c="gray.7" size="sm">
          รุ่น {c.id} ·{" "}
          {pending
            ? single
              ? "เปิดสิทธิ์ให้ " + person.name
              : "ผู้เรียนที่จะเห็น " + active.length + " คน"
            : "เฉพาะข้อมูลที่เผยแพร่แล้ว"}
          <br />
          ตัวอย่างในแท็บนี้เท่านั้น ไม่มีการส่งถึงสมาชิกจริง
        </Text>
        {!single && (
          <Select
            size="md"
            label="ดูในมุมของ"
            value={name}
            data={active.map((p) => p.name)}
            onChange={(v) => v && setName(v)}
            searchable
            allowDeselect={false}
            nothingFoundMessage="ไม่พบชื่อนี้"
          />
        )}
        <Paper className="op-sample" aria-label="ตัวอย่างหน้าสมาชิก">
          <Group justify="space-between" p="md">
            <img width="58" src={logo} alt="C2T" />
            <Text size="sm" fw={600}>
              {person.name}
            </Text>
          </Group>
          <Divider />
          <Stack gap="xs" className="op-art">
            {meeting ? (
              <>
                <Text size="sm" c="ocean.8" fw={600}>
                  {next?.id === meeting.id ? "นัดหมายถัดไป" : "ในตารางเรียน"}
                </Text>
                <Title order={3} fz={22}>
                  {meeting.title}
                </Title>
                <Group gap={6}>
                  <CalendarDays size={16} />
                  <Text size="sm">
                    {dateLabel(meeting.date)} · {meeting.start}–{meeting.end} น.
                  </Text>
                </Group>
                <Group gap={6} wrap="nowrap">
                  <MapPin size={16} />
                  <Text size="sm">{meeting.room}</Text>
                </Group>
                <Text size="sm">{meeting.agenda}</Text>
              </>
            ) : (
              <Text fw={600}>ยังไม่มีนัดหมายถัดไป</Text>
            )}
          </Stack>
          <Stack gap="md" p="md">
            {survey?.kind === "survey" && (
              <>
                <Group wrap="nowrap">
                  <BookOpenCheck size={21} />
                  <div>
                    <Text fw={600}>{survey.title}</Text>
                    <Text size="sm" c="gray.7">
                      ปิดรับ {dateLabel(survey.deadline)} · 23:59 น.
                    </Text>
                    {pending?.kind === "survey" && (
                      <Text size="sm">{survey.prompt}</Text>
                    )}
                  </div>
                </Group>
                <Divider />
              </>
            )}
            <Group wrap="nowrap" gap="sm">
              <Avatar src={avatar} size={38} />
              <div>
                <Text fw={600}>แชตกับทีมดูแล (RM)</Text>
                <Text size="sm" c="gray.7">
                  {care?.kind === "care"
                    ? care.reply
                    : "สอบถามการเดินทางและนัดหมาย"}
                </Text>
              </div>
            </Group>
            {team && (
              <>
                <Divider />
                <Group gap="sm">
                  <Users size={21} />
                  <Text fw={600}>กลุ่มของฉัน · {team}</Text>
                </Group>
              </>
            )}
          </Stack>
        </Paper>
        {pending?.kind === "session" && (
          <Checkbox
            checked={checked}
            onChange={(e) => setChecked(e.currentTarget.checked)}
            size="md"
            label="ตรวจวัน เวลา สถานที่ และข้อความแล้ว"
          />
        )}
        {error && (
          <Alert role="alert" color="red">
            บันทึกไม่สำเร็จ โปรดลองอีกครั้ง
          </Alert>
        )}
        {pending && (
          <Group grow>
            <Button variant="default" onClick={close}>
              ย้อนกลับ
            </Button>
            <Button
              loading={saving}
              disabled={pending.kind === "session" && !checked}
              onClick={confirm}
            >
              {single ? "ยืนยันสิทธิ์" : "ยืนยันเผยแพร่"}
            </Button>
          </Group>
        )}
      </Stack>
    </Drawer>
  );
}
