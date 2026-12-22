import { useState } from "react";
import { useSearchParams } from "react-router";
import {
  ArrowRight,
  CalendarDays,
  Check,
  Clock3,
  FileText,
  MapPin,
  PenLine,
  Search,
} from "lucide-react";
import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Drawer,
  Group,
  Modal,
  Paper,
  Progress,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  ThemeIcon,
  Title,
} from "@mantine/core";
import { DatePickerInput, TimeInput } from "@mantine/dates";
import {
  complete,
  dateLabel,
  addDays,
  brief,
  kinds,
  localDay,
  replaceWork,
  timeZone,
  type Cohort,
  type Meeting,
  type Work,
  type Write,
} from "../workspace";
import { MemberPreview } from "./MemberPreview";

type Props = {
  cohort: Cohort;
  task: Work;
  write: Write;
  afterDone: () => void;
  saving: boolean;
  showError: boolean;
};
function nowInThailand() {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date());
}
function checkSlot(c: Cohort, t: Meeting) {
  if (
    !t.title.trim() ||
    !t.room.trim() ||
    !t.agenda.trim() ||
    !t.date ||
    !t.start ||
    !t.end
  )
    return "กรอกข้อมูลให้ครบก่อนบันทึก";
  if (t.start >= t.end) return "เวลาเลิกต้องอยู่หลังเวลาเริ่ม";
  if (t.date + t.start <= localDay() + nowInThailand())
    return "เลือกเวลาเริ่มที่ยังมาไม่ถึง";
  if (
    c.tasks.some(
      (w) =>
        w.id !== t.id &&
        w.kind === "session" &&
        w.date === t.date &&
        t.start < w.end &&
        t.end > w.start,
    )
  )
    return "ช่วงเวลานี้ซ้อนกับนัดอื่นในรุ่น กรุณาเปลี่ยนเวลา";
  return "";
}

export function WorkDetail({
  cohort: c,
  task: t,
  write,
  afterDone,
  saving,
  showError,
}: Props) {
  const [params] = useSearchParams();
  const [action, setAction] = useState<"publish" | "edit" | "reply" | null>(
    null,
  );
  const [reply, setReply] = useState("");
  const [filter, setFilter] = useState(params.get("person") ?? "");
  const [verified, setVerified] = useState(false);
  const enabled = c.people.filter((p) => p.active);
  const blocked = enabled.filter((p) => !p.team);
  const groupsLive = c.tasks.some((w) => w.kind === "groups" && w.done);
  const Icon = kinds[t.kind].icon;
  const title = kinds[t.kind].action;
  const close = () => setAction(null);
  const problem = t.done
    ? ""
    : t.kind === "groups" && blocked.length
      ? "ยังจัดกลุ่มไม่ครบ " + blocked.length + " คน"
      : t.kind === "session"
        ? checkSlot(c, t)
        : t.kind === "survey" && t.deadline < localDay()
          ? "พ้นกำหนดส่งแล้ว"
          : "";
  async function publish() {
    const result = complete(
      c,
      t.kind === "session" ? { ...t, checked: true } : t,
    );
    if (await write(result, title + "แล้ว", t.id)) {
      close();
      afterDone();
    }
  }
  const person =
    t.kind === "people" ? c.people.find((p) => p.name === t.person) : null;
  const visible = c.people.filter((p) =>
    (p.name + " " + p.company)
      .toLowerCase()
      .includes(filter.trim().toLowerCase()),
  );
  function assign(name: string, team: string | null) {
    if (!team) return;
    return write(
      {
        ...c,
        people: c.people.map((p) => (p.name === name ? { ...p, team } : p)),
      },
      "จัด " + name + " เข้า " + team,
      t.id,
    );
  }
  return (
    <Stack>
      {(t.kind !== "people" || !filter || filter === t.person) && (
        <Paper component="article" className="op-detail">
          {t.kind === "session" ? (
            <Stack gap={6} className="op-art">
              <Title order={2}>{t.title}</Title>
              <Group wrap="nowrap" gap="xs">
                <CalendarDays size={18} />
                {dateLabel(t.date, true)}
              </Group>
              <Group wrap="nowrap" gap="xs">
                <Clock3 size={18} />
                {t.start}–{t.end} น. · เวลาไทย
              </Group>
              <Group wrap="nowrap" gap="xs">
                <MapPin size={18} />
                {t.room}
              </Group>
            </Stack>
          ) : (
            <Group p="lg" wrap="nowrap">
              <ThemeIcon
                variant="light"
                color={kinds[t.kind].color}
                size={48}
                radius="xl"
              >
                <Icon size={24} />
              </ThemeIcon>
              <div>
                <Title order={2} fz={22}>
                  {t.title}
                </Title>
                <Text c="gray.7">{brief(t, c)}</Text>
              </div>
            </Group>
          )}
          <Divider />
          <Stack className="op-body" gap="md">
            {t.kind === "session" && (
              <>
                <Group justify="space-between" gap="xs" wrap="nowrap">
                  <Title order={3} fz={19}>
                    {t.done ? "รายละเอียดที่เผยแพร่" : "ตรวจก่อนเผยแพร่"}
                  </Title>
                  {!t.done && (
                    <Button
                      size="sm"
                      px="sm"
                      variant="light"
                      leftSection={<PenLine size={15} />}
                      onClick={() => setAction("edit")}
                    >
                      แก้ไข
                    </Button>
                  )}
                </Group>
                {!t.done && (
                  <Group gap="sm">
                    <Progress
                      value={problem ? 33.33 : 66.67}
                      flex={1}
                      aria-label="ความพร้อม"
                    />
                    <Text c="gray.7" size="sm" fw={600}>
                      {problem ? 1 : 2} / 3
                    </Text>
                  </Group>
                )}
                {[
                  {
                    label: "วัน เวลา และสถานที่",
                    hint: t.done
                      ? "บันทึกในตารางเรียนแล้ว"
                      : problem || "ตรวจแล้ว · ไม่ซ้อนกับนัดอื่นในรุ่น",
                    ok: !problem,
                  },
                  {
                    label: "ผู้เข้าร่วม",
                    hint:
                      "ผู้เรียนรุ่น " +
                      c.id +
                      " ที่เปิดสิทธิ์แล้ว " +
                      enabled.length +
                      " คน",
                    ok: true,
                  },
                  {
                    label: t.done
                      ? "รายละเอียดสำหรับผู้เรียน"
                      : "รอตรวจข้อความสำหรับผู้เรียน",
                    hint: t.agenda,
                    ok: t.checked,
                  },
                ].map((row) => (
                  <Group key={row.label} align="start" wrap="nowrap" gap="sm">
                    <ThemeIcon
                      radius="xl"
                      variant="filled"
                      size={30}
                      color={row.ok ? "teal.8" : "orange.9"}
                    >
                      {row.ok ? (
                        <Check size={18} strokeWidth={2.6} />
                      ) : (
                        <Clock3 size={17} />
                      )}
                    </ThemeIcon>
                    <div>
                      <Text fw={600}>{row.label}</Text>
                      <Text c="gray.7" fz={15} mt={2}>
                        {row.hint}
                      </Text>
                    </div>
                  </Group>
                ))}
              </>
            )}
            {t.kind === "care" && (
              <>
                <Stack bg="gray.0" gap={4} p="md">
                  <Text fw={600}>{t.person}</Text>
                  <Text>{t.message}</Text>
                </Stack>
                <Text c="gray.7">
                  ผู้ดูแล · {t.owned ? "มินตรา (ฉัน)" : "ยังไม่มีผู้รับเรื่อง"}
                </Text>
                {t.done ? (
                  <Stack bg="ocean.0" gap={4} p="md">
                    <Text fw={600}>มินตรา</Text>
                    <Text>{t.reply}</Text>
                  </Stack>
                ) : t.owned ? (
                  <Button
                    onClick={() => setAction("reply")}
                    rightSection={<ArrowRight size={17} />}
                  >
                    เขียนคำตอบ
                  </Button>
                ) : (
                  <Button
                    loading={saving}
                    onClick={() =>
                      write(
                        replaceWork(c, { ...t, owned: true }),
                        "รับเรื่องจาก " + t.person,
                        t.id,
                      )
                    }
                  >
                    รับเรื่องนี้
                  </Button>
                )}
              </>
            )}
            {t.kind === "groups" && (
              <>
                {!t.done && (
                  <Text c="gray.7">จัดทีมไว้ก่อนได้ ผู้เรียนจะเห็นกลุ่มเมื่อประกาศแล้ว</Text>
                )}
                {(t.done ? c.teams : ["", ...c.teams]).map((team) => {
                  const people = enabled.filter((p) => p.team === team);
                  if (!team && !people.length) return null;
                  return (
                    <Stack gap="xs" key={team}>
                      <Title order={3} fz={17}>
                        {team || "ยังไม่มีกลุ่ม"} · {people.length}
                      </Title>
                      {people.map((p) => (
                        <Group
                          key={p.name}
                          justify="space-between"
                          wrap="nowrap"
                          gap="xs"
                        >
                          <Text>{p.name}</Text>
                          {!t.done && (
                            <Select
                              w={135}
                              maw="55%"
                              disabled={saving}
                              aria-label={"กลุ่มของ " + p.name}
                              placeholder="เลือกกลุ่ม"
                              value={team || null}
                              data={c.teams}
                              allowDeselect={false}
                              onChange={(choice) => assign(p.name, choice)}
                            />
                          )}
                        </Group>
                      ))}
                      <Divider my="xs" />
                    </Stack>
                  );
                })}
              </>
            )}
            {t.kind === "survey" && (
              <>
                <Title order={3} fz={18}>
                  คำถามสำหรับผู้เรียน
                </Title>
                <Text bg="gray.0" p="md">
                  {t.prompt}
                </Text>
                <Text c="gray.7">
                  เปิดให้ผู้เรียนที่มีสิทธิ์ตอบได้ถึง {dateLabel(t.deadline, true)} เวลา
                  23:59 น. ตามเวลาไทย
                </Text>
              </>
            )}
            {t.kind === "people" && person && (
              <>
                <div>
                  <Title order={3}>{person.name}</Title>
                  <Text c="gray.7">
                    {person.company} · รุ่น {c.id}
                  </Text>
                </div>
                {!t.done && (
                  <>
                    <Checkbox
                      size="md"
                      checked={verified}
                      onChange={(e) => setVerified(e.currentTarget.checked)}
                      label="ตรวจชื่อและรุ่นกับใบสมัครแล้ว"
                    />
                    {groupsLive && (
                      <Select
                        size="md"
                        label="กลุ่มของผู้เรียน"
                        data={c.teams}
                        value={person.team || null}
                        placeholder="เลือกกลุ่มก่อนเปิดสิทธิ์"
                        allowDeselect={false}
                        disabled={saving}
                        onChange={(team) => assign(person.name, team)}
                      />
                    )}
                  </>
                )}
              </>
            )}
          </Stack>
          {t.done ? (
            <Alert icon={<Check />} color="teal" radius={0}>
              {t.kind === "care"
                ? "ตอบกลับแล้ว"
                : t.kind === "people"
                  ? "ยืนยันสิทธิ์แล้ว"
                  : "เผยแพร่แล้ว"}
            </Alert>
          ) : (
            t.kind !== "care" && (
              <>
                <Divider />
                <Group justify="end" className="op-footer">
                  {problem && t.kind !== "session" && (
                    <Text c="orange.9">{problem}</Text>
                  )}
                  <Button
                    rightSection={<ArrowRight size={18} />}
                    disabled={
                      saving ||
                      !!problem ||
                      (t.kind === "people" &&
                        (!verified || (groupsLive && !person?.team)))
                    }
                    onClick={() => setAction("publish")}
                  >
                    {t.kind === "session" ? "ดูตัวอย่างก่อนเผยแพร่" : title}
                  </Button>
                </Group>
              </>
            )
          )}
        </Paper>
      )}
      {t.kind === "people" && (
        <Paper p="lg">
          <Stack>
            <Title order={2} fz={19}>
              ผู้เรียนทั้งหมด · {c.people.length}
            </Title>
            <TextInput
              type="search"
              size="md"
              leftSection={<Search size={17} />}
              value={filter}
              placeholder="ค้นหาชื่อหรือบริษัท"
              aria-label="ค้นหารายชื่อผู้เรียน"
              onChange={(e) => setFilter(e.target.value)}
            />
            {visible.map((p) => (
              <Group key={p.name} justify="space-between" wrap="nowrap">
                <div>
                  <Text fw={600}>{p.name}</Text>
                  <Text c="gray.7" size="sm">
                    {p.company}
                  </Text>
                </div>
                <Text>{p.active ? p.team || "รอจัดกลุ่ม" : "รอเปิดสิทธิ์"}</Text>
              </Group>
            ))}
            {!visible.length && <Text>ไม่พบผู้เรียน</Text>}
          </Stack>
        </Paper>
      )}
      {action === "edit" && t.kind === "session" && (
        <MeetingEditor
          cohort={c}
          meeting={t}
          close={close}
          saved={close}
          save={write}
          error={showError}
          saving={saving}
        />
      )}
      {action === "publish" && (
        <MemberPreview
          cohort={complete(c, t)}
          pending={t}
          close={close}
          confirm={publish}
          saving={saving}
          error={showError}
        />
      )}
      {action === "reply" && t.kind === "care" && (
        <Modal opened onClose={close} title={"ตอบ " + t.person}>
          <Stack>
            <Text size="sm">คำตอบจะแสดงในเดโมนี้เท่านั้น</Text>
            <Textarea
              size="md"
              label="คำตอบ"
              data-autofocus
              rows={5}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              maxLength={1500}
            />
            {showError && (
              <Alert role="alert" color="red">
                บันทึกไม่สำเร็จ โปรดลองอีกครั้ง
              </Alert>
            )}
            <Group justify="end">
              <Button variant="default" onClick={close}>
                กลับ
              </Button>
              <Button
                disabled={!reply.trim()}
                loading={saving}
                onClick={async () => {
                  if (
                    await write(
                      complete(c, { ...t, reply: reply.trim() }),
                      "ตอบ " + t.person + " แล้ว",
                      t.id,
                    )
                  ) {
                    close();
                    afterDone();
                  }
                }}
              >
                บันทึกคำตอบ
              </Button>
            </Group>
          </Stack>
        </Modal>
      )}
    </Stack>
  );
}

export function MeetingEditor({
  cohort,
  meeting,
  save,
  close,
  saved,
  error,
  saving,
}: {
  cohort: Cohort;
  meeting?: Meeting;
  save: Write;
  close: () => void;
  saved: (task: string) => void;
  error: boolean;
  saving: boolean;
}) {
  const [initial] = useState<Meeting>(
    () =>
      meeting ?? {
        kind: "session",
        title: "",
        id: crypto.randomUUID(),
        date: addDays(cohort.date, 2),
        start: "09:00",
        end: "12:00",
        room: "",
        agenda: "",
        done: false,
        checked: false,
      },
  );
  const [form, setForm] = useState(initial);
  const [warning, setWarning] = useState("");
  const [discard, setDiscard] = useState(false);
  function cancel() {
    if (JSON.stringify(form) !== JSON.stringify(initial)) setDiscard(true);
    else close();
  }
  function change(key: keyof Meeting, value: string) {
    setForm({ ...form, [key]: value });
    setWarning("");
  }
  return (
    <>
      {" "}
      <Drawer
        opened
        closeOnEscape={!discard}
        trapFocus={!discard}
        onClose={cancel}
        title={meeting ? "แก้ไขนัดหมาย" : "เพิ่มนัดหมาย"}
      >
        <form
          lang="th"
          onSubmit={async (e) => {
            e.preventDefault();
            const problem = checkSlot(cohort, form);
            if (problem) {
              setWarning(problem);
              return;
            }
            const record = {
              ...form,
              room: form.room.trim(),
              title: form.title.trim(),
              agenda: form.agenda.trim(),
              checked: false,
            };
            if (
              await save(
                meeting
                  ? replaceWork(cohort, record)
                  : { ...cohort, tasks: [record, ...cohort.tasks] },
                meeting ? "แก้ไขนัดหมาย" : "เพิ่มร่างนัดหมาย",
                record.id,
              )
            )
              saved(record.id);
          }}
        >
          <Stack>
            <Text c="gray.7" size="sm">
              รุ่น {cohort.id} · เวลาไทย · สมาชิกยังไม่เห็นร่างนี้
            </Text>
            <TextInput
              size="md"
              label="ชื่อนัดหมาย"
              data-autofocus
              required
              maxLength={100}
              value={form.title}
              onChange={(e) => change("title", e.target.value)}
            />
            <DatePickerInput
              label="วันที่"
              size="md"
              required
              minDate={localDay()}
              value={form.date}
              valueFormat="D MMMM BBBB"
              monthLabelFormat="MMMM BBBB"
              yearLabelFormat="BBBB"
              yearsListFormat="BBBB"
              decadeLabelFormat="BBBB"
              onChange={(v) => change("date", v ?? "")}
              leftSection={<CalendarDays size={17} />}
            />
            <Group grow>
              <TimeInput
                size="md"
                required
                label="เวลาเริ่ม"
                value={form.start}
                onChange={(e) => change("start", e.target.value)}
              />
              <TimeInput
                size="md"
                required
                label="เวลาสิ้นสุด"
                value={form.end}
                onChange={(e) => change("end", e.target.value)}
              />
            </Group>
            <TextInput
              size="md"
              label="สถานที่"
              required
              maxLength={100}
              value={form.room}
              onChange={(e) => change("room", e.target.value)}
            />
            <Textarea
              size="md"
              label="รายละเอียดสำหรับผู้เรียน"
              required
              rows={4}
              maxLength={800}
              value={form.agenda}
              onChange={(e) => change("agenda", e.target.value)}
            />
            {(warning || error) && (
              <Alert color="red" role="alert">
                {warning || "บันทึกไม่สำเร็จ กรุณาลองอีกครั้ง"}
              </Alert>
            )}
            <Button
              type="submit"
              loading={saving}
              leftSection={<FileText size={18} />}
            >
              บันทึกร่าง
            </Button>
          </Stack>
        </form>
      </Drawer>
      {discard && (
        <Modal
          opened
          onClose={() => setDiscard(false)}
          title="ทิ้งการแก้ไขที่ยังไม่ได้บันทึกหรือไม่"
        >
          <Group justify="end">
            <Button variant="default" onClick={() => setDiscard(false)}>
              แก้ไขต่อ
            </Button>
            <Button color="red.8" onClick={close}>
              ทิ้งการแก้ไข
            </Button>
          </Group>
        </Modal>
      )}
    </>
  );
}
