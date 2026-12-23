import { AdminSelect } from "@/components/ui/AdminSelect";
import { Disclosure } from "@/components/ui/Disclosure";
import { AdminDate } from "@/components/ui/AdminDate";
import {
  TextInput,
  Textarea,
  Checkbox,
  NumberInput,
  Anchor as MantineAnchor,
} from "@mantine/core";
import { audiences } from "../lib/survey";
import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eye,
  PenLine,
  Plus,
  Trash2,
} from "lucide-react";
import type { Poll, Question } from "@c2t/types/office";
import {
  byId,
  useOffice,
  fromInput,
  dateInput,
  future,
  day,
} from "../lib/context";
import { useDraft } from "../lib/drafts";
import { Button, Header, IconButton } from "../components/Controls";
import { Questionnaire } from "./Questions";

const kinds = {
  rating: "ระดับ 1–5",
  single: "เลือกหนึ่งข้อ",
  multiple: "เลือกได้หลายข้อ",
  short: "ข้อความสั้น",
  text: "ข้อความยาว",
  date: "วันที่",
  datetime: "วันและเวลา",
};
type Item = ReturnType<typeof question>;
function question(
  type: Question["type"] = "short",
  title = "",
  zh = "",
  en = "",
  required = false,
) {
  return {
    id: crypto.randomUUID() as string,
    type,
    title,
    zh,
    en,
    required,
    choices: "",
    choicesEn: "",
    choicesZh: "",
    depends: "",
    equals: "",
  };
}
function templates(name: string) {
  const satisfaction = question(
    "rating",
    "กิจกรรมครั้งนี้มีประโยชน์กับคุณเพียงใด",
    "这次活动对您有多大帮助？",
    "How useful was this session?",
    true,
  );
  const business = question(
    "text",
    "คุณอยากรู้จักใครหรือทำธุรกิจอะไรต่อ",
    "您希望与谁交流或开展什么业务？",
    "Who would you like to meet or do business with?",
  );
  const topics = {
    ...question(
      "multiple",
      "คุณสนใจเรื่องใดบ้าง",
      "您对哪些主题感兴趣？",
      "Which topics interest you?",
      true,
    ),
    choices: "การลงทุน\nเครือข่ายธุรกิจ\nตลาดไทย\nอื่น ๆ",
    choicesZh: "投资\n商务交流\n泰国市场\n其他",
    choicesEn: "Investment\nNetworking\nThailand market\nOther",
  };
  if (name === "before")
    return {
      title: "ก่อนเข้าร่วมกิจกรรม",
      purpose: "เตรียมเนื้อหาและหัวข้อให้ตรงกับสิ่งที่สมาชิกอยากรู้",
      questions: [
        topics,
        {
          ...question(
            "short",
            "ระบุหัวข้ออื่นที่สนใจ",
            "请输入其他主题",
            "Other topic",
          ),
          depends: topics.id,
          equals: "อื่น ๆ",
        },
        business,
      ],
    };
  if (name === "later")
    return {
      title: "ติดตามผลหลังดูงาน",
      purpose: "ดูว่าการพบกันครั้งนี้ช่วยสร้างความร่วมมืออย่างไร",
      questions: [
        {
          ...question(
            "single",
            "หลังดูงานได้คุยกันต่อหรือยัง",
            "活动后是否继续交流？",
            "Did you reconnect after the visit?",
            true,
          ),
          choices: "นัดแล้ว\nกำลังติดต่อ\nยังไม่ได้คุย",
          choicesEn: "Meeting booked\nIn touch\nNot yet",
          choicesZh: "已预约\n正在联系\n尚未联系",
        },
        business,
      ],
    };
  return {
    title: "หลังจบกิจกรรม",
    purpose: "นำความคิดเห็นไปปรับเวลา เนื้อหา และกิจกรรมครั้งถัดไป",
    questions: [
      satisfaction,
      question(
        "text",
        "ครั้งหน้าควรปรับอะไร",
        "下次应改进什么？",
        "What should we improve next time?",
      ),
      business,
    ],
  };
}
const choices = (s: string) =>
  s
    .split("\n")
    .map((t) => t.trim())
    .filter(Boolean);
const hasChoices = (q: Item) => ["single", "multiple"].includes(q.type);
const convert = (q: Item): Question => ({
  id: q.id,
  title: q.title,
  type: q.type,
  required: q.required,
  options: hasChoices(q) ? choices(q.choices) : [],
  translations: { en: q.en, zh: q.zh },
  optionLabels: { en: choices(q.choicesEn), zh: choices(q.choicesZh) },
  condition: q.depends ? { id: q.depends, value: q.equals } : undefined,
});
function inspect(items: Item[]) {
  for (const [index, q] of items.entries()) {
    const fail = (message: string) => "ข้อ " + (index + 1) + " · " + message;
    if (!q.title.trim()) return fail("ระบุคำถาม");
    const list = choices(q.choices);
    if (
      hasChoices(q) &&
      (list.length < 2 ||
        list.length > 20 ||
        new Set(list).size !== list.length)
    )
      return fail("ใส่ 2–20 ตัวเลือก บรรทัดละหนึ่งตัวเลือกและไม่ซ้ำกัน");
    if (
      hasChoices(q) &&
      [q.choicesEn, q.choicesZh].some(
        (x) => choices(x).length && choices(x).length !== list.length,
      )
    )
      return fail("คำแปลตัวเลือกต้องครบทุกบรรทัด");
    if (
      q.depends &&
      !items
        .slice(0, index)
        .some(
          (p) =>
            p.id === q.depends &&
            hasChoices(p) &&
            choices(p.choices).includes(q.equals),
        )
    )
      return fail("ตรวจเงื่อนไขกับตัวเลือกในข้อก่อนหน้า");
  }
  return "";
}
export function SurveyEditor({
  original,
  copy,
}: {
  original?: Poll;
  copy: boolean;
}) {
  const { d, q, go, busy, run, edit } = useOffice();
  const prev = copy ? undefined : original;
  const meetings = d.meetings.filter(
    (e) => e.state !== "cancelled" && !e.mirror,
  );
  const initial = {
    title: (original?.title || "") + (copy ? " (สำเนา)" : ""),
    purpose: original?.purpose || "",
    event: q.event || original?.event || "",
    audience: original?.audience || "invited",
    group: prev?.group || "",
    starts: prev?.starts || "",
    deadline: prev?.deadline || future(72),
    credit: String(original?.credit || 0),
    confidential: original?.confidential || false,
    revision: prev?.version,
    questions: original?.questions?.map((item) => ({
      ...question(
        item.type,
        item.title,
        item.translations?.zh,
        item.translations?.en,
        item.required,
      ),
      id: item.id,
      choices: item.options.join("\n"),
      choicesEn: item.optionLabels?.en.join("\n") || "",
      choicesZh: item.optionLabels?.zh.join("\n") || "",
      depends: item.condition?.id || "",
      equals: item.condition?.value || "",
    })) || [question("rating", "", "", "", true)],
  };
  const {
    value: v,
    update,
    reset,
    saved,
  } = useDraft(
    "survey-design",
    [q.kind, original?.id, q.event].join("."),
    initial,
  );
  const [preview, show] = useState(false);
  const [error, setError] = useState("");
  const [focus, select] = useState(0);
  const event = byId(meetings, v.event);
  const items = v.questions;
  const list = { view: "surveys" as const, event: q.event, id: original?.id };
  const message = inspect(items);
  const test: Poll = {
    ...v,
    id: "preview",
    questions: items.map(convert),
    question: items[0]?.title || "",
    status: "draft",
    recipients: 0,
    completed: 0,
    callback: 0,
    answers: [],
    credit: Number(v.credit),
  };
  const change = (i: number, patch: Partial<Item>) => {
    update({
      questions: items.map((x, k) => (k === i ? { ...x, ...patch } : x)),
    });
    setError("");
  };
  const jump = (i: number) => {
    select(i);
    requestAnimationFrame(() =>
      document.getElementById("sq-" + i)?.scrollIntoView({ block: "center" }),
    );
  };
  function rearrange(
    i: number,
    type: "copy" | "remove" | "up" | "down" | "add",
  ) {
    const next = [...items];
    let to = i;
    if (type === "copy" || type === "add") {
      to = i + 1;
      next.splice(
        to,
        0,
        type === "copy"
          ? { ...items[i]!, id: crypto.randomUUID() }
          : question(),
      );
    }
    if (type === "remove") {
      next.splice(i, 1);
      to = Math.min(next.length - 1, i);
    }
    if (type === "up" || type === "down") {
      to = i + (type === "up" ? -1 : 1);
      next.splice(to, 0, ...next.splice(i, 1));
    }
    update({ questions: next });
    jump(to);
  }
  function apply(name: string) {
    if (!name) return;
    const ins = () => {
      update(templates(name));
      jump(0);
      setError("");
      return true;
    };
    if (v.title || items.some((x) => x.title || x.choices))
      edit({
        title: "เปลี่ยนคำถามเป็นแม่แบบ",
        note: "แทนที่ชื่อ วัตถุประสงค์และคำถามในร่างนี้ เก็บกิจกรรมและผู้รับที่เลือกไว้",
        submit: "ใช้แม่แบบ",
        save: ins,
      });
    else ins();
  }
  async function save() {
    if (
      !event ||
      !v.title.trim() ||
      !v.purpose.trim() ||
      !v.deadline ||
      (v.audience === "group" && !v.group)
    )
      return setError("กรอกชื่อ วัตถุประสงค์ กิจกรรม ผู้รับ และวันปิดรับให้ครบ");
    if (message) return setError(message);
    if (
      Date.parse(v.deadline) <= Date.now() ||
      (v.starts &&
        (Date.parse(v.starts) <= Date.now() || v.starts >= v.deadline))
    )
      return setError("ตรวจวันเวลาเปิดและปิดรับ ต้องอยู่ในอนาคตและปิดหลังเปิด");
    const r = await run("poll.save", {
      ...v,
      id: prev?.id,
      questions: items.map((t) =>
        hasChoices(t) ? t : { ...t, choices: "", choicesEn: "", choicesZh: "" },
      ),
    });
    if (r) {
      reset();
      go(
        { ...list, id: r.id, event: q.event === v.event ? v.event : undefined },
        true,
      );
    }
  }
  const conflict = !!prev && prev.version !== v.revision;
  return (
    <>
      <Header
        title={copy ? "คัดลอกแบบสำรวจ" : prev ? "แก้ไขร่าง" : "สร้างแบบสำรวจ"}
        back={list}
      >
        <Button icon={preview ? PenLine : Eye} onClick={() => show(!preview)}>
          {preview ? "กลับไปแก้ไข" : "ดูตัวอย่าง"}
        </Button>
        <Button kind="primary" disabled={busy || conflict} onClick={save}>
          เก็บร่าง
        </Button>
      </Header>
      {(conflict || error || (message && preview)) && (
        <div className="op-alert" role="alert">
          {conflict
            ? "มีการแก้ไขร่างฉบับนี้แล้ว กรุณาตรวจร่างล่าสุดก่อนบันทึก"
            : error || message}
        </div>
      )}
      <div className="scroll-page">
        {preview ? (
          <div className="survey-preview">
            <Questionnaire s={test} preview />
          </div>
        ) : (
          <div className="survey-design">
            <main>
              <div className="survey-line">
                <h2>คำถาม ({items.length})</h2>
                <AdminSelect
                  aria-label="เลือกแม่แบบ"
                  value=""
                  onChange={(nextValue) => apply(nextValue)}
                  data={[
                    { value: "", label: "เลือกแม่แบบ" },
                    { value: "before", label: "ก่อนเรียน" },
                    { value: "after", label: "หลังกิจกรรม" },
                    { value: "later", label: "ติดตามผลดูงาน" },
                  ]}
                />
              </div>
              <label>
                ชื่อแบบสำรวจ
                <TextInput
                  value={v.title}
                  maxLength={160}
                  placeholder="เช่น ประสบการณ์หลังดูงาน ครั้งที่ 2"
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <label>
                วัตถุประสงค์ที่สมาชิกเห็น
                <Textarea
                  rows={2}
                  maxLength={500}
                  value={v.purpose}
                  onChange={(e) => update({ purpose: e.target.value })}
                />
              </label>
              {items.map((item, i) => {
                const earlier = items.slice(0, i).filter(hasChoices);
                const parent = earlier.find((x) => x.id === item.depends);
                return (
                  <div
                    key={item.id}
                    className={"survey-item" + (i === focus ? " editing" : "")}
                    id={"sq-" + i}
                    onFocus={() => select(i)}
                  >
                    <div className="survey-line">
                      <strong>ข้อ {i + 1}</strong>
                      <div className="op-actions">
                        <IconButton
                          title={"ย้ายข้อ " + (i + 1) + " ขึ้น"}
                          icon={ArrowUp}
                          disabled={!i}
                          onClick={() => rearrange(i, "up")}
                        />
                        <IconButton
                          title={"ย้ายข้อ " + (i + 1) + " ลง"}
                          icon={ArrowDown}
                          disabled={i === items.length - 1}
                          onClick={() => rearrange(i, "down")}
                        />
                        <IconButton
                          title={"ทำซ้ำข้อ " + (i + 1)}
                          icon={Copy}
                          disabled={items.length >= 40}
                          onClick={() => rearrange(i, "copy")}
                        />
                        <IconButton
                          title={"ลบข้อ " + (i + 1)}
                          icon={Trash2}
                          disabled={items.length === 1}
                          onClick={() => rearrange(i, "remove")}
                        />
                      </div>
                    </div>
                    <div className="survey-line">
                      <TextInput
                        aria-label={"คำถามข้อ " + (i + 1)}
                        className="survey-grow"
                        placeholder="พิมพ์คำถาม"
                        value={item.title}
                        maxLength={500}
                        onChange={(e) => change(i, { title: e.target.value })}
                      />
                      <AdminSelect
                        aria-label={"ประเภทข้อ " + (i + 1)}
                        value={item.type}
                        onChange={(nextValue) =>
                          change(i, {
                            type: nextValue as Question["type"],
                          })
                        }
                        data={Object.entries(kinds).map(([value, label]) => ({
                          value,
                          label,
                        }))}
                      />
                    </div>
                    {hasChoices(item) && (
                      <label>
                        ตัวเลือก บรรทัดละหนึ่งข้อ
                        <Textarea
                          value={item.choices}
                          maxLength={3000}
                          rows={3}
                          placeholder={"เห็นด้วย\nไม่เห็นด้วย"}
                          onChange={(e) =>
                            change(i, { choices: e.target.value })
                          }
                        />
                      </label>
                    )}
                    <div className="survey-line">
                      <label className="survey-check">
                        <Checkbox
                          type="checkbox"
                          checked={item.required}
                          onChange={(e) =>
                            change(i, { required: e.target.checked })
                          }
                        />
                        บังคับตอบ
                      </label>
                      {(earlier.length > 0 || item.depends) && (
                        <AdminSelect
                          aria-label={"เงื่อนไขข้อ " + (i + 1)}
                          value={item.depends}
                          onChange={(nextValue) =>
                            change(i, { depends: nextValue, equals: "" })
                          }
                          data={[
                            { value: "", label: "ถามทุกคน" },
                            ...earlier.map((x) => ({
                              value: x.id,
                              label:
                                "ถามเมื่อข้อ " + (items.indexOf(x) + 1) + " ตอบ",
                            })),
                          ]}
                        />
                      )}
                      {item.depends && (
                        <AdminSelect
                          aria-label={"คำตอบตามเงื่อนไขข้อ " + (i + 1)}
                          value={item.equals}
                          onChange={(nextValue) =>
                            change(i, { equals: nextValue })
                          }
                          data={[
                            { value: "", label: "เลือกคำตอบ" },
                            ...Array.from(
                              new Set(choices(parent?.choices || "")),
                            ).map((x) => ({
                              value: x,
                              label: x,
                            })),
                          ]}
                        />
                      )}
                    </div>
                    <Disclosure summary={<> คำแปล 中文 / English </>}>
                      {(["zh", "en"] as const).map((l) => (
                        <label key={l}>
                          {l === "zh" ? "ภาษาจีน" : "ภาษาอังกฤษ"}
                          <TextInput
                            aria-label={l + " " + (i + 1)}
                            value={item[l]}
                            maxLength={500}
                            onChange={(e) => change(i, { [l]: e.target.value })}
                          />
                          {hasChoices(item) && (
                            <Textarea
                              aria-label={"ตัวเลือก " + l}
                              placeholder="เรียงตามตัวเลือกภาษาไทย"
                              value={
                                item[l === "zh" ? "choicesZh" : "choicesEn"]
                              }
                              maxLength={3000}
                              onChange={(e) =>
                                change(i, {
                                  [l === "zh" ? "choicesZh" : "choicesEn"]:
                                    e.target.value,
                                })
                              }
                            />
                          )}
                        </label>
                      ))}
                    </Disclosure>
                  </div>
                );
              })}
              <Button
                icon={Plus}
                disabled={items.length >= 40}
                onClick={() => rearrange(items.length - 1, "add")}
              >
                เพิ่มคำถาม
              </Button>
            </main>
            <aside>
              <h3>แจกแบบสำรวจ · รุ่น {d.cohort.number}</h3>
              <label>
                กิจกรรม
                <AdminSelect
                  value={v.event}
                  onChange={(nextValue) => update({ event: nextValue })}
                  data={[
                    { value: "", label: "เลือกกิจกรรม" },
                    ...meetings.map((m) => ({
                      value: m.id,
                      label: day(m.starts) + " · " + m.title,
                    })),
                  ]}
                />
              </label>
              <label>
                ผู้รับ
                <AdminSelect
                  value={v.audience}
                  onChange={(nextValue) =>
                    update({ audience: nextValue as typeof v.audience })
                  }
                  data={Object.entries(audiences).map(([value, label]) => ({
                    value,
                    label,
                  }))}
                />
              </label>
              {v.audience === "group" && (
                <label>
                  กลุ่มที่เผยแพร่แล้ว
                  <AdminSelect
                    value={v.group}
                    onChange={(nextValue) => update({ group: nextValue })}
                    data={[
                      { value: "", label: "เลือกกลุ่ม" },
                      ...d.teams
                        .filter((t) => t.published > 0)
                        .map((t) => ({
                          value: t.id,
                          label: t.name + " · " + t.published + " คน",
                        })),
                    ]}
                  />
                </label>
              )}
              {v.audience === "present" && event?.checkin !== "closed" && (
                <p className="survey-help">ต้องปิดรอบเช็กชื่อก่อนเปิดรับคำตอบ</p>
              )}
              <AdminDate
                label="เริ่มรับอัตโนมัติ (ถ้าตั้งเวลา)"
                withTime
                value={dateInput(v.starts)}
                onChange={(nextValue) =>
                  update({ starts: fromInput(nextValue) })
                }
              />
              <AdminDate
                label="ปิดรับ (เวลาไทย)"
                withTime
                value={dateInput(v.deadline)}
                onChange={(nextValue) =>
                  update({ deadline: fromInput(nextValue) })
                }
              />
              <label className="survey-check">
                <Checkbox
                  type="checkbox"
                  checked={v.confidential}
                  onChange={(e) =>
                    update({ confidential: e.target.checked, credit: "0" })
                  }
                />
                ไม่แสดงชื่อผู้ตอบ
              </label>
              {v.confidential ? (
                <p className="survey-help">
                  ดูผลรวมหลังปิดและตอบอย่างน้อย 5 คน ปิดการติดต่อกลับและคะแนนรายคน
                </p>
              ) : (
                <label>
                  คะแนนเสริมเมื่อส่งครบ (0–10)
                  <NumberInput
                    role="spinbutton"
                    allowDecimal={false}
                    min={0}
                    max={10}
                    value={v.credit}
                    onChange={(nextValue) =>
                      update({ credit: String(nextValue) })
                    }
                  />
                </label>
              )}
              <p className="survey-help">
                เก็บร่างเพื่อตรวจผู้รับก่อนเปิด ระบบจะตรึงรายชื่อในเวลาที่เปิดรับ
              </p>
              {saved && (
                <div className="survey-line">
                  <small>เก็บการแก้ไขในแท็บนี้แล้ว</small>
                  <MantineAnchor
                    component="button"
                    type="button"
                    className="op-link"
                    onClick={() =>
                      edit({
                        title: "ล้างการแก้ไขในแท็บ",
                        note: "ร่างที่บันทึกในระบบจะยังอยู่",
                        submit: "ล้างการแก้ไข",
                        save: () => {
                          reset();
                          setError("");
                          return true;
                        },
                      })
                    }
                  >
                    ล้าง
                  </MantineAnchor>
                </div>
              )}
            </aside>
          </div>
        )}
      </div>
    </>
  );
}
