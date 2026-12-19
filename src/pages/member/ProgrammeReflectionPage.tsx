import { ChevronDown } from "lucide-react";
import { getAgenda } from "./agenda";
import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router";
import {
  PortalApiError,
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
import { ResourceBody } from "./ProgrammeContent";
import { ProgrammeHeader } from "./ProgrammeHeader";
import { Rating } from "./ProgrammeFeedback";
import { useProgrammeResource } from "./useProgrammeResource";

type Step = "edit" | "success" | "answers";
const steps = ["experience", "needs", "followup"] as const;

function ReflectionForm({
  session,
  saved,
  reload,
}: {
  session: ProgrammeSession;
  saved: ProgrammeReflection | null;
  reload: () => void;
}) {
  const { language } = useI18n();
  const copy = memberCopy[language];
  const t = programmeCopy[language];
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
  const [notice, setNotice] = useState<"idle" | "draft" | "error">("idle");
  const sent = form.status === "submitted";
  const closed =
    !sent &&
    session.reflectionClosesAt &&
    Date.parse(session.reflectionClosesAt) <= Date.now();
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
  const empty = !learning && !needs && !form.contactRequested;
  const leave = (
    <div className="flex flex-wrap gap-2">
      <Button asChild>
        <Link to="/home">{copy.home}</Link>
      </Button>
      <Button variant="outline" asChild>
        <Link to="/chats/rm-concierge">{t.rm}</Link>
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
    if (saving || sent || closed || (status === "submitted" && empty)) return;
    setNotice("idle");
    setSaving(true);
    try {
      setForm(
        await programmeApi.saveReflection(session.id, { ...form, status }),
      );
      if (status === "draft") setNotice("draft");
      else go("success");
    } catch (error) {
      if (error instanceof PortalApiError && error.status === 409) reload();
      else setNotice("error");
    } finally {
      setSaving(false);
    }
  }
  if (closed)
    return (
      <div className="mt-4 space-y-4">
        <p>{t.close}</p>
        {leave}
      </div>
    );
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
                  className="mt-1 font-normal"
                  onChange={(e) => change({ [k]: e.target.value })}
                />
              </label>
            ))}
          </details>
          <label className="flex min-h-12 gap-3 items-center cursor-pointer">
            <input
              className="size-5 accent-cuw-blue"
              type="checkbox"
              checked={form.contactRequested}
              onChange={(e) => change({ contactRequested: e.target.checked })}
            />
            {t.yes}
          </label>
          <p className="text-[15px] text-cuw-secondary">{t.privacy}</p>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              className="min-h-12 w-full"
              disabled={empty}
              onClick={() => void save("submitted")}
            >
              {saving ? copy.loading : copy.reflectionSend}
            </Button>
            <Button
              className="min-h-11 flex-1"
              variant="outline"
              onClick={() => void save("draft")}
            >
              {copy.reflectionSave}
            </Button>
            <Button className="min-h-11 flex-1" variant="ghost" asChild>
              <Link to="/home">{t.later}</Link>
            </Button>
          </div>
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
              {k === "followup" ? (
                <p>{form.contactRequested ? t.yes : t.no}</p>
              ) : (
                <>
                  {k === "experience" && !!form.rating && (
                    <p>{form.rating} / 5</p>
                  )}
                  {!(k === "experience" ? learning : needs) && (
                    <p>{t.skipped}</p>
                  )}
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
                </>
              )}
            </section>
          ))}
          {empty && (
            <div className="space-y-2">
              <p role="status" className="text-cuw-secondary">
                {copy.reflectionEmpty}
              </p>
              <Button asChild variant="outline">
                <Link to="/home">{t.later}</Link>
              </Button>
            </div>
          )}
        </>
      )}
      {step === "success" && (
        <>
          <p role="status">
            {t.feedbackSent} {form.contactRequested ? t.yes : t.no}
          </p>
          <Button variant="outline" onClick={() => go("answers")}>
            {t.answers}
          </Button>
        </>
      )}
      {sent && leave}
      {notice === "draft" && (
        <div className="flex flex-wrap items-center gap-3">
          <p role="status" className="text-cuw-green">
            {copy.reflectionDraft}
          </p>
          <Button variant="link" asChild>
            <Link to="/home">{copy.home}</Link>
          </Button>
        </div>
      )}
      {notice === "error" && (
        <p role="alert" className="text-cuw-red-text">
          {t.retry}
        </p>
      )}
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
      {(saved) => (
        <ReflectionForm
          session={session}
          saved={saved}
          reload={resource.retry}
        />
      )}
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
        description={copy.reflectionSummary}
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
                    · Bangkok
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
