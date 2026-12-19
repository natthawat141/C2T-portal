import { useCallback, useState, type FormEvent } from "react";
import { Link } from "react-router";
import { useScheduleAnchor } from "./ScheduleScroll";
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
import { CommunityPanel } from "./CommunityContent";
import { ResourceBody } from "./ProgrammeContent";
import { useProgrammeResource } from "./useProgrammeResource";

export function Rating({
  value,
  onChange,
  weekly = false,
}: {
  value?: number | null;
  onChange: (n: number | null) => void;
  weekly?: boolean;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  return (
    <fieldset className="max-w-md">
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

export function ContactChoice({
  value,
  onChange,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  return (
    <fieldset>
      <legend className="mb-2 font-semibold">{t.contact}</legend>
      {[true, false].map((v) => (
        <label
          key={String(v)}
          className="flex min-h-11 cursor-pointer items-center gap-3"
        >
          <input
            className="size-4 shrink-0 accent-cuw-blue"
            type="radio"
            name="follow-up"
            checked={value === v}
            onChange={() => onChange(v)}
          />
          {v ? t.yes : t.no}
        </label>
      ))}
      <p className="mt-2 text-sm leading-6 text-cuw-secondary">{t.privacy}</p>
    </fieldset>
  );
}

type Kind = "preClass" | "feedback" | "network";
type Response = PreClassQuestion | Feedback;

function FeedbackForm({
  kind,
  id,
  saved,
  reload,
}: {
  kind: Kind;
  id: string;
  saved: Response | null;
  reload: () => void;
}) {
  const { language } = useI18n();
  const t = programmeCopy[language];
  const [result, setResult] = useState(saved);
  const [answer, setAnswer] = useState("");
  const [rating, setRating] = useState<number | null>(null);
  const [anonymous, setAnonymous] = useState(false);
  const [consent, setConsent] = useState(false);
  const [contact, setContact] = useState(false);
  const [status, setStatus] = useState<"idle" | "saving" | "error">("idle");
  const heading = useScheduleAnchor(kind);
  const pre = kind === "preClass";
  const valid = pre ? consent && !!answer.trim() : !!rating;
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!valid || status === "saving" || result) return;
    setStatus("saving");
    try {
      if (pre)
        setResult(
          await programmeApi.saveQuestion(id, {
            question: answer,
            anonymous,
            consent,
          }),
        );
      else if (rating)
        setResult(
          await (kind === "network" ? communityApi : programmeApi).saveFeedback(
            id,
            { rating, comment: answer, contactRequested: contact },
          ),
        );
      setStatus("idle");
    } catch (error) {
      if (error instanceof PortalApiError && error.status === 409) reload();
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
              <p>{result.contactRequested ? t.yes : t.no}</p>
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
            {!pre && <Rating value={rating} onChange={setRating} />}
            <label className="block font-semibold">
              {pre ? t.question : t.comment}
              <Textarea
                className="mt-2 font-normal"
                rows={4}
                required={pre}
                maxLength={1000}
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
              />
            </label>
            {pre ? (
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
            ) : (
              <ContactChoice value={contact} onChange={setContact} />
            )}
            {status === "error" && (
              <p role="alert" className="text-cuw-red-text">
                {t.retry}
              </p>
            )}
            <Button
              type="submit"
              className="min-h-12 max-sm:w-full"
              disabled={!valid}
            >
              {pre ? t.sendQuestion : t.send}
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
        <FeedbackForm
          key={id + kind}
          id={id}
          kind={kind}
          saved={saved}
          reload={resource.retry}
        />
      )}
    </ResourceBody>
  );
}
