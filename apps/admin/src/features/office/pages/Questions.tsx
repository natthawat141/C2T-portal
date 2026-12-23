import { AdminSelect } from "@/components/ui/AdminSelect";
import { AdminDate } from "@/components/ui/AdminDate";
import {
  TextInput,
  Textarea,
  Checkbox,
  Radio,
  Anchor as MantineAnchor,
  Fieldset,
} from "@mantine/core";

import { visible, formatAnswers } from "../lib/survey";
import { useState, useLayoutEffect, useRef, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, ChevronRight } from "lucide-react";
import type { Answer, Question, Poll } from "@c2t/types/office";
import { useOffice, byId, dateTime, label } from "../lib/context";
import { useDraft, draftExists } from "../lib/drafts";
import { Badge, Button } from "../components/Controls";

export type Lang = "th" | "zh" | "en";
const words = {
  th: [
    "คุณอาจข้ามข้อนี้ได้",
    "ขอให้ RM ติดต่อกลับ",
    "เรื่องที่ต้องการให้ช่วยและเวลาที่สะดวก",
    "ส่งคำตอบ",
    "เฉพาะทีมหลักสูตรที่ได้รับสิทธิ์อ่านคำตอบได้ RM เห็นเฉพาะสถานะและคำขอให้ติดต่อ",
    "ไม่แสดงชื่อผู้ตอบ ทีมหลักสูตรอ่านคำตอบหลังปิดเมื่อมีผู้ตอบ 5 คนขึ้นไป โปรดหลีกเลี่ยงข้อมูลที่ระบุตัวคุณ",
    "เก็บร่างในแท็บนี้แล้ว",
    "เลือกอย่างน้อยหนึ่งข้อ",
    "เวลาไทย",
    "กรอกข้อบังคับให้ครบ",
    "ดูตัวอย่างเท่านั้น",
    "ตอบครบได้คะแนนเสริมตามเกณฑ์ของรุ่น การขอติดต่อและเนื้อหาคำตอบไม่มีผลต่อคะแนน",
  ],
  zh: [
    "可跳过",
    "请我的 RM 联系我",
    "希望获得的帮助和方便联系的时间",
    "提交",
    "仅授权的课程团队可查看回答。客户经理仅可查看提交状态和您的回电请求。",
    "不显示姓名。问卷结束且至少有五份答复后，课程团队方可查看。请勿填写身份信息。",
    "草稿已保存在当前标签页",
    "请至少选择一项",
    "泰国时间",
    "请完成必填项",
    "仅供预览",
    "完成问卷可按课程规则获得加分，与意见和回电请求无关。",
  ],
  en: [
    "Optional",
    "Ask my RM to contact me",
    "How can we help and when can we reach you?",
    "Submit",
    "Only authorised programme staff can read answers. Your RM sees completion and any request you send.",
    "Your name is withheld. Programme staff see answers after closing with at least five responses. Avoid identifying details.",
    "Draft saved in this tab",
    "Choose at least one option",
    "Thailand time",
    "Complete all required questions",
    "Preview only",
    "Participation may earn credit under your cohort rules. Your opinion and contact preference never affect your score.",
  ],
};
export function AnswerDetail({ s, answer }: { s: Poll; answer: Answer }) {
  return (
    <div className="survey-detail">
      {s.questions?.map((item, i) => (
        <div key={item.id}>
          <div>
            {i + 1}. {item.title}
          </div>
          <p>{formatAnswers(item, answer)}</p>
        </div>
      ))}
    </div>
  );
}

export function Questionnaire({
  s,
  preview = false,
}: {
  s: Poll;
  preview?: boolean;
}) {
  const { d, busy, run } = useOffice();
  const [lang, setLang] = useState<Lang>(
    d.context.role === "M" &&
      d.people[0]?.language === "zh" &&
      s.questions?.some((item) => item.translations?.zh)
      ? "zh"
      : "th",
  );
  const strings = words[lang];
  const blank = {
    values: {} as Record<string, string[]>,
    request: "",
    callback: false,
  };
  const local = useDraft("answer", s.id, blank);
  const [test, setTest] = useState(blank);
  const value = preview ? test : local.value;
  function update(patch: Partial<typeof value>) {
    if (preview) setTest({ ...test, ...patch });
    else local.update(patch);
  }
  const [error, mark] = useState("");
  const values: Record<string, string[]> = {};
  const qs = (s.questions || []).filter((q) => {
    if (!visible(q, values)) return false;
    values[q.id] = value.values[q.id] || [];
    return true;
  });
  const set = (q: Question, v: string[]) => {
    update({ values: { ...values, [q.id]: v } });
    mark("");
  };
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (preview || busy) return;
    const miss = qs.find(
      (q) => q.required && !values[q.id]?.some((x) => x.trim()),
    );
    if (miss) {
      mark(miss.id);
      document.getElementById("answer-" + miss.id)?.focus();
      return;
    }
    const callback = !s.confidential && value.callback;
    const opt = { callback, request: callback ? value.request.trim() : "" };
    const res = s.legacy
      ? await run("member.survey", {
          ...opt,
          event: s.event,
          text: values.legacy?.[0],
        })
      : await run("poll.respond", { ...opt, id: s.id, values });
    if (res) local.reset();
  }
  return (
    <form className="survey-form" lang={lang} onSubmit={submit}>
      <div className="survey-line">
        <h3>{s.title || "แบบสำรวจ"}</h3>
        <AdminSelect
          aria-label="ภาษาแบบสำรวจ"
          value={lang}
          onChange={(nextValue) => setLang(nextValue as Lang)}
          data={[
            { value: "th", label: "ไทย" },
            { value: "zh", label: "中文" },
            { value: "en", label: "English" },
          ]}
        />
      </div>
      {s.purpose && <p>{s.purpose}</p>}
      <p className="survey-help">{strings[s.confidential ? 5 : 4]}</p>
      {!!s.credit && (
        <p className="survey-help">
          +{s.credit} · {strings[11]}
        </p>
      )}
      {qs.map((q, index) => {
        const title = (lang !== "th" && q.translations?.[lang]) || q.title;
        const v = values[q.id] || [];
        const Choice = q.type === "multiple" ? Checkbox : Radio;
        const multiple = q.type === "multiple",
          rating = q.type === "rating";
        return (
          <Fieldset
            unstyled
            legend={
              <>
                {index + 1}. {title}{" "}
                {q.required ? (
                  <span aria-label="จำเป็น" className="survey-required">
                    *
                  </span>
                ) : (
                  <small>({strings[0]})</small>
                )}
              </>
            }
            key={q.id}
            tabIndex={-1}
            id={"answer-" + q.id}
          >
            {q.type === "text" ? (
              <Textarea
                aria-label={title}
                rows={3}
                maxLength={2500}
                value={v[0] || ""}
                onChange={(e) => set(q, [e.target.value])}
              />
            ) : ["date", "datetime", "short"].includes(q.type) ? (
              <>
                {q.type === "short" ? (
                  <TextInput
                    aria-label={title}
                    maxLength={250}
                    value={v[0] || ""}
                    onChange={(e) => set(q, [e.currentTarget.value])}
                  />
                ) : (
                  <AdminDate
                    aria-label={title}
                    withTime={q.type === "datetime"}
                    value={v[0] || ""}
                    onChange={(val) => set(q, [val])}
                  />
                )}
                {q.type === "datetime" && <small>{strings[8]}</small>}
              </>
            ) : (
              <div className={rating ? "survey-scale" : "survey-choice"}>
                {(rating ? ["1", "2", "3", "4", "5"] : q.options).map(
                  (option, i) => (
                    <label key={i}>
                      <Choice
                        name={q.id}
                        value={option}
                        checked={v.includes(option)}
                        onChange={(e) =>
                          set(
                            q,
                            multiple
                              ? e.target.checked
                                ? [...v, option]
                                : v.filter((x) => x !== option)
                              : [option],
                          )
                        }
                      />
                      <span>
                        {(lang !== "th" && q.optionLabels?.[lang]?.[i]) ||
                          option}
                      </span>
                    </label>
                  ),
                )}
              </div>
            )}
            {!q.required &&
              v.length > 0 &&
              ["rating", "single"].includes(q.type) && (
                <MantineAnchor
                  component="button"
                  type="button"
                  className="op-link"
                  onClick={() => set(q, [])}
                >
                  {lang === "th"
                    ? "ล้างคำตอบ"
                    : lang === "en"
                      ? "Clear"
                      : "清除"}
                </MantineAnchor>
              )}
            {error === q.id && (
              <div role="alert" className="survey-required">
                {multiple ? strings[7] : strings[9]}
              </div>
            )}
          </Fieldset>
        );
      })}
      {!s.confidential && (
        <div className="survey-contact">
          <label>
            <Checkbox
              type="checkbox"
              checked={value.callback}
              onChange={(e) => update({ callback: e.target.checked })}
            />
            {strings[1]}
          </label>
          {value.callback && (
            <label>
              {strings[2]}
              <Textarea
                required
                maxLength={1000}
                value={value.request}
                onChange={(e) => update({ request: e.target.value })}
              />
            </label>
          )}
        </div>
      )}
      <div className="survey-line">
        <small role="status">
          {preview ? strings[10] : local.saved ? strings[6] : ""}
        </small>
        <Button type="submit" kind="primary" disabled={preview || busy}>
          {strings[3]}
        </Button>
      </div>
    </form>
  );
}
export function MySurveys() {
  const { d, q, patch } = useOffice();
  const selected = byId(d.surveys, q.id);
  const anchor = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    if (!selected?.id) return;
    anchor.current?.scrollIntoView({ block: "start" });
    if (selected.submitted) anchor.current?.focus({ preventScroll: true });
  }, [selected?.id, selected?.submitted]);
  const rows = d.surveys
    .slice()
    .sort(
      (a, b) =>
        Number(b.status === "open" && !b.submitted) -
          Number(a.status === "open" && !a.submitted) ||
        a.deadline.localeCompare(b.deadline),
    );
  if (!rows.length) return null;
  return (
    <>
      <h2 ref={anchor} tabIndex={-1} style={{ scrollMarginTop: 16 }}>
        แบบสำรวจ
      </h2>
      {selected ? (
        <section>
          <Button
            kind="quiet"
            icon={ArrowLeft}
            onClick={() => patch({ id: undefined })}
          >
            ทุกแบบสำรวจ
          </Button>
          <div className="survey-line">
            <small>{byId(d.meetings, selected.event)?.title}</small>
            <small>ปิดรับ {dateTime(selected.deadline)} น.</small>
          </div>
          {selected.submitted ? (
            <>
              <h3>{selected.title}</h3>
              <p className="survey-line survey-received" role="status">
                <CheckCircle2 size={16} /> ส่งคำตอบเรียบร้อย{" "}
                {selected.answers[0]?.at
                  ? dateTime(selected.answers[0].at)
                  : ""}
              </p>
              {selected.answers[0] && (
                <AnswerDetail s={selected} answer={selected.answers[0]} />
              )}
              {selected.confidential && (
                <small>ปิดการแสดงคำตอบย้อนหลังเพื่อรักษาความลับ</small>
              )}
            </>
          ) : selected.status === "open" ? (
            <Questionnaire key={selected.id} s={selected} />
          ) : (
            <Badge value={selected.status}>{label(selected.status)}</Badge>
          )}
        </section>
      ) : (
        rows.map((s) => (
          <section key={s.id} className="survey-line">
            <div>
              <h3>{s.title}</h3>
              <small>
                {byId(d.meetings, s.event)?.title} · {s.questions?.length} ข้อ
              </small>
              <br />
              <small>ปิดรับ {dateTime(s.deadline)} น.</small>
            </div>
            <Button
              kind={s.status === "open" && !s.submitted ? "primary" : ""}
              onClick={() => patch({ id: s.id })}
            >
              {s.submitted
                ? "ส่งแล้ว"
                : s.status !== "open"
                  ? label(s.status)
                  : draftExists(
                        d.context.id,
                        d.context.grant,
                        d.context.cohort,
                        "answer",
                        s.id,
                      )
                    ? "ตอบต่อ"
                    : "ตอบแบบสำรวจ"}
              <ChevronRight size={14} />
            </Button>
          </section>
        ))
      )}
    </>
  );
}
