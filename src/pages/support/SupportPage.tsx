import { useEffect, useState, type FormEvent } from "react";
import { MessageCircle } from "lucide-react";
import { programmeCopy } from "@/i18n/programme";
import { accountCopy } from "@/i18n/account";
import { ScheduleBack } from "@/pages/member/ScheduleLink";
import { Link, useLocation, useSearchParams } from "react-router";
import {
  supportApi,
  type SupportCategory,
  type SupportRequest,
} from "@/api/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ChoiceSelect } from "@/components/ui/select";
import { useI18n } from "@/i18n";
import { supportCopy } from "@/i18n/support";

const categories: SupportCategory[] = [
  "programme",
  "account",
  "membership",
  "other",
];
const statuses: SupportRequest["status"][] = [
  "received",
  "in_progress",
  "resolved",
];

export default function SupportPage() {
  const { language } = useI18n();
  const copy = supportCopy[language];
  const [items, setItems] = useState<SupportRequest[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [load, setLoad] = useState<"pending" | "error" | "ready">("pending");
  const [attempt, setAttempt] = useState(0);
  const [params] = useSearchParams();
  const data = params.get("data");
  const { state } = useLocation();
  const fromSettings =
    state?.from === "settings" || data === "access" || data === "remove";
  const request =
    data === "access" || data === "remove" ? accountCopy[language][data] : "";
  const [category, setCategory] = useState<SupportCategory>(
    request ? "account" : "programme",
  );
  const [subject, setSubject] = useState(request);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<"received" | "error" | null>(null);
  const [changing, setChanging] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    supportApi.list(controller.signal).then(
      (result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setCanManage(result.canManage);
        setLoad("ready");
      },
      () => {
        if (!controller.signal.aborted) setLoad("error");
      },
    );
    return () => controller.abort();
  }, [attempt]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || load === "pending" || !subject.trim() || !description.trim())
      return;
    setSaving(true);
    setNotice(null);
    try {
      const item = await supportApi.create({ category, subject, description });
      setItems((previous) => [
        item,
        ...previous.filter((entry) => entry.id !== item.id),
      ]);
      setSubject("");
      setDescription("");
      setNotice("received");
    } catch {
      setNotice("error");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(id: string, status: SupportRequest["status"]) {
    setNotice(null);
    setChanging(id);
    try {
      const item = await supportApi.setStatus(id, status);
      setItems((previous) =>
        previous.map((entry) => (entry.id === id ? item : entry)),
      );
    } catch {
      setNotice("error");
    } finally {
      setChanging(null);
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl pb-6">
      <ScheduleBack
        fallback={fromSettings ? "/account/settings" : "/chats"}
        label={fromSettings ? accountCopy[language].settings : copy.back}
      />
      <header className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="m-0 text-2xl font-semibold leading-tight text-cuw-navy">
            {copy.title}
          </h1>
          {!canManage && load === "ready" && (
            <Button
              asChild
              variant="secondary"
              className="min-h-11 rounded-full px-4 text-[15px]"
            >
              <Link to="/chats/rm-concierge">
                <MessageCircle aria-hidden />
                {programmeCopy[language].rm}
              </Link>
            </Button>
          )}
        </div>
        <p className="mt-2 text-base leading-6 text-cuw-secondary">
          {copy.intro}
        </p>
      </header>
      <div
        className={
          canManage
            ? "grid gap-5"
            : "grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]"
        }
      >
        {!canManage && load === "ready" && (
          <form
            onSubmit={send}
            className="grid gap-5 rounded-2xl bg-white p-4 sm:p-6"
          >
            <h2 className="m-0 text-lg font-semibold text-cuw-navy">
              {copy.newRequest}
            </h2>
            <div className="grid gap-2 text-sm font-medium">
              <label htmlFor="support-category">{copy.category}</label>
              <ChoiceSelect
                id="support-category"
                value={category}
                onValueChange={setCategory}
                options={categories.map((value) => ({
                  value,
                  label: copy.categories[value],
                }))}
              />
            </div>
            <label
              htmlFor="support-subject"
              className="grid gap-2 text-sm font-medium"
            >
              {copy.subject}
              <Input
                id="support-subject"
                value={subject}
                required
                maxLength={120}
                onChange={(event) => setSubject(event.target.value)}
              />
            </label>
            <label
              htmlFor="support-description"
              className="grid gap-2 text-sm font-medium"
            >
              {copy.description}
              <Textarea
                id="support-description"
                value={description}
                required
                maxLength={3000}
                onChange={(event) => setDescription(event.target.value)}
              />
            </label>
            {notice === "error" && (
              <p role="alert" className="m-0 text-sm text-cuw-red-text">
                {copy.error}
              </p>
            )}
            {notice === "received" && (
              <p role="status" className="m-0 text-sm text-cuw-navy">
                {copy.saved}
              </p>
            )}
            <Button
              type="submit"
              size="lg"
              disabled={saving || !subject.trim() || !description.trim()}
            >
              {saving ? copy.sending : copy.submit}
            </Button>
          </form>
        )}
        <section
          aria-labelledby="support-history"
          className="self-start rounded-2xl bg-white p-4 sm:p-6"
        >
          <h2
            id="support-history"
            className="m-0 text-lg font-semibold text-cuw-navy"
          >
            {canManage ? copy.inbox : copy.history}
          </h2>
          {canManage && notice === "error" && (
            <p role="alert" className="mt-3 text-sm text-cuw-red-text">
              {copy.error}
            </p>
          )}
          {load === "pending" && (
            <p role="status" className="mt-4 text-sm text-cuw-secondary">
              {copy.loading}
            </p>
          )}
          {load === "error" && (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span role="alert" className="text-sm text-cuw-red-text">
                {copy.error}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setLoad("pending");
                  setAttempt((value) => value + 1);
                }}
              >
                {copy.retry}
              </Button>
            </div>
          )}
          {load === "ready" && !items.length && (
            <p className="mt-4 text-sm text-cuw-secondary">{copy.empty}</p>
          )}
          <ul className="m-0 list-none divide-y divide-cuw-line p-0">
            {items.map((item) => (
              <li key={item.id} className="py-4 first:pt-4 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs tabular-nums text-cuw-secondary">
                    {item.reference}
                  </span>
                  {canManage ? (
                    <ChoiceSelect
                      aria-label={`${copy.requestStatus} · ${item.reference}`}
                      variant="filter"
                      size="sm"
                      value={item.status}
                      disabled={changing !== null}
                      onValueChange={(value) =>
                        void changeStatus(item.id, value)
                      }
                      options={statuses.map((value) => ({
                        value,
                        label: copy.statuses[value],
                      }))}
                    />
                  ) : (
                    <Badge variant="secondary">
                      {copy.statuses[item.status]}
                    </Badge>
                  )}
                </div>
                <p className="my-1 break-words font-medium text-cuw-navy">
                  {item.subject}
                </p>
                {item.senderName && (
                  <p className="m-0 text-xs text-cuw-secondary">
                    {item.senderName}
                  </p>
                )}
                <p className="m-0 whitespace-pre-wrap break-words text-sm leading-6 text-cuw-secondary">
                  {item.description}
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
