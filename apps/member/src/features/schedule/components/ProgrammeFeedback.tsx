import { enrollmentWarning } from "@/i18n/enrollment";
import { useSession } from "@/state/session";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { scheduleCopy } from "../lib/ScheduleCopy";
import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useScheduleAnchor } from "@/components/layout/ScheduleScroll";
import { communityApi } from "@/api/community";
import {
  programmeApi,
  PortalApiError,
  type Feedback,
  type PreClassQuestion,
} from "@/api/portal";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useI18n } from "@/i18n";
import { programmeCopy } from "@/i18n/programme";
import { CommunityPanel } from "@/components/common/CommunityPanel";
import { ResourceBody } from "@/components/common/ResourceBody";
import { useProgrammeResource } from "@/hooks/useProgrammeResource";

export function Rating({
  value,
  onChange,
  weekly = false,
  disabled = false,
}: {
  value?: number | null;
  onChange: (n: number | null) => void;
  weekly?: boolean;
  disabled?: boolean;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  return (
    <fieldset className="min-w-0 max-w-md" disabled={disabled}>
      <legend className="font-semibold">{weekly ? t.overall : t.rate}</legend>
      <div className="mt-2 grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((n) => (
          <Button
            key={n}
            type="button"
            variant={value === n ? "default" : "outline"}
            className="min-h-12 px-0 rounded-2xl text-lg"
            aria-pressed={value === n}
            onClick={() => onChange(n === value ? null : n)}
          >
            {n}
          </Button>
        ))}
      </div>
      <div className="mt-1 flex justify-between gap-2 text-sm text-cuw-secondary">
        <span>{t.poor}</span>
        <span>{t.great}</span>
      </div>
    </fieldset>
  );
}

type Kind = "preClass" | "feedback" | "network";
type Response = PreClassQuestion | Feedback;

function FeedbackForm({
  kind,
  id,
  saved,
}: {
  kind: Kind;
  id: string;
  saved: Response | null;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  const {
    session: { profile },
  } = useSession();
  const [result, setResult] = useState(saved);
  const [answer, setAnswer] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [consent, setConsent] = useState(false);
  const [status, setStatus] = useState<
    "idle" | "saving" | "error" | "conflict" | "cohort"
  >("idle");
  const heading = useScheduleAnchor(kind);
  const pre = kind === "preClass";
  const valid = pre && consent && !!answer.trim();
  useUnsavedChanges(
    !result && (answer !== "" || anonymous || consent),
    scheduleCopy[language].unsaved,
  );
  // Past ratings remain readable. A completed appointment alone is not an
  // invitation to rate it, and the current contract has no eligibility flag.
  if (!pre && !result) return null;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || status === "saving" || result) return;
    setStatus("saving");
    try {
      setResult(
        await programmeApi.saveQuestion(id, {
          question: answer,
          anonymous,
          consent,
        }),
      );
      setStatus("idle");
    } catch (error) {
      if (
        error instanceof PortalApiError &&
        error.code === "ENROLLMENT_CHANGED"
      )
        setStatus("cohort");
      else if (error instanceof PortalApiError && error.status === 409)
        setStatus("conflict");
      else setStatus("error");
    }
  }
  return (
    <CommunityPanel label={t[kind]}>
      <h2
        id={kind}
        ref={heading}
        tabIndex={-1}
        className="mb-4 scroll-mt-4 text-lg font-semibold text-cuw-navy lg:scroll-mt-24"
      >
        {t[kind]}
      </h2>
      {result ? (
        <div className="space-y-3 text-sm text-cuw-navy">
          <p role="status" className="font-medium text-cuw-green">
            {pre ? t.questionSent : t.feedbackSent}
          </p>
          {"question" in result ? (
            <>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {result.question}
              </p>
              {result.anonymous && <p>{t.anonymous}</p>}
            </>
          ) : (
            <>
              <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                {result.rating} / 5{result.comment && " · " + result.comment}
              </p>
            </>
          )}
          <div className="flex flex-wrap gap-2">
            <Button asChild>
              <Link
                to="/programme?learning=1"
                state={{ learningPanel: "answers" }}
              >
                {t.learning}
              </Link>
            </Button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit}>
          <fieldset
            disabled={status === "saving"}
            className="space-y-4 text-base text-cuw-navy"
          >
            <label className="block font-semibold">
              {t.question}
              <Textarea
                className="mt-2 font-normal"
                rows={4}
                required
                maxLength={1000}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
            </label>
            <div>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  className="size-4 shrink-0 accent-cuw-blue"
                  type="checkbox"
                  checked={anonymous}
                  onChange={(e) => setAnonymous(e.target.checked)}
                />
                {t.anonymous}
              </label>
              <label className="flex min-h-11 items-center gap-3">
                <input
                  className="size-4 shrink-0 accent-cuw-blue"
                  type="checkbox"
                  required
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                />
                {t.consent}
              </label>
              <p className="mt-2 text-cuw-secondary">{t.privacy}</p>
            </div>
            {status === "cohort" && (
              <p role="alert" className="text-cuw-red-text">
                {enrollmentWarning(language, profile?.cohortLabel ?? "")}
              </p>
            )}
            {status === "conflict" && (
              <p role="alert" className="text-cuw-red-text">
                {scheduleCopy[language].changed}
              </p>
            )}
            {status === "error" && (
              <p role="alert" className="text-cuw-red-text">
                {t.retry}
              </p>
            )}
            <Button
              type="submit"
              className="min-h-12 max-sm:w-full"
              disabled={!valid || status === "conflict"}
            >
              {t.sendQuestion}
            </Button>
          </fieldset>
        </form>
      )}
    </CommunityPanel>
  );
}

export function ProgrammeFeedback({ kind, id }: { kind: Kind; id: string }) {
  const load = useCallback(
    (signal: AbortSignal): Promise<Response | null> =>
      kind === "preClass"
        ? programmeApi.getQuestion(id, signal)
        : (kind === "network" ? communityApi : programmeApi).getFeedback(
            id,
            signal,
          ),
    [kind, id],
  );
  const resource = useProgrammeResource(load);
  return (
    <ResourceBody resource={resource}>
      {(saved) => (
        <FeedbackForm key={id + kind} id={id} kind={kind} saved={saved} />
      )}
    </ResourceBody>
  );
}
