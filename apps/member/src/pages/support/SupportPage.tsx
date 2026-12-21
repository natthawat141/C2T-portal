import { sqliteMode } from "@/api/portal";
import { SocialDialog } from "@/pages/member/SocialDialog";
import {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ChevronDown,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
} from "lucide-react";
import { programmeCopy } from "@/i18n/programme";
import { accountCopy } from "@/i18n/account";
import { ScheduleBack, ScheduleLink } from "@/pages/member/ScheduleLink";
import {
  useOpenDetail,
  useScheduleScroll,
} from "@/pages/member/ScheduleScroll";
import { useLocation, useSearchParams } from "react-router";
import {
  supportApi,
  type SupportCategory,
  type SupportRequest,
} from "@/api/support";
import { useChatRefresh } from "@/components/chat/useChatRefresh";
import { ChatDraftContext } from "@/components/chat/chatDraftContext";
import { chatPath, emptyDraft } from "@/components/chat/chatDraft";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { supportCopy } from "@/i18n/support";
import { serviceCopy } from "./serviceCopy";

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
  const { language } = useI18n();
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
  const [expanded, setExpanded] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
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
    description.trim() || (subject !== undefined && subject !== request),
  );
  const busy = saving || changing !== null;
  const showForm = expanded ?? Boolean(request || !items.length);
  const filtered =
    canManage && query.trim()
      ? items.filter((item) =>
          [item.senderName, item.reference].some((value) =>
            value?.toLowerCase().includes(query.trim().toLowerCase()),
          ),
        )
      : items;
  useUnsavedChanges(dirty, labels.discard);
  useScheduleScroll(loaded);

  // Pause polling during a write, abort any preceding read and re-read on completion.
  const read = useCallback(
    async (signal: AbortSignal) => {
      if (busy) return;
      try {
        const result = await supportApi.list(signal);
        if (signal.aborted) return;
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
    [busy],
  );
  useChatRefresh(read, attempt);

  useEffect(() => {
    if (received) {
      receipt.current?.focus({ preventScroll: true });
      receipt.current?.scrollIntoView({ block: "center" });
    }
  }, [received]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || !loaded || !title.trim() || !description.trim()) return;
    setSaving(true);
    setError(false);
    try {
      const item = await supportApi.create({
        category,
        subject: title.trim(),
        description: description.trim(),
        ...(sqliteMode ? { language } : {}),
      });
      setItems((previous) => [
        item,
        ...previous.filter((entry) => entry.id !== item.id),
      ]);
      setSubject(undefined);
      setDescription("");
      setExpanded(false);
      setReceived(item);
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(
    id: string,
    status: (typeof progressStates)[number],
  ) {
    if (busy || !canManage) return;
    setError(false);
    setChanging(id);
    try {
      const item = await supportApi.setStatus(id, status);
      setItems((previous) =>
        previous.map((entry) => (entry.id === id ? item : entry)),
      );
    } catch {
      setError(true);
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
    <div className="member-support mx-auto w-full max-w-4xl pb-6 [overflow-wrap:anywhere]">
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
      <ScheduleBack
        fallback={
          fromSettings ? "/account/settings" : sqliteMode ? "/home" : "/chats"
        }
        label={fromSettings ? accountCopy[language].settings : copy.back}
      />
      <header className="mb-5 mt-2">
        <h1 className="m-0 text-2xl font-semibold leading-tight text-cuw-navy">
          {copy.title}
        </h1>
        {!sqliteMode && loaded && (
          <p className="mt-2 text-base leading-6 text-cuw-secondary">
            {canManage ? labels.staff : labels.general}
          </p>
        )}
        {!sqliteMode && !canManage && (loaded || stale) && (
          <Button asChild className="mt-3 min-h-12 w-full sm:w-fit">
            <ScheduleLink to={chatPath(rmId)}>
              <MessageCircle aria-hidden className="size-5" />
              {programmeCopy[language].rm}
            </ScheduleLink>
          </Button>
        )}
      </header>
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
      <div className="grid min-w-0 gap-4">
        {!canManage && loaded && (
          <section className="min-w-0 rounded-2xl bg-white px-4 py-2 sm:px-6">
            <h2 className="m-0 text-lg font-semibold text-cuw-navy">
              <button
                type="button"
                aria-expanded={showForm}
                aria-controls="support-form"
                className="flex w-full min-h-12 items-center justify-between gap-2 text-left"
                disabled={saving}
                onClick={() => {
                  setExpanded(!showForm);
                  setReceived(undefined);
                }}
              >
                {copy.newRequest}
                <ChevronDown
                  className={showForm ? "rotate-180" : ""}
                  aria-hidden
                />
              </button>
            </h2>
            <div id="support-form" hidden={!showForm}>
              <form onSubmit={send} className="grid min-w-0 gap-4 pb-3">
                <p className="text-[15px] text-cuw-secondary">{labels.form}</p>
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
                <label
                  htmlFor="support-subject"
                  className="grid min-w-0 gap-2 text-base font-medium"
                >
                  {copy.subject}
                  <Input
                    id="support-subject"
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
                    value={description}
                    disabled={saving}
                    required
                    maxLength={3000}
                    onChange={(event) => setDescription(event.target.value)}
                  />
                </label>
                {error && (
                  <p role="alert" className="text-sm text-cuw-red-text">
                    {copy.error}
                  </p>
                )}
                <Button
                  type="submit"
                  size="lg"
                  disabled={saving || !title.trim() || !description.trim()}
                >
                  {saving ? copy.sending : copy.submit}
                </Button>
              </form>
            </div>
          </section>
        )}
        <section
          aria-labelledby="support-history"
          className="min-w-0 rounded-2xl bg-white p-4 sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2
              id="support-history"
              className="m-0 text-lg font-semibold text-cuw-navy"
            >
              {canManage ? copy.inbox : copy.history}
            </h2>
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 text-cuw-blue"
              disabled={refreshing || busy}
              onClick={() => {
                setRefreshing(true);
                setAttempt((value) => value + 1);
              }}
            >
              <RefreshCw
                className={refreshing ? "motion-safe:animate-spin" : ""}
                aria-hidden
              />
              {labels.refresh}
            </Button>
          </div>
          {canManage && error && (
            <p role="alert" className="mt-3 text-sm text-cuw-red-text">
              {copy.error}
            </p>
          )}
          {stale ? (
            <p role="alert" className="mt-3 text-sm text-cuw-red-text">
              {loaded ? labels.stale : copy.error}
            </p>
          ) : (
            !loaded && (
              <p role="status" className="mt-4 text-sm text-cuw-secondary">
                {copy.loading}
              </p>
            )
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
          {loaded && !filtered.length && (
            <p role="status" className="mt-4 text-base text-cuw-secondary">
              {items.length ? labels.noMatches : copy.empty}
            </p>
          )}
          <ul className="m-0 list-none divide-y divide-cuw-line p-0">
            {filtered.map((item) => (
              <li key={item.id} className="py-4 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[15px] font-medium tabular-nums text-cuw-blue">
                    {item.reference}
                  </span>
                  {canManage && item.status !== "resolved" ? (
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
                    <Badge
                      variant="secondary"
                      className="text-sm"
                      aria-live="polite"
                    >
                      {copy.statuses[item.status]}
                    </Badge>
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
                  {item.answer && !item.messages?.length && (
                    <span className="mt-3 block whitespace-pre-wrap rounded-xl bg-slate-100 p-3">
                      <strong className="block">
                        {language === "th"
                          ? "คำตอบจากทีมดูแล"
                          : language === "zh"
                            ? "服务团队回复"
                            : "Reply from the care team"}
                      </strong>
                      {item.answer}
                    </span>
                  )}
                </p>
                {item.messages?.map((m) => (
                  <div
                    key={m.id}
                    className="mt-3 whitespace-pre-wrap rounded-xl bg-slate-100 p-3"
                  >
                    <strong className="block">
                      {m.author === "member"
                        ? language === "th"
                          ? "คุณ"
                          : language === "zh"
                            ? "您"
                            : "You"
                        : language === "th"
                          ? "ทีมดูแล"
                          : language === "zh"
                            ? "服务团队"
                            : "Care team"}
                    </strong>
                    {m.text}
                  </div>
                ))}
                {sqliteMode && !canManage && item.status !== "resolved" && (
                  <form
                    className="mt-3 grid gap-2"
                    onSubmit={async (event) => {
                      event.preventDefault();
                      setChanging(item.id);
                      setError(false);
                      try {
                        const updated = await supportApi.followUp(
                          item.id,
                          followText[item.id] || "",
                        );
                        setItems((previous) =>
                          previous.map((entry) =>
                            entry.id === item.id ? updated : entry,
                          ),
                        );
                        setFollowText((previous) => ({
                          ...previous,
                          [item.id]: "",
                        }));
                      } catch {
                        setError(true);
                      } finally {
                        setChanging(null);
                      }
                    }}
                  >
                    <Textarea
                      aria-label={
                        language === "th"
                          ? "ข้อความติดตามเรื่อง"
                          : language === "zh"
                            ? "跟进消息"
                            : "Follow-up message"
                      }
                      value={followText[item.id] ?? ""}
                      maxLength={3000}
                      onChange={(event) =>
                        setFollowText((previous) => ({
                          ...previous,
                          [item.id]: event.target.value,
                        }))
                      }
                    />
                    {error && <p role="alert">{copy.error}</p>}
                    <Button
                      type="submit"
                      disabled={busy || !followText[item.id]?.trim()}
                    >
                      {language === "th"
                        ? "ส่งข้อความเพิ่มเติม"
                        : language === "zh"
                          ? "发送跟进消息"
                          : "Send follow-up"}
                    </Button>
                  </form>
                )}
                {!sqliteMode && !canManage && item.status !== "resolved" && (
                  <Button
                    variant="secondary"
                    className="mt-3 w-full sm:w-fit"
                    disabled={dirty || busy}
                    onClick={() => follow(item.reference)}
                  >
                    <MessageCircle aria-hidden /> {labels.follow}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
