import {
  pendingSubmissions,
  reconcile,
  recoveryScope,
  RecoveryUnavailable,
  submitSupport,
} from "../services/recovery";
import { useSession } from "@/state/session";
import { enrollmentWarning } from "@/i18n/enrollment";
import { PortalApiError, type ChatThread } from "@/api/portal";
import { capabilities } from "@/api/capabilities";
import { SocialDialog } from "@/components/common/SocialDialog";
import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ChevronRight,
  FilePenLine,
  Inbox,
  Send,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { programmeCopy } from "@/i18n/programme";
import { accountCopy } from "@/i18n/account";
import { ScheduleBack, ScheduleLink } from "@/components/layout/ScheduleLink";
import {
  useOpenDetail,
  useScheduleScroll,
} from "@/components/layout/ScheduleScroll";
import { useLocation, useOutletContext, useSearchParams } from "react-router";
import {
  supportApi,
  type SupportCategory,
  type SupportRequest,
} from "../services/support";
import {
  useChatRefresh,
  ChatDraftContext,
  chatPath,
  emptyDraft,
  ConversationPreview,
} from "@/features/chat/public";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { RequestThread } from "../components/RequestThread";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { supportCopy } from "@/i18n/support";
import { serviceCopy } from "../serviceCopy";

const categories: SupportCategory[] = [
  "programme",
  "membership",
  "account",
  "other",
];
// This API cannot record an owner or a reply. Do not offer an unverified closure.
const progressStates = ["received", "in_progress"] as const;
const rmId = "rm-concierge";

export default function SupportPage() {
  const {
    session: { profile },
  } = useSession();
  const { language, t } = useI18n();
  const { concierge } = useOutletContext<{ concierge?: ChatThread }>();
  const room = concierge?.participant ? undefined : concierge;
  const [officeRoom, setOfficeRoom] = useState<string>();
  const roomId = capabilities.office ? officeRoom : (room?.id ?? rmId);
  const [preference, setPreference] = useState<string>();
  const [replyLanguage, setReplyLanguage] = useState<string>();
  const scope = recoveryScope(
    profile?.memberId ?? "",
    profile?.enrollmentId ?? "preview",
  );
  const [initial] = useState(() => {
    try {
      return pendingSubmissions(scope);
    } catch {
      return [];
    }
  });
  const restored = useRef(false);
  const [checking, setChecking] = useState(false);
  const copy = supportCopy[language];
  const labels = serviceCopy[language];
  const [items, setItems] = useState<SupportRequest[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [stale, setStale] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [params] = useSearchParams();
  const data = params.get("data");
  const { state } = useLocation();
  const fromSettings =
    state?.from === "settings" || data === "access" || data === "remove";
  const request =
    data === "access" || data === "remove" ? accountCopy[language][data] : "";
  const [category, setCategory] = useState<SupportCategory>(
    request ? "account" : "membership",
  );
  const [subject, setSubject] = useState<string>();
  const [description, setDescription] = useState("");
  const [showForm, setShowForm] = useState(Boolean(request));
  const trigger = useRef<HTMLButtonElement>(null);
  const [failedReply, setFailedReply] = useState<{
    id: string;
    message: string;
  }>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();
  const [received, setReceived] = useState<SupportRequest>();
  const [changing, setChanging] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [followText, setFollowText] = useState<Record<string, string>>({});
  const [pendingDraft, setPendingDraft] = useState(false);
  const composer = useContext(ChatDraftContext);
  const openDetail = useOpenDetail();
  const receipt = useRef<HTMLDivElement>(null);
  const title = subject ?? request;
  const dirty = Boolean(
    description.trim() || (subject?.trim() && subject !== request),
  );
  const busy = saving || changing !== null;
  const unsentReply = items.some(
    (item) => item.status !== "resolved" && followText[item.id]?.trim(),
  );
  function refresh() {
    setRefreshing(true);
    setAttempt((value) => value + 1);
  }

  const filtered =
    canManage && query.trim()
      ? items.filter((item) =>
          [item.senderName, item.reference].some((value) =>
            value?.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        )
      : items;
  useUnsavedChanges(dirty || unsentReply, labels.discard);
  useScheduleScroll(loaded);

  // Pause polling during a write, abort any preceding read and re-read on completion.
  const read = useCallback(
    async (signal: AbortSignal) => {
      if (busy) return;
      try {
        const result = await supportApi.list(signal);
        if (signal.aborted) return;
        if (!restored.current && !result.canManage) {
          for (const record of initial) {
            const { input } = record;
            const match = reconcile(scope, record, result.items);
            if (match) {
              if (input.kind === "create") {
                setReceived(match);
                setShowForm(false);
              }
            } else if (input.kind === "create") {
              setSubject(input.subject);
              setDescription(input.description);
              setReplyLanguage(input.language);
              setCategory(input.category);
              setShowForm(true);
              setError(labels.unsent);
            } else {
              setFollowText((prev) => ({
                ...prev,
                [input.thread]: input.text,
              }));
              setFailedReply({ id: input.thread, message: labels.unsent });
            }
          }
          restored.current = true;
        }
        setPreference(result.serviceLanguage);
        setOfficeRoom(result.rmRoomId);
        setItems(result.items);
        setCanManage(result.canManage);
        setLoaded(true);
        setStale(false);
      } catch {
        if (!signal.aborted) setStale(true);
      } finally {
        if (!signal.aborted) setRefreshing(false);
      }
    },
    [busy, initial, scope, labels.unsent],
  );
  useChatRefresh(read, attempt);

  useEffect(() => {
    if (received) {
      receipt.current?.focus({ preventScroll: true });
      receipt.current?.scrollIntoView({ block: "center" });
    }
  }, [received]);

  function failure(cause: unknown) {
    if (cause instanceof RecoveryUnavailable) return labels.storage;
    if (cause instanceof PortalApiError && cause.code === "ENROLLMENT_CHANGED")
      return enrollmentWarning(language, profile?.cohortLabel ?? "");
    if (
      cause instanceof PortalApiError &&
      cause.status >= 400 &&
      cause.status < 500
    )
      return copy.error;
    return labels.uncertain;
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !loaded || !title.trim() || !description.trim()) return;
    setSaving(true);
    setError(undefined);
    try {
      const input = {
        category,
        subject: title.trim(),
        description: description.trim(),
        language: replyLanguage ?? preference ?? language,
      };
      const { item, keepEdits } = await submitSupport(
        scope,
        { kind: "create", ...input },
        setChecking,
      );
      setItems((previous) => [
        item,
        ...previous.filter((entry) => entry.id !== item.id),
      ]);
      if (keepEdits) {
        setError(labels.edits + " · " + item.reference);
        return;
      }
      setSubject("");
      setCategory("membership");
      setDescription("");
      setShowForm(false);
      setReceived(item);
    } catch (cause) {
      setError(failure(cause));
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    id: string,
    status: (typeof progressStates)[number],
  ) {
    if (busy || !canManage) return;
    setError(undefined);
    setChanging(id);
    try {
      const item = await supportApi.setStatus(id, status);
      setItems((previous) =>
        previous.map((entry) => (entry.id === id ? item : entry)),
      );
    } catch {
      setError(copy.error);
    } finally {
      setChanging(null);
    }
  }

  async function reply(item: SupportRequest) {
    const text = followText[item.id]?.trim();
    if (!text || busy || item.status === "resolved") return;
    setChanging(item.id);
    setFailedReply(undefined);
    try {
      const { item: updated, keepEdits } = await submitSupport(
        scope,
        { kind: "reply", thread: item.id, text },
        setChecking,
      );
      setItems((previous) =>
        previous.map((entry) => (entry.id === item.id ? updated : entry)),
      );
      if (keepEdits) setFailedReply({ id: item.id, message: labels.edits });
      else setFollowText((previous) => ({ ...previous, [item.id]: "" }));
    } catch (cause) {
      setFailedReply({ id: item.id, message: failure(cause) });
    } finally {
      setChanging(null);
    }
  }

  function follow(reference: string) {
    if (!composer || dirty) return;
    const current = composer.drafts[rmId];
    if (
      current?.text.trim() ||
      current?.stickerId ||
      current?.attachment ||
      current?.reply
    ) {
      if (!current.text.includes(reference)) {
        setPendingDraft(true);
        return;
      }
    } else {
      // Only prefill the reference. The member reviews and sends it themselves.
      composer.setDrafts((previous) => ({
        ...previous,
        [rmId]: {
          ...emptyDraft,
          text: labels.message.replace("{reference}", reference),
        },
      }));
    }
    openDetail(chatPath(rmId));
  }

  return (
    <div className="member-support mx-auto w-full max-w-2xl pb-6 [overflow-wrap:anywhere]">
      {pendingDraft && (
        <SocialDialog
          title={labels.discardDraft}
          close={() => setPendingDraft(false)}
        >
          <Button onClick={() => openDetail(chatPath(rmId))}>
            {programmeCopy[language].rm}
          </Button>
        </SocialDialog>
      )}
      <header className="mb-4 flex items-center gap-1 -ml-2 max-sm:-mt-2 sm:gap-2">
        <ScheduleBack
          iconOnly
          fallback={fromSettings ? "/account/settings" : "/chats"}
          label={fromSettings ? accountCopy[language].settings : copy.back}
        />
        <h1 className="m-0 text-2xl font-semibold leading-tight text-cuw-navy">
          {copy.title}
        </h1>
      </header>

      {!loaded && !stale && (
        <div role="status" className="mb-4 grid gap-3">
          {initial.length ? (
            <span className="text-cuw-navy">{labels.checking}</span>
          ) : (
            <span className="sr-only">{copy.loading}</span>
          )}
          <Skeleton className="h-36 rounded-[20px] bg-white sm:h-24" />
          <Skeleton className="h-20 rounded-[20px] bg-white" />
        </div>
      )}
      {canManage && (
        <p className="mb-4 text-base leading-6 text-cuw-secondary">
          {labels.staff}
        </p>
      )}
      {!canManage && roomId && (loaded || stale) && (
        <ScheduleLink
          className="mb-3 flex flex-col gap-4 rounded-[20px] bg-white p-4 active:bg-cuw-blue-soft sm:flex-row sm:items-center sm:p-5"
          to={chatPath(roomId)}
        >
          {room && (
            <span className="flex min-w-0 flex-1 items-center gap-3">
              <ConversationPreview thread={room} contact>
                {labels.general}
              </ConversationPreview>
            </span>
          )}
          <span className="cuw-btn-primary inline-flex min-h-12 flex-wrap items-center justify-center gap-2 rounded-full px-5 py-2 font-semibold">
            <MessageCircle aria-hidden className="size-5" />
            {programmeCopy[language].rm}
          </span>
        </ScheduleLink>
      )}
      {!canManage && loaded && (
        <button
          type="button"
          ref={trigger}
          aria-haspopup="dialog"
          disabled={busy}
          onClick={() => {
            setShowForm(true);
            setReceived(undefined);
            setError(undefined);
          }}
          className="mb-4 flex w-full items-center gap-3 rounded-[20px] bg-white p-4 text-left active:bg-cuw-blue-soft sm:p-5"
        >
          <span className="grid size-[52px] shrink-0 place-items-center rounded-full bg-cuw-blue-soft text-cuw-blue max-[359px]:size-12">
            <FilePenLine size={24} aria-hidden />
          </span>
          <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="text-[17px] font-semibold leading-6 text-cuw-navy">
              {dirty ? labels.resume : copy.newRequest}
            </span>
            <span className="text-[15px] leading-6 text-cuw-secondary">
              {labels.form}
            </span>
          </span>
          <ChevronRight
            size={20}
            className="shrink-0 text-cuw-secondary"
            aria-hidden
          />
        </button>
      )}
      {received && (
        <div
          role="status"
          tabIndex={-1}
          ref={receipt}
          className="mb-4 flex items-center gap-3 rounded-2xl bg-cuw-green-soft p-4 text-cuw-navy"
        >
          <CheckCircle2
            aria-hidden
            className="size-6 shrink-0 text-cuw-green"
          />
          <div>
            <p className="text-base">{copy.saved}</p>
            <strong className="text-lg tabular-nums">
              {received.reference}
            </strong>
          </div>
        </div>
      )}
      {!canManage && loaded && (
        <ResponsiveOverlay
          open={showForm}
          onOpenChange={(open) => {
            if (!saving) setShowForm(open);
          }}
          title={copy.newRequest}
          closeLabel={t.common.close}
          returnFocusRef={received ? receipt : trigger}
        >
          <form onSubmit={send} className="grid min-w-0 gap-3 sm:gap-4">
            <div className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(7rem,0.72fr)] items-end gap-3">
              <div className="grid min-w-0 gap-2 text-base font-medium">
                <label htmlFor="support-category">{copy.category}</label>
                <ChoiceSelect
                  id="support-category"
                  value={category}
                  disabled={saving}
                  onValueChange={setCategory}
                  options={categories.map((value) => ({
                    value,
                    label:
                      value === "account"
                        ? labels.account
                        : copy.categories[value],
                  }))}
                />
              </div>
              <div className="grid min-w-0 gap-2 text-base font-medium">
                <label htmlFor="support-language">{labels.replyLanguage}</label>
                <ChoiceSelect
                  id="support-language"
                  value={replyLanguage ?? preference ?? language}
                  disabled={saving}
                  onValueChange={setReplyLanguage}
                  options={[
                    { value: "th", label: "ไทย" },
                    { value: "zh", label: "中文" },
                    { value: "en", label: "English" },
                  ]}
                />
              </div>
            </div>
            <label
              htmlFor="support-subject"
              className="grid min-w-0 gap-2 text-base font-medium"
            >
              {copy.subject}
              <Input
                id="support-subject"
                placeholder={labels.subjectHint}
                value={title}
                disabled={saving}
                required
                maxLength={120}
                onChange={(event) => setSubject(event.target.value)}
              />
            </label>
            <label
              htmlFor="support-description"
              className="grid min-w-0 gap-2 text-base font-medium"
            >
              {copy.description}
              <Textarea
                id="support-description"
                placeholder={labels.detailHint}
                value={description}
                disabled={saving}
                required
                maxLength={3000}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-cuw-red-text">
                {error}
              </p>
            )}
            <div className="sticky bottom-0 bg-white pt-1">
              <Button
                className="w-full"
                type="submit"
                size="lg"
                disabled={saving || !title.trim() || !description.trim()}
              >
                <Send className="size-[18px]" aria-hidden />
                {checking
                  ? labels.checking
                  : saving
                    ? copy.sending
                    : copy.submit}
              </Button>
            </div>
          </form>
        </ResponsiveOverlay>
      )}
      <section aria-labelledby="support-history" className="min-w-0">
        <div className="mb-1.5 flex items-center justify-between gap-2 pl-1">
          <h2
            id="support-history"
            className="m-0 text-lg font-semibold text-cuw-navy"
          >
            {canManage ? copy.inbox : copy.history}
          </h2>
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full text-cuw-secondary"
            aria-label={labels.refresh}
            title={labels.refresh}
            disabled={refreshing || busy}
            onClick={refresh}
          >
            <RefreshCw
              className={
                refreshing
                  ? "size-[18px] motion-safe:animate-spin"
                  : "size-[18px]"
              }
              aria-hidden
            />
          </Button>
        </div>
        <div className="min-w-0 rounded-[20px] bg-white px-4 sm:px-5">
          {canManage && error && (
            <p role="alert" className="py-3 text-sm text-cuw-red-text">
              {copy.error}
            </p>
          )}
          {stale ? (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-x-2 py-3 text-[15px] text-cuw-red-text"
            >
              {loaded ? labels.stale : copy.error}
              <Button
                variant="ghost"
                className="text-cuw-blue"
                disabled={refreshing || busy}
                onClick={refresh}
              >
                {copy.retry}
              </Button>
            </div>
          ) : (
            !loaded && <Skeleton className="h-40 bg-white" />
          )}
          {canManage && !!items.length && (
            <Input
              type="search"
              className="my-3"
              value={query}
              placeholder={labels.find}
              aria-label={labels.find}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
          {loaded && !filtered.length && !stale && (
            <div
              role="status"
              className="flex flex-col items-center gap-1 py-8 text-center text-cuw-secondary [@media(max-height:630px)]:py-4"
            >
              <span className="mb-2 grid size-14 place-items-center rounded-full bg-cuw-blue-soft text-cuw-blue [@media(max-height:630px)]:hidden">
                <Inbox aria-hidden size={28} strokeWidth={1.6} />
              </span>
              <p className="text-base font-semibold text-cuw-navy">
                {items.length ? labels.noMatches : copy.empty}
              </p>
              {!canManage && (
                <p className="text-[15px] leading-6">{copy.intro}</p>
              )}
            </div>
          )}
          <ul className="m-0 list-none divide-y divide-cuw-line p-0">
            {filtered.map((item) =>
              !canManage ? (
                <RequestThread
                  key={item.id}
                  item={item}
                  busy={busy || (!capabilities.ticketThread && dirty)}
                  failure={
                    failedReply?.id === item.id
                      ? failedReply.message
                      : undefined
                  }
                  checking={checking && changing === item.id}
                  draft={followText[item.id] || ""}
                  setDraft={(text) =>
                    setFollowText((previous) => ({
                      ...previous,
                      [item.id]: text,
                    }))
                  }
                  onReply={() => void reply(item)}
                  onChat={() => follow(item.reference)}
                />
              ) : (
                <li key={item.id} className="py-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[15px] font-medium tabular-nums text-cuw-blue">
                      {item.reference}
                    </span>
                    {item.status !== "resolved" ? (
                      <ChoiceSelect
                        aria-label={`${copy.requestStatus} · ${item.reference}`}
                        variant="filter"
                        size="sm"
                        value={item.status}
                        disabled={busy || stale}
                        onValueChange={(value) =>
                          void changeStatus(item.id, value)
                        }
                        options={progressStates.map((value) => ({
                          value,
                          label: copy.statuses[value],
                        }))}
                      />
                    ) : (
                      <span className="text-sm font-medium text-cuw-green">
                        {copy.statuses[item.status]}
                      </span>
                    )}
                  </div>
                  <p className="my-1 break-words font-medium text-cuw-navy">
                    {item.subject}
                  </p>
                  {item.senderName && (
                    <p className="m-0 text-[15px] text-cuw-secondary">
                      {item.senderName}
                    </p>
                  )}
                  <p className="m-0 whitespace-pre-wrap break-words text-base leading-6 text-cuw-secondary">
                    {item.description}
                  </p>
                </li>
              ),
            )}
          </ul>
        </div>
      </section>
    </div>
  );
}
