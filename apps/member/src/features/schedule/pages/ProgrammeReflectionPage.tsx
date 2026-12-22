import { toast } from "sonner";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { scheduleCopy } from "../lib/ScheduleCopy";
import { ScheduleLink } from "@/components/layout/ScheduleLink";
import { ChevronDown } from "lucide-react";
import { getAgenda } from "../hooks/agenda";
import { useCallback, useState } from "react";
import { Link, useSearchParams, useNavigate, useLocation } from "react-router";
import {
  PortalApiError,
  sqliteMode,
  programmeApi,
  type ProgrammeReflection,
  type ProgrammeSession,
} from "@/api/portal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { memberCopy, memberLocale } from "@/i18n/member";
import { programmeCopy } from "@/i18n/programme";
import { ResourceBody } from "@/components/common/ResourceBody";
import { ProgrammeHeader } from "../components/ProgrammeHeader";
import { Rating } from "../components/ProgrammeFeedback";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

type Step = "edit" | "success" | "answers";
const steps = ["experience", "needs"] as const;

function ReflectionForm({
  session,
  saved,
}: {
  session: ProgrammeSession;
  saved: ProgrammeReflection | null;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const t = programmeCopy[language];
  const labels = scheduleCopy[language];
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState<ProgrammeReflection>(
    saved ?? {
      learning: "",
      support: "",
      contactRequested: false,
      status: "draft",
    },
  );
  const [step, setStep] = useState<Step>(
    saved?.status === "submitted" ? "answers" : "edit",
  );
  const [saving, setSaving] = useState(false);
  const [expanded, setExpanded] = useState(
    !!(
      saved?.learning ||
      saved?.improvement ||
      saved?.support ||
      saved?.questions
    ),
  );
  const [notice, setNotice] = useState<"idle" | "error" | "closed" | "changed">(
    "idle",
  );
  const sent = form.status === "submitted";
  const closed =
    notice === "closed" ||
    (!sent &&
      !!session.reflectionClosesAt &&
      Date.parse(session.reflectionClosesAt) <= Date.now());
  const fields = {
    learning: copy.reflectionLearning,
    improvement: t.improve,
    support: t.interest,
    questions: t.extra,
  };
  const first = ["learning", "improvement"] as const;
  const second = ["support", "questions"] as const;
  const learning = !!(form.rating || first.some((k) => form[k]?.trim()));
  const needs = second.some((k) => form[k]?.trim());
  const empty = !learning && !needs;
  const dirty =
    !sent &&
    ((form.rating ?? null) !== (saved?.rating ?? null) ||
      [...first, ...second].some(
        (key) => (form[key] ?? "") !== (saved?.[key] ?? ""),
      ));
  const allowNextNavigation = useUnsavedChanges(dirty, labels.unsaved);
  function returnToSource() {
    if (location.state?.previousKey) navigate(-1);
    else navigate("/home", { replace: true });
  }
  const leave = (
    <div className="flex flex-wrap gap-2">
      <Button asChild>
        <Link to="/home">{copy.home}</Link>
      </Button>
      <Button variant="outline" asChild>
        <ScheduleLink to="/chats/rm-concierge">{t.rm}</ScheduleLink>
      </Button>
    </div>
  );
  function change(patch: Partial<ProgrammeReflection>) {
    setForm({ ...form, ...patch });
    setNotice("idle");
  }
  function go(next: Step) {
    setNotice("idle");
    setStep(next);
    requestAnimationFrame(() =>
      document.getElementById("reflection-step")?.focus(),
    );
  }
  async function save(status: ProgrammeReflection["status"]) {
    if (
      saving ||
      sent ||
      closed ||
      notice === "changed" ||
      (status === "submitted" && empty)
    )
      return;
    setNotice("idle");
    setSaving(true);
    try {
      const result = await programmeApi.saveReflection(session.id, {
        ...form,
        status,
        contactRequested: false,
      });
      if (status === "draft") {
        toast.success(copy.reflectionDraft);
        allowNextNavigation();
        returnToSource();
      } else {
        setForm(result);
        go("success");
      }
    } catch (error) {
      // Do not reload the resource on conflict. A new response would discard
      // what the member entered while the deadline or submission changed.
      if (error instanceof PortalApiError && error.status === 409) {
        setNotice(error.code === "reflection_closed" ? "closed" : "changed");
      } else setNotice("error");
    } finally {
      setSaving(false);
    }
  }
  const expandLabel = {
    en: "Add comments",
    th: "เขียนความคิดเห็นเพิ่มเติม",
    zh: "补充意见",
  }[language];
  return (
    <fieldset
      disabled={saving}
      aria-busy={saving}
      className="mt-4 min-w-0 space-y-3 border-t border-cuw-line pt-5 text-base leading-6 text-cuw-navy"
    >
      {step === "edit" ? (
        <>
          <Rating
            value={form.rating}
            onChange={(rating) => change({ rating })}
            weekly
            disabled={closed || notice === "changed"}
          />
          <details
            className="group"
            open={expanded}
            onToggle={(e) => setExpanded(e.currentTarget.open)}
          >
            <summary className="flex cursor-pointer list-none min-h-12 items-center justify-between text-cuw-blue font-medium">
              {expandLabel}
              <ChevronDown
                size={20}
                className="group-open:rotate-180"
                aria-hidden
              />
            </summary>
            {[...first, ...second].map((k) => (
              <label key={k} className="mb-3 block font-medium">
                {fields[k]}
                <Textarea
                  rows={3}
                  maxLength={1000}
                  id={"reflection-" + k}
                  value={form[k] ?? ""}
                  readOnly={closed || notice === "changed"}
                  className="mt-1 font-normal"
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              </label>
            ))}
          </details>
          <p className="text-[15px] text-cuw-secondary">
            {sqliteMode
              ? {
                  th: "ระบบเก็บคำตอบของคุณไว้ในหลักสูตร หน้าจอทีมงานแสดงเฉพาะยอดส่งรวม",
                  en: "Your answers are saved for the programme. Staff see submission counts only.",
                  zh: "系统会保存您的回答，工作人员仅看到提交总数。",
                }[language]
              : labels.answersTo}
          </p>
          {closed || notice === "changed" ? (
            <p role="alert" className="text-cuw-red-text">
              {closed ? labels.closedDraft : labels.changed}
            </p>
          ) : (
            <div className="grid gap-2">
              <Button
                className="h-auto min-h-12 whitespace-normal"
                disabled={empty}
                onClick={() => void save("submitted")}
              >
                {saving ? copy.loading : copy.reflectionSend}
              </Button>
              <Button
                className="h-auto min-h-12 whitespace-normal"
                variant="outline"
                onClick={() => (dirty ? void save("draft") : returnToSource())}
              >
                {dirty ? labels.saveAndReturn : t.later}
              </Button>
            </div>
          )}
          {notice === "error" && (
            <p role="alert" className="text-cuw-red-text">
              {t.retry}
            </p>
          )}
          <ScheduleLink
            className="flex min-h-11 items-center justify-center text-cuw-blue font-medium"
            to="/chats/rm-concierge"
          >
            {t.rm}
          </ScheduleLink>
        </>
      ) : (
        <h2
          id="reflection-step"
          tabIndex={-1}
          className="scroll-mt-24 text-lg font-semibold outline-none"
        >
          {step === "success" ? copy.reflectionSent : t.answers}
        </h2>
      )}
      {step === "answers" && (
        <>
          {steps.map((k) => (
            <section key={k} className="border-t border-cuw-line pt-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{t[k]}</h3>
              </div>
              {k === "experience" && !!form.rating && <p>{form.rating} / 5</p>}
              {!(k === "experience" ? learning : needs) && <p>{t.skipped}</p>}
              {(k === "experience" ? first : second).map(
                (field) =>
                  form[field]?.trim() && (
                    <div key={field} className="mt-2">
                      <p className="text-cuw-secondary">{fields[field]}</p>
                      <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                        {form[field]}
                      </p>
                    </div>
                  ),
              )}
            </section>
          ))}
          {empty && (
            <p className="text-cuw-secondary">{copy.reflectionEmpty}</p>
          )}
        </>
      )}
      {step === "success" && (
        <>
          <p role="status">{t.feedbackSent}</p>
          <Button variant="outline" onClick={() => go("answers")}>
            {t.answers}
          </Button>
        </>
      )}
      {sent && leave}
    </fieldset>
  );
}

function SessionReflection({ session }: { session: ProgrammeSession }) {
  const load = useCallback(
    (signal: AbortSignal) => programmeApi.getReflection(session.id, signal),
    [session.id],
  );
  const resource = useProgrammeResource(load);
  return (
    <ResourceBody resource={resource}>
      {(saved) => <ReflectionForm session={session} saved={saved} />}
    </ResourceBody>
  );
}

export function ProgrammeReflectionPage() {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const resource = useProgrammeResource(programmeApi.listSessions);
  const [params, setParams] = useSearchParams();
  const requestedId = params.get("session");
  const dateFormat = new Intl.DateTimeFormat(memberLocale[language], {
    timeZone: "Asia/Bangkok",
    dateStyle: "medium",
  });

  return (
    <div className="space-y-4 sm:space-y-5">
      <ProgrammeHeader
        title={copy.reflection}
        description={scheduleCopy[language].weeklyPrompt}
      />
      <section
        aria-label={copy.reflection}
        className="rounded-cuw-12 bg-white p-4 sm:p-6 max-w-3xl mx-auto"
      >
        <ResourceBody resource={resource}>
          {(sessions) => {
            const now = Date.now();
            const eligible = [
              ...getAgenda(sessions, [], now).reflections,
              ...sessions
                .filter(
                  (session) =>
                    session.reflectionStatus === "submitted" &&
                    Date.parse(session.endsAt) <= now,
                )
                .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt)),
            ];
            const selected =
              requestedId === null
                ? eligible[0]
                : eligible.find(({ id }) => id === requestedId);

            if (!selected)
              return (
                <p role="status" className="text-cuw-secondary">
                  {
                    {
                      th: "ขณะนี้ไม่มีแบบประเมินนี้ให้ตอบ",
                      en: "This reflection is not available.",
                      zh: "此问卷暂不可用。",
                    }[language]
                  }
                </p>
              );

            const options = eligible.map((session) => ({
              value: session.id,
              label: `${dateFormat.format(Date.parse(session.startsAt))} · ${session.title}`,
            }));
            return (
              <div className="max-w-2xl">
                {options.length === 1 ? (
                  <p className="text-base font-semibold text-cuw-navy [overflow-wrap:anywhere]">
                    {options[0].label}
                  </p>
                ) : (
                  <>
                    <label
                      htmlFor="reflection-session"
                      className="mb-1.5 block text-sm font-semibold text-cuw-navy"
                    >
                      {copy.reflectionSession}
                    </label>
                    <ChoiceSelect
                      id="reflection-session"
                      value={selected.id}
                      onValueChange={(session) => setParams({ session })}
                      options={options}
                    />
                  </>
                )}
                {selected.reflectionClosesAt && (
                  <p className="mt-2 text-sm text-cuw-secondary">
                    {programmeCopy[language].deadline}{" "}
                    {new Intl.DateTimeFormat(memberLocale[language], {
                      timeZone: "Asia/Bangkok",
                      dateStyle: "medium",
                      timeStyle: "short",
                    }).format(Date.parse(selected.reflectionClosesAt))}{" "}
                    <span className="inline-block">
                      {scheduleCopy[language].thaiTime}
                    </span>
                  </p>
                )}
                <SessionReflection key={selected.id} session={selected} />
              </div>
            );
          }}
        </ResourceBody>
      </section>
    </div>
  );
}
