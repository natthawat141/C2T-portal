import { defaultDealNote } from "@c2t/types/office-language";
import { createPortal } from "react-dom";
import { useState } from "react";
import {
  Checkbox,
  Menu,
  ActionIcon,
  Button,
  Group,
  SimpleGrid,
  UnstyledButton,
  Stack,
  Text,
} from "@mantine/core";
import { ArrowLeft, Ellipsis, Check, ArrowRight } from "lucide-react";
import {
  workForms,
  recordedConsent,
  canPlan,
  type SavedWork,
  type WorkPlan,
} from "@c2t/types/office-plans";
import type { AssistantTurn } from "@c2t/types/office";
import { useOffice, label as statusLabel } from "../lib/context";
import { describeField, planFields, validatePlan } from "../lib/planFields";
import { FieldControl } from "./Controls";

export type ActivePlan = WorkPlan & {
  saved?: SavedWork;
  review: boolean;
  version: number;
};
export function WorkEditor({
  actions,
  plan,
  thread,
  change,
  done,
  back,
}: {
  actions: HTMLElement | null;
  plan: ActivePlan;
  thread?: string;
  change: (v: ActivePlan) => void;
  done: (message: string, turn?: AssistantTurn) => void;
  back: () => void;
}) {
  const { d, run, busy } = useOffice();
  const { kind, values: v, review, saved, version } = plan;
  const [error, fail] = useState("");
  const [attested, setAttested] = useState<WorkPlan["values"]>();
  const allowed = attested === v;
  const attest = (ok: boolean) => setAttested(ok ? v : undefined);
  const offline = kind === "need.refer" && recordedConsent(v);
  const [discarding, drop] = useState(false);
  const form = workForms[kind];
  const fields = planFields(d, plan);
  const course = kind === "course.create" || kind === "course.update";
  const original = saved && d.workDrafts.find((row) => row.id === saved.id);
  const stale =
    !canPlan(d.context, kind) ||
    (saved && saved.revision !== original?.revision);
  const changed = version !== d.version;
  const missing = validatePlan(plan, fields, d);
  const edit = () => {
    fail("");
    drop(false);
    attest(false);
    change({ ...plan, review: false, version: d.version });
  };
  const label = course
    ? (kind === "course.update" && d.cohort.state === "open"
        ? "เผยแพร่การแก้ไขรุ่น "
        : form.verb + " ") + (v.number || d.cohort.number)
    : form.verb;
  const deal = d.deals.find((r) => r.id === v.deal);
  const closing = ["won", "lost"].includes(String(v.stage));
  const member = d.people.find((r) => r.id === v.person);
  const summary =
    kind === "deal.work"
      ? !deal
        ? "ยังระบุดีลไม่ได้ครับ พิมพ์ชื่อสมาชิกหรือเลือกดีลด้านล่าง"
        : !v.stage
          ? "เลือกผลการติดตามก่อนตรวจร่างครับ"
          : !review
            ? deal.name + " · สถานะปัจจุบัน " + statusLabel(deal.stage)
            : closing
              ? "เมื่อยืนยัน ระบบจะปิดคำขอ แจ้งสมาชิกใน Portal และให้ RM เห็นผลการติดตาม มูลค่าดีลจะไม่ถูกนับเป็นรายรับจริง"
              : "RM จะเห็นผลการติดตาม ดีลยังเปิดอยู่"
      : kind === "course.update"
        ? "ปรับรุ่นเดิมโดยเก็บรายชื่อและประวัติไว้ครบ"
        : kind === "event.change"
          ? "ผู้ได้รับเชิญจะเห็นกำหนดการใหม่ แบบสำรวจที่เปิดอยู่ของกิจกรรมนี้จะพักรับคำตอบ"
          : kind === "member.edit"
            ? "ชื่อและข้อมูลติดต่อของสมาชิกจะเปลี่ยนในทุกรุ่น"
            : kind === "score.save"
              ? "บันทึกคะแนนตามที่ผู้บริหารกำหนด สมาชิกจะเห็นหลังประกาศตามนโยบายของรุ่น"
              : kind === "course.create"
                ? "เปิดเป็นรุ่นใหม่แยกจากรุ่นปัจจุบัน ไม่คัดลอกสมาชิกหรือกิจกรรม"
                : kind === "member.access"
                  ? "บันทึกว่าเจ้าหน้าที่แจ้งแล้ว ระบบไม่ส่งข้อความ"
                  : kind === "deal.income"
                    ? "ใช้หลักฐานเงินเข้าจริงของ C2T ตรวจยอดเดิมก่อนยืนยัน"
                    : kind === "need.refer"
                      ? "ส่งเฉพาะขอบเขตและผู้รับที่สมาชิกอนุญาต"
                      : kind === "group.publish"
                        ? "ประกาศกลุ่มปัจจุบันให้ผู้เรียนที่จัดกลุ่มแล้ว " +
                          d.people.filter((m) => m.status === "approved")
                            .length +
                          " คน"
                        : kind === "score.release"
                          ? "ผู้เรียนจะเห็นคะแนนที่ประกาศแล้วของตัวเอง"
                          : kind === "staff.create"
                            ? "ตรวจบัญชีและสิทธิ์ก่อนเปิดให้เข้าถึงข้อมูล"
                            : "ตรวจรายละเอียดก่อนยืนยัน ระบบยังไม่ได้ทำรายการ";
  const set = (key: string, value: unknown) => {
    fail("");
    const values = {
      ...v,
      [key]: Array.isArray(value) ? value.map(String) : String(value ?? ""),
    };
    if (key === "deal" && v.deal && v.deal !== value) {
      for (const key of [
        "value",
        "due",
        "loss",
        "stage",
        "text",
        "income",
        "evidence",
      ])
        delete values[key];
    }
    if (key === "via" && kind === "need.refer") {
      attest(false);
      delete values.need;
      delete values.bd;
      delete values.text;
    }
    if (key === "person" && kind === "member.edit") {
      const m = d.people.find((x) => x.id === value);
      Object.assign(values, {
        name: m?.name ?? "",
        contact: m?.contact ?? "",
        language: m?.language ?? "th",
        company: m?.company ?? "",
        hours: m?.hours ?? "",
      });
    }
    if (key === "event" && kind === "event.change") {
      const e = d.meetings.find((x) => x.id === value);
      Object.assign(values, {
        starts: e?.starts ?? "",
        ends: e?.ends ?? "",
        capacity: String(e?.capacity ?? 0),
        venue: e?.venue ?? "",
      });
    }
    if (key === "event" && fields.some((f) => f.key === "ids")) values.ids = [];
    if (key === "event" && kind === "score.save") values.person = "";
    if (
      key === "stage" &&
      value !== v.stage &&
      (!v.text || v.text === defaultDealNote(String(v.stage)))
    )
      values.text = defaultDealNote(String(value));
    if (key === "stage" && ["won", "lost"].includes(String(value)))
      delete values.due;
    if (key === "stage" && value !== "lost") delete values.loss;
    change({ ...plan, values });
  };
  const ref = saved ? { draftId: saved.id, revision: saved.revision } : {};
  async function save(publish = false) {
    if (
      busy ||
      stale ||
      changed ||
      (publish && (missing || (offline && !allowed)))
    )
      return;
    fail("");
    let draft = saved;
    if (!saved || JSON.stringify(v) !== JSON.stringify(saved.values)) {
      const res = await run("plan.save", { ...ref, kind, values: v }, version);
      if (!res?.id) return fail("บันทึกร่างไม่ได้ ตรวจข้อมูลและสิทธิ์อีกครั้ง");
      draft = {
        kind,
        values: v,
        id: res.id,
        revision: (saved?.revision ?? 0) + 1,
        at: d.now,
      };
      change({ ...plan, saved: draft, review: true });
    } else if (!publish) change({ ...plan, review: true });
    if (publish && draft) {
      const result = await run(
        kind,
        {
          draftId: draft.id,
          revision: draft.revision,
          confirm: true,
          ...(thread && { assistantThread: thread }),
          ...(offline && { confirmPermission: allowed }),
        },
        version,
      );
      if (!result) return fail("ยังยืนยันไม่ได้ ตรวจข้อมูลล่าสุดและสิทธิ์ก่อนลองใหม่");
      done(
        kind === "deal.work" && deal
          ? result.message +
              " · " +
              deal.name +
              " · " +
              show("stage") +
              (v.value ? " · " + show("value") + " บาท" : "") +
              (closing ? "\nบันทึกการแจ้งเตือนสมาชิกใน Portal แล้ว" : "")
          : result.message,
        result.assistantTurn,
      );
    }
  }
  function editField(key: string) {
    edit();
    requestAnimationFrame(() => {
      const input = document.querySelector<HTMLElement>(
        '.ask-work [data-ask-field="' +
          key +
          '"] :is(input:not([type=hidden]),textarea,button)',
      );
      input?.focus();
      input?.scrollIntoView({ block: "nearest" });
    });
  }
  const show = (key: string) => {
    const f = fields.find((field) => field.key === key);
    return f ? describeField(f, v) : "—";
  };
  const changes: Record<string, string | undefined> =
    kind === "member.edit" && member
      ? {
          name: member.name,
          company: member.company,
          contact: member.contact,
          hours: member.hours,
          language: member.language,
        }
      : {};
  const courseNumber = v.number || d.cohort.number;
  return (
    <Stack gap="sm" className="proposal-form">
      <Group justify="space-between" gap="xs" className="ask-draft-nav">
        <Button
          variant="subtle"
          size="compact-sm"
          disabled={busy}
          onClick={back}
          leftSection={<ArrowLeft size={15} />}
        >
          กลับไปถาม
        </Button>
        <Group gap={4}>
          <Text size="sm" c="dimmed">
            {saved ? "บันทึกร่างแล้ว · ฉบับ " + saved.revision : "ยังไม่ได้บันทึกร่าง"}
          </Text>
          {saved && !stale && !discarding && (
            <Menu position="bottom-end">
              <Menu.Target>
                <ActionIcon disabled={busy} size="lg" aria-label="ตัวเลือกร่าง">
                  <Ellipsis size={18} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item color="red" onClick={() => drop(true)}>
                  ทิ้งร่าง
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          )}
        </Group>
      </Group>
      <h3 className="ask-answer-title">
        {review ? "ตรวจร่าง" : "ร่าง"}
        {course
          ? kind === "course.create"
            ? "หลักสูตรใหม่ รุ่น"
            : "หลักสูตร รุ่น"
          : form.title}
        {course ? " " + (v.number || d.cohort.number) : ""}
      </h3>
      {(!course || !review) && !(review && kind === "deal.work" && deal) ? (
        <Text size="sm" c="dimmed">
          {summary}
        </Text>
      ) : null}
      {course && (!d.cohort.starts || kind === "course.create") && !review && (
        <Text size="sm">
          ถ้าไม่ได้ระบุวัน ระบบเสนอช่วงเรียน 16 สัปดาห์ โปรดตรวจวันและจำนวนรับ
        </Text>
      )}
      {stale ? (
        <Text role="alert" c="red">
          ร่างหรือสิทธิ์เปลี่ยนแล้ว กรุณาเปิดรายการใหม่
        </Text>
      ) : (
        <>
          {review ? (
            <Stack gap="xs">
              {kind === "deal.work" && deal ? (
                <div className="ask-deal">
                  <strong>{deal.name}</strong>
                  <Text size="sm" c="dimmed">
                    {deal.topic}
                  </Text>
                  <Group gap="xs" className="ask-transition">
                    <span>{statusLabel(deal.stage)}</span>
                    <ArrowRight size={16} aria-label="เปลี่ยนเป็น" />
                    <strong data-stage={v.stage}>{show("stage")}</strong>
                  </Group>
                  <dl>
                    <div>
                      <dt>มูลค่าดีล</dt>
                      <dd>
                        {deal.value !== undefined &&
                          String(deal.value) !== v.value && (
                            <span>{deal.value.toLocaleString("th-TH")} → </span>
                          )}
                        {v.value
                          ? show("value") + " บาท"
                          : v.stage !== "won" && deal.value !== undefined
                            ? deal.value.toLocaleString("th-TH") + " บาท"
                            : "ไม่ระบุ"}
                      </dd>
                    </div>
                    {v.stage === "lost" && (
                      <div>
                        <dt>เหตุผล</dt>
                        <dd>{show("loss")}</dd>
                      </div>
                    )}
                    <div>
                      <dt>ผลการคุย</dt>
                      <dd>{show("text")}</dd>
                    </div>
                    {!closing && (
                      <div>
                        <dt>นัดติดตาม</dt>
                        <dd>{show("due")}</dd>
                      </div>
                    )}
                  </dl>
                  <Text size="sm">{summary}</Text>
                </div>
              ) : course ? (
                <div className="ask-course">
                  <div className="ask-course-name">
                    <div>
                      <strong>{show("course")}</strong>
                      <span>
                        รุ่น {courseNumber} · {show("label")}
                      </span>
                    </div>
                  </div>
                  <div className="ask-course-data">
                    {(["starts", "ends", "capacity"] as const).map((key, i) => {
                      const title = ["เริ่มหลักสูตร", "สิ้นสุดหลักสูตร", "จำนวนรับ"][i];
                      return (
                        <UnstyledButton
                          key={key}
                          disabled={busy}
                          onClick={() => editField(key)}
                          title={"แก้ไข" + title}
                        >
                          <span>{title}</span>
                          <strong>
                            {show(key)}
                            {key === "capacity" ? " คน" : ""}
                          </strong>
                        </UnstyledButton>
                      );
                    })}
                  </div>
                  <div className="ask-course-note">
                    <span>{summary}</span>
                  </div>
                </div>
              ) : (
                <div className="ask-fields">
                  {fields
                    .filter(
                      (f) =>
                        !(f.key in changes) ||
                        (changes[f.key] ?? "") !== v[f.key],
                    )
                    .map((f) => (
                      <div key={f.key} data-half={!!f.half}>
                        <Text size="sm" c="dimmed">
                          {f.label}
                          {Array.isArray(v[f.key])
                            ? " · " + v[f.key].length + " รายการ"
                            : ""}
                        </Text>
                        <Text
                          size="sm"
                          fw={500}
                          style={{
                            whiteSpace: "pre-wrap",
                            overflowWrap: "anywhere",
                          }}
                        >
                          {f.key in changes && (
                            <>
                              {describeField(f, {
                                [f.key]: changes[f.key] ?? "",
                              })}{" "}
                              →{" "}
                            </>
                          )}
                          {describeField(f, v)}
                        </Text>
                      </div>
                    ))}
                </div>
              )}
              {offline && (
                <Checkbox
                  checked={allowed}
                  onChange={(e) => attest(e.currentTarget.checked)}
                  label="ฉันได้ตรวจสอบแล้วว่าสมาชิกอนุญาตให้ส่งข้อมูลนี้ให้ BD ที่ระบุ"
                />
              )}
              {kind === "need.refer" && !offline && (
                <Text size="sm">
                  ข้อมูลที่อนุญาต · {d.needs.find((x) => x.id === v.need)?.shared}
                </Text>
              )}
              {kind === "deal.income" && (
                <Text size="sm">
                  ยอดรับที่เคยยืนยัน ·{" "}
                  {d.deals
                    .find((x) => x.id === v.deal)
                    ?.income?.toLocaleString("th-TH") ?? "ยังไม่มี"}
                </Text>
              )}
              {kind === "group.publish" &&
                d.teams.map((t) => (
                  <Text size="sm" key={t.id}>
                    {t.name} · {t.count} คน
                  </Text>
                ))}
              {missing && (
                <Text role="alert" c="red" size="sm">
                  {missing}
                </Text>
              )}
            </Stack>
          ) : (
            <SimpleGrid
              cols={{ base: 1, "390px": 2 }}
              type="container"
              spacing="sm"
            >
              {fields.map((f) => (
                <div
                  key={f.key}
                  data-ask-field={f.key}
                  style={f.half ? undefined : { gridColumn: "1 / -1" }}
                >
                  <FieldControl field={f} v={v} set={set} />
                  {f.options && !f.options.length && !f.optional && (
                    <Text size="xs" c="dimmed">
                      ยังไม่มีรายการที่เลือกได้ในรุ่นนี้
                    </Text>
                  )}
                </div>
              ))}
            </SimpleGrid>
          )}
          {changed && (
            <Text c="orange" size="sm" role="alert">
              ข้อมูลรุ่นเปลี่ยนแล้ว ตรวจรายการล่าสุดก่อนยืนยัน
            </Text>
          )}
          {error && (
            <Text c="red" size="sm" role="alert">
              {error}
            </Text>
          )}
          {actions &&
            createPortal(
              discarding ? (
                <Group justify="flex-end" className="proposal-footer">
                  <Text size="sm" w="100%">
                    ทิ้งร่างนี้หรือไม่ ประวัติแชตจะยังอยู่
                  </Text>
                  <Button variant="default" onClick={() => drop(false)}>
                    เก็บไว้
                  </Button>
                  <Button
                    color="red"
                    loading={busy}
                    onClick={async () => {
                      if (await run("plan.discard", ref)) back();
                    }}
                  >
                    ยืนยันทิ้งร่าง
                  </Button>
                </Group>
              ) : (
                <Group gap="xs" justify="flex-end" className="proposal-footer">
                  {changed ? (
                    <Button onClick={edit}>ตรวจข้อมูลล่าสุด</Button>
                  ) : review ? (
                    <>
                      <Button variant="default" onClick={edit} disabled={busy}>
                        แก้ไขร่าง
                      </Button>
                      <Button
                        className={course ? undefined : "ask-confirm"}
                        leftSection={<Check size={16} aria-hidden />}
                        disabled={!!missing || (offline && !allowed)}
                        loading={busy}
                        onClick={() => void save(true)}
                      >
                        {label}
                      </Button>
                    </>
                  ) : (
                    <>
                      <Button
                        variant="default"
                        loading={busy}
                        onClick={() => void save()}
                      >
                        บันทึกร่าง
                      </Button>
                      <Button
                        disabled={busy}
                        onClick={() => change({ ...plan, review: true })}
                      >
                        ตรวจร่าง
                      </Button>
                    </>
                  )}
                </Group>
              ),
              actions,
            )}
        </>
      )}
    </Stack>
  );
}

export function WorkList({
  rows,
  open,
}: {
  rows: SavedWork[];
  open: (r: SavedWork) => void;
}) {
  const { d } = useOffice();
  return (
    <>
      {rows.map((r) => (
        <Stack key={r.id} gap={5} className="assistant-review">
          <Text size="sm" c="dimmed">
            {workForms[r.kind].title} · ร่างส่วนตัว
          </Text>
          <Text fw={500}>
            {d.deals
              .filter((t) => t.id === r.values.deal)
              .map((t) => t.name + " · " + t.topic)[0] ||
              r.values.course ||
              r.values.title ||
              r.values.name ||
              r.values.subject ||
              workForms[r.kind].title}
            {r.values.number ? " · รุ่น " + r.values.number : ""}
          </Text>
          <Group>
            <Button variant="default" onClick={() => open(r)}>
              ตรวจร่างเพื่อยืนยัน
            </Button>
          </Group>
        </Stack>
      ))}
    </>
  );
}
