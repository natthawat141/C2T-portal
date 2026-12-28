import { createPortal } from "react-dom";
import { Disclosure } from "@/components/ui/Disclosure";
import {
  useImperativeHandle,
  useId,
  type Ref,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Button,
  Group,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Textarea,
} from "@mantine/core";
import { ArrowLeft, ArrowRight } from "lucide-react";
import type { AssistantDraft, AssistantResult } from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { AdminDate } from "@/components/ui/AdminDate";
import {
  dateInput,
  dateTime,
  fromInput,
  fullDate,
  time,
  useOffice,
} from "../lib/context";
import { useDraft } from "../lib/drafts";

export type Proposal = NonNullable<AssistantResult["proposal"]>;
type Props = {
  back: () => void;
  close: () => void;
  open: (p: Proposal) => void;
};
export function DraftList({
  back,
  close,
  open,
  focus,
  work,
  count,
  selected,
}: Props & {
  focus?: string;
  work: ReactNode;
  count: number;
  selected?: string[];
}) {
  const { d, can, go } = useOffice();
  const drafts = d.assistantDrafts
    .filter((r) => !selected || selected.includes(r.id))
    .sort((a, b) => Number(b.id === focus) - Number(a.id === focus));
  function review(r: AssistantDraft) {
    close();
    go(
      r.kind === "event"
        ? { view: "schedule", id: r.event, tab: "publish" }
        : { view: "attendance", event: r.event },
    );
  }
  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Button
          variant="subtle"
          onClick={back}
          leftSection={<ArrowLeft size={14} />}
        >
          กลับไปถาม
        </Button>
        <Text size="sm" c="dimmed">
          รุ่น {d.cohort.number} · {drafts.length + count} ร่าง
        </Text>
      </Group>
      <h3>ร่างที่รอตรวจ</h3>
      {work}
      {focus && !drafts.some((r) => r.id === focus) && (
        <Text role="status" size="sm">
          ไม่พบร่างล่าสุดในรายการ กรุณาตรวจหน้าต้นทางก่อนทำซ้ำ
        </Text>
      )}
      {drafts.map((r) => {
        const event = r.kind === "event";
        return (
          <Stack key={r.id} gap={6} className="assistant-review">
            <Text size="xs" c="dimmed">
              {event ? "กิจกรรม · ยังไม่เผยแพร่" : "เช็กชื่อ · ยังไม่เปิดรอบ"} · {r.by}
            </Text>
            <Text fw={600}>{r.title}</Text>
            <Text size="sm">
              {dateTime(r.starts)} – {dateTime(r.ends)} น. · {r.venue}
            </Text>
            <Text size="sm" c="dimmed">
              {event ? "ตรวจรายชื่อก่อนส่งคำเชิญ" : "ผู้ได้รับเชิญ " + r.count + " คน"}
            </Text>
            <Group gap="xs" mt={4}>
              <Button
                variant="default"
                onClick={() => open({ kind: r.kind, id: r.id })}
              >
                แก้ไขร่าง
              </Button>
              {can(event ? "event.publish" : "draft.approve") && (
                <Button
                  onClick={() => review(r)}
                  rightSection={<ArrowRight size={14} />}
                >
                  {event ? "ตรวจรายชื่อเพื่อเผยแพร่" : "ตรวจรายชื่อเพื่อเปิดรอบ"}
                </Button>
              )}
            </Group>
          </Stack>
        );
      })}
    </Stack>
  );
}

export function ProposalEditor({
  actions,
  editEvent,
  publishing,
  edit,
  preparationKey,
  proposal,
  back,
  done,
  source,
}: {
  actions: HTMLElement | null;
  editEvent: Ref<(prompt: string) => (() => void) | undefined>;
  source: string;
  preparationKey?: string;
  publishing: boolean;
  edit: () => void;
  proposal: Proposal;
  back: () => void;
  done: (id: string) => void;
}) {
  const { d, run, busy, q } = useOffice();
  const original = useRef(
    d.assistantDrafts.find((r) => r.id === proposal.id),
  ).current;
  const { kind } = proposal;
  const event = kind === "event";
  const events = d.meetings.filter(
    (m) =>
      m.state === "published" &&
      m.checkin === "waiting" &&
      !m.mirror &&
      !m.shared &&
      d.invites.some((i) => i.event === m.id) &&
      !d.assistantDrafts.some(
        (r) =>
          r.kind === "attendance" && r.event === m.id && r.id !== original?.id,
      ),
  );
  const selected =
    proposal.event ??
    (q.view === "attendance"
      ? q.event
      : q.view === "schedule"
        ? q.id
        : undefined);
  const {
    value: v,
    update,
    reset,
    saved,
  } = useDraft(
    "assistant",
    proposal.id
      ? proposal.id + "." + original?.revision
      : (preparationKey ?? kind),
    {
      title: original?.title ?? proposal.title ?? "",
      venue: proposal.venue ?? original?.venue ?? "",
      type: original?.type ?? proposal.type ?? "event",
      starts: proposal.starts ?? (original ? dateInput(original.starts) : ""),
      ends: proposal.ends ?? (original ? dateInput(original.ends) : ""),
      map: original?.map ?? proposal.map ?? "",
      description: original?.description ?? proposal.description ?? "",
      event:
        original?.event ??
        (events.some((m) => m.id === selected) ? selected! : ""),
    },
  );
  const formId = useId();
  useImperativeHandle(editEvent, () => (prompt) => {
    if (!event) return;
    const edit = prompt
      .trim()
      .replace(/^(?:ช่วย|ขอ|เปลี่ยน|ปรับ|แก้ไข|แก้|เลื่อน|\s)+/, "")
      .replace(/(?:ให้หน่อย|หน่อย|ครับ|ค่ะ)+$/, "")
      .trim();
    if (/ไม่ต้อง|อย่า|ไหม|หรือเปล่า|[?？]/.test(edit)) return;
    const field = edit.match(
      /^(สถานที่(?:และห้อง)?|ห้อง|ชื่อ(?:กิจกรรม)?|รายละเอียด)\s*(?:เป็น|ไปที่|[:：])\s*(.+)$/,
    );
    if (field)
      return () =>
        update({
          [field[1]!.startsWith("ชื่อ")
            ? "title"
            : field[1] === "รายละเอียด"
              ? "description"
              : "venue"]: field[2]!.trim(),
        });
    const clock = edit.match(
      /^(?:เวลา)?\s*(?:เป็น)?\s*([01]?\d|2[0-3])[:.]([0-5]\d)\s*(?:-|–|—|ถึง)\s*([01]?\d|2[0-3])[:.]([0-5]\d)(?:\s*น\.?)?$/,
    );
    if (clock && v.starts && v.ends)
      return () =>
        update({
          starts:
            v.starts.slice(0, 11) + clock[1]!.padStart(2, "0") + ":" + clock[2],
          ends:
            v.ends.slice(0, 11) + clock[3]!.padStart(2, "0") + ":" + clock[4],
        });
  });
  const [error, setError] = useState("");
  const [resumed, restore] = useState(saved);
  const meeting = events.find((m) => m.id === v.event);
  const stale =
    !!proposal.id &&
    (!original ||
      !d.assistantDrafts.some(
        (r) => r.id === proposal.id && r.revision === original.revision,
      ));
  const preview =
    event &&
    publishing &&
    !!v.starts &&
    !!v.ends &&
    v.ends > v.starts &&
    !!v.venue.trim() &&
    !!v.title.trim() &&
    (!v.map || /^https?:\/\/\S+$/i.test(v.map));
  async function save() {
    if (busy || stale) return;
    if (
      event &&
      (!v.title.trim() ||
        !v.venue.trim() ||
        !v.starts ||
        !v.ends ||
        v.ends <= v.starts)
    )
      return setError("กรอกชื่อ สถานที่และเวลาให้ครบ เวลาสิ้นสุดต้องอยู่หลังเวลาเริ่ม");
    if (!event && !meeting) return setError("เลือกกิจกรรมที่ยังไม่เปิดเช็กชื่อ");
    const fields = event
      ? {
          title: v.title.trim(),
          venue: v.venue.trim(),
          type: v.type,
          starts: fromInput(v.starts),
          ends: fromInput(v.ends),
          map: v.map.trim(),
          description: v.description.trim(),
        }
      : { event: v.event };
    const result = await run("draft.save", {
      kind,
      ...fields,
      ...(original && { id: original.id, revision: original.revision }),
    });
    if (result?.id) {
      reset();
      done(result.id);
    } else setError("ยังยืนยันการบันทึกไม่ได้ ตรวจรายละเอียดและสถานะร่างก่อนลองอีกครั้ง");
  }
  return (
    <form
      id={formId}
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <Stack gap="xs" className="proposal-form">
        <Group justify="space-between">
          <Button
            size="compact-sm"
            variant="subtle"
            disabled={busy}
            onClick={back}
            leftSection={<ArrowLeft size={14} />}
          >
            กลับ
          </Button>
        </Group>
        <div>
          <h3 className="ask-answer-title">
            {preview ? "ตรวจร่าง" : original ? "แก้ไขร่าง" : "เตรียมร่าง"}
            {event ? "กิจกรรม" : "รอบเช็กชื่อ"}
          </h3>
          <Text c="dimmed" size="sm">
            รุ่น {d.cohort.number} ·{" "}
            {event
              ? "เวลาไทย · สมาชิกยังไม่เห็นร่าง"
              : "ยังไม่เปิดรอบจนกว่าเจ้าหน้าที่จะอนุมัติ"}
          </Text>
        </div>
        {source && !resumed && (
          <Text size="sm" c="dimmed" className="proposal-source">
            {source}
          </Text>
        )}
        {resumed && (
          <Group>
            <Text size="sm">กู้ข้อมูลที่กรอกค้างไว้แล้ว</Text>
            <Button
              size="xs"
              variant="default"
              onClick={() => {
                reset();
                restore(false);
              }}
            >
              ใช้ค่าเริ่มต้น
            </Button>
          </Group>
        )}
        {preview ? (
          <div className="ask-event">
            <strong>{v.title}</strong>
            <dl>
              <div>
                <dt>ประเภท</dt>
                <dd>
                  {v.type === "network"
                    ? "Networking"
                    : v.type === "class"
                      ? "ชั้นเรียน"
                      : "กิจกรรม"}
                </dd>
              </div>
              <div>
                <dt>วันและเวลา</dt>
                <dd>
                  {fullDate(fromInput(v.starts))} {time(fromInput(v.starts))} –{" "}
                  {v.ends.slice(0, 10) !== v.starts.slice(0, 10) &&
                    fullDate(fromInput(v.ends)) + " "}
                  {time(fromInput(v.ends))} น.
                </dd>
              </div>
              <div>
                <dt>สถานที่</dt>
                <dd>{v.venue}</dd>
              </div>
              {v.map && (
                <div>
                  <dt>แผนที่</dt>
                  <dd>{v.map}</dd>
                </div>
              )}
              {v.description && (
                <div>
                  <dt>รายละเอียด</dt>
                  <dd>{v.description}</dd>
                </div>
              )}
            </dl>
          </div>
        ) : event ? (
          <>
            <SimpleGrid
              type="container"
              cols={{ base: 1, "420px": 2 }}
              spacing="xs"
            >
              <TextInput
                required
                label="ชื่อกิจกรรม"
                maxLength={160}
                value={v.title}
                onChange={(e) => update({ title: e.target.value })}
                placeholder="เช่น Executive Roundtable"
              />
              <AdminSelect
                label="ประเภท"
                value={v.type}
                onChange={(type) => update({ type })}
                data={[
                  { value: "event", label: "กิจกรรม" },
                  { value: "class", label: "ชั้นเรียน" },
                  { value: "network", label: "Networking" },
                ]}
              />
            </SimpleGrid>
            <SimpleGrid
              type="container"
              cols={{ base: 1, "522px": 2 }}
              spacing="xs"
            >
              <AdminDate
                label="เริ่ม (เวลาไทย)"
                required
                withTime
                value={v.starts}
                onChange={(starts) => update({ starts })}
              />
              <AdminDate
                label="สิ้นสุด (เวลาไทย)"
                required
                withTime
                value={v.ends}
                onChange={(ends) => update({ ends })}
              />
            </SimpleGrid>
            <TextInput
              label="สถานที่และห้อง"
              required
              maxLength={200}
              value={v.venue}
              onChange={(e) => update({ venue: e.target.value })}
            />
            <Disclosure
              summary="รายละเอียดและแผนที่"
              open={!!(v.map || v.description)}
            >
              <Stack gap="xs">
                <TextInput
                  label="ลิงก์แผนที่"
                  type="url"
                  maxLength={600}
                  value={v.map}
                  onChange={(e) => update({ map: e.target.value })}
                />
                <Textarea
                  label="รายละเอียด"
                  minRows={2}
                  autosize
                  maxRows={5}
                  maxLength={1500}
                  value={v.description}
                  onChange={(e) => update({ description: e.target.value })}
                />
              </Stack>
            </Disclosure>
          </>
        ) : events.length ? (
          <>
            <AdminSelect
              required
              label="กิจกรรมที่ประกาศแล้ว"
              data={[
                { value: "", label: "เลือกนัดที่ยังไม่เปิดรอบ" },
                ...events.map((m) => ({
                  value: m.id,
                  label: m.title + " · " + dateTime(m.starts),
                })),
              ]}
              value={v.event}
              onChange={(id) => update({ event: id })}
            />
            {meeting && (
              <Text size="sm">
                {meeting.venue} · ผู้ได้รับเชิญ{" "}
                {d.invites.filter((i) => i.event === meeting.id).length} คน
              </Text>
            )}
          </>
        ) : (
          <Text size="sm">
            ยังไม่มีนัดในรุ่นนี้ที่พร้อมสร้างร่าง ตรวจร่างเดิมหรือตารางกิจกรรม
            นัดร่วมหลายรุ่นให้เปิดจากหน้าเช็กชื่อ
          </Text>
        )}
        {stale ? (
          <Text role="alert" c="red">
            ร่างนี้เปลี่ยนแล้ว กรุณากลับไปเปิดฉบับล่าสุด
          </Text>
        ) : (
          error && (
            <Text role="alert" c="red">
              {error}
            </Text>
          )
        )}
        {publishing && (
          <Text role="status" size="sm">
            ตรวจรายละเอียดแล้วกดบันทึกร่าง เลือกรายชื่อและยืนยันอีกครั้งก่อน
            {event ? "เผยแพร่" : "เปิดรอบ"}
          </Text>
        )}
        {actions &&
          createPortal(
            <Group className="proposal-footer" justify="flex-end" gap="xs">
              {preview ? (
                <Button variant="default" disabled={busy} onClick={edit}>
                  แก้ไขร่าง
                </Button>
              ) : (
                <Button
                  variant="default"
                  disabled={busy}
                  onClick={() => {
                    reset();
                    back();
                  }}
                >
                  ยกเลิกการแก้ไข
                </Button>
              )}
              <Button
                type="submit"
                form={formId}
                disabled={stale || (!event && !meeting)}
                loading={busy}
              >
                {publishing
                  ? event
                    ? "บันทึกร่างเพื่อตรวจผู้รับ"
                    : "บันทึกร่างเพื่อตรวจรายชื่อ"
                  : "บันทึกร่าง"}
              </Button>
            </Group>,
            actions,
          )}
      </Stack>
    </form>
  );
}
