import { useState } from "react";
import { useSearchParams } from "react-router";
import type { OfficeData, Survey } from "@c2t/types/office";
import { postOfficeMember } from "@/api/officeSession";
import { memberLocale } from "@/i18n/member";
import { useI18n } from "@/i18n";
import { translateGuide } from "@/i18n/guide";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChevronRight } from "lucide-react";
type Props = { d: OfficeData; refresh: () => void };
type Values = Record<string, string[]>;
function SurveyForm({ d, round, refresh }: Props & { round: Survey }) {
  const { language } = useI18n(),
    t = translateGuide(language);
  const [answers, set] = useState<Values>({});
  const [callback, contact] = useState(false);
  const [busy, wait] = useState(false);
  const [error, warn] = useState("");
  const done = round.submitted;
  const saved = round.answers.find((a) => a.person === d.context.id);
  const values: Values = {};
  const questions = (round.questions ?? []).filter((q) => {
    if (q.condition && !values[q.condition.id]?.includes(q.condition.value))
      return false;
    values[q.id] = done
      ? (saved?.values?.[q.id] ?? (saved?.text ? [saved.text] : []))
      : (answers[q.id] ?? []);
    return true;
  });
  return (
    <form
      className="space-y-5"
      onSubmit={async (e) => {
        e.preventDefault();
        if (busy || done) return;
        const missing = questions.find(
          (q) => q.required && !values[q.id].some((x) => x.trim()),
        );
        if (missing) {
          warn(
            t(
              "กรุณาตอบข้อที่จำเป็น",
              "Complete the required questions.",
              "请回答必填问题。",
            ),
          );
          document.getElementById("question-" + missing.id)?.focus();
          return;
        }
        const follow = callback && !round.confidential;
        const opt = {
          callback: follow,
          request: follow ? new FormData(e.currentTarget).get("request") : "",
        };
        wait(true);
        warn("");
        try {
          if (round.legacy)
            await postOfficeMember(d, "member.survey", {
              ...opt,
              event: round.event,
              text: values.legacy?.[0],
            });
          else
            await postOfficeMember(d, "poll.respond", {
              ...opt,
              id: round.id,
              values,
            });
          refresh();
        } catch (e) {
          warn(
            e instanceof Error
              ? e.message
              : t("ยังไม่ส่งคำตอบ", "Unable to submit", "暂未提交"),
          );
        } finally {
          wait(false);
        }
      }}
    >
      <h2 className="text-xl font-semibold">{round.title}</h2>
      {round.purpose && <p>{round.purpose}</p>}
      {round.confidential && (
        <p>
          {t(
            "ไม่ระบุตัวผู้ตอบและไม่แสดงคำตอบย้อนหลัง",
            "Anonymous. Submitted answers are not shown.",
            "匿名问卷，提交后不展示答案。",
          )}
        </p>
      )}
      {done && (
        <p role="status" className="font-medium text-emerald-800">
          {t("ส่งคำตอบแล้ว", "Submitted", "已提交")}
        </p>
      )}
      {(!done || saved) &&
        questions.map((q, i) => {
          const name =
              (language !== "th" && q.translations?.[language]) || q.title,
            choice = values[q.id];
          const update = (v: string[]) => {
            set({ ...answers, [q.id]: v });
            warn("");
          };
          const options =
            q.type === "rating" ? ["1", "2", "3", "4", "5"] : q.options;
          const title = (option: string, index: number) =>
            (language !== "th" && q.optionLabels?.[language]?.[index]) ||
            option;
          return (
            <fieldset
              disabled={busy}
              key={q.id}
              id={"question-" + q.id}
              tabIndex={-1}
              className="space-y-2"
            >
              <legend className="mb-2 font-medium">
                {i + 1}. {name} {q.required ? "*" : ""}
              </legend>
              {done ? (
                <p>
                  {choice
                    .map((o) => title(o, options.indexOf(o)))
                    .join(" · ") || "—"}
                </p>
              ) : q.type === "text" ? (
                <Textarea
                  rows={3}
                  maxLength={2500}
                  aria-label={name}
                  value={choice[0] ?? ""}
                  onChange={(e) => update([e.target.value])}
                />
              ) : ["short", "date", "datetime"].includes(q.type) ? (
                <Input
                  aria-label={name}
                  maxLength={250}
                  type={
                    q.type === "short"
                      ? "text"
                      : q.type === "datetime"
                        ? "datetime-local"
                        : "date"
                  }
                  value={choice[0] ?? ""}
                  onChange={(e) => update([e.target.value])}
                />
              ) : (
                <div
                  className={
                    q.type === "rating"
                      ? "flex flex-wrap justify-between"
                      : "grid"
                  }
                >
                  {options.map((option, j) => (
                    <label
                      key={option}
                      className="flex min-h-11 items-center gap-2"
                    >
                      <input
                        type={q.type === "multiple" ? "checkbox" : "radio"}
                        name={q.id}
                        checked={choice.includes(option)}
                        onChange={(e) =>
                          update(
                            q.type === "multiple"
                              ? e.target.checked
                                ? [...choice, option]
                                : choice.filter((v) => v !== option)
                              : [option],
                          )
                        }
                      />
                      {title(option, j)}
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          );
        })}
      {!done && !round.confidential && (
        <>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              checked={callback}
              onChange={(e) => contact(e.target.checked)}
            />
            {t(
              "ต้องการให้ RM ติดต่อกลับ",
              "Request an RM callback",
              "请客户经理联系我",
            )}
          </label>
          {callback && (
            <label>
              {t(
                "เรื่องที่ต้องการให้ติดต่อ",
                "What would you like to discuss?",
                "需要联系的事宜",
              )}
              <Textarea required name="request" maxLength={1000} />
            </label>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {!done && (
        <Button className="w-full" type="submit" disabled={busy}>
          {t("ส่งคำตอบ", "Submit", "提交")}
        </Button>
      )}
    </form>
  );
}
export function OfficeSurveys({ d, refresh }: Props) {
  const { language } = useI18n(),
    t = translateGuide(language);
  const [params, change] = useSearchParams();
  const event = params.get("event");
  const rows = d.surveys
    .filter((s) => !event || s.event === event)
    .sort(
      (a, b) =>
        Number(b.status === "open" && !b.submitted) -
          Number(a.status === "open" && !a.submitted) ||
        a.deadline.localeCompare(b.deadline),
    );
  const selected =
    rows.find((r) => r.id === params.get("id")) ??
    (event && rows.length === 1 ? rows[0] : undefined);
  return (
    <>
      {(selected || event) && (
        <Button variant="outline" onClick={() => change({})}>
          {t("ทุกแบบสำรวจ", "All surveys", "全部问卷")}
        </Button>
      )}
      {selected && (selected.status === "open" || selected.submitted) ? (
        <SurveyForm
          key={selected.id}
          d={d}
          round={selected}
          refresh={refresh}
        />
      ) : !rows.length ? (
        <p>{t("ยังไม่มีแบบสำรวจ", "No surveys yet", "暂无问卷")}</p>
      ) : (
        <div className="divide-y divide-cuw-line">
          {rows.map((r) => {
            const open = r.status === "open" || r.submitted;
            return (
              <button
                className="flex w-full items-center gap-3 py-4 text-left"
                disabled={!open}
                key={r.id}
                onClick={() => change({ id: r.id })}
              >
                <span className="flex-1">
                  <strong>{r.title}</strong>
                  <span className="block text-sm text-cuw-secondary">
                    {d.meetings.find((x) => x.id === r.event)?.title}
                  </span>
                  <span className="text-sm">
                    {r.submitted
                      ? t("ส่งแล้ว", "Submitted", "已提交")
                      : open
                        ? t("ปิดรับ", "Due", "截止") +
                          " " +
                          new Date(r.deadline).toLocaleString(
                            memberLocale[language],
                            {
                              timeZone: "Asia/Bangkok",
                              dateStyle: "short",
                              timeStyle: "short",
                            },
                          )
                        : t("ปิดรับแล้ว", "Closed", "已关闭")}
                  </span>
                </span>
                {open && <ChevronRight aria-hidden size={18} />}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
}
