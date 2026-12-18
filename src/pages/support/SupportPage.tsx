import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, LifeBuoy } from "lucide-react";
import { accountCopy } from "@/i18n/account";
import { Link, useSearchParams } from "react-router";
import {
  supportApi,
  type SupportCategory,
  type SupportRequest,
} from "@/api/support";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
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
      <Button asChild variant="ghost" className="-ml-2 mb-5">
        <Link to={request ? "/account/settings" : "/chats"}>
          <ArrowLeft aria-hidden="true" />
          {request ? accountCopy[language].settings : copy.back}
        </Link>
      </Button>
      <header className="mb-6">
        <span className="mb-4 inline-flex size-12 items-center justify-center rounded-cuw-control bg-cuw-blue-soft text-cuw-blue">
          <LifeBuoy aria-hidden="true" size={22} />
        </span>
        <h1 className="m-0 text-3xl font-semibold leading-tight text-cuw-navy">
          {copy.title}
        </h1>
        <p className="mt-2 text-sm leading-6 text-cuw-secondary">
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
            className="grid gap-5 rounded-cuw-12 border border-cuw-line bg-white p-5 sm:p-6"
          >
            <h2 className="m-0 text-lg font-semibold text-cuw-navy">
              {copy.newRequest}
            </h2>
            <label className="grid gap-2 text-sm font-medium">
              {copy.category}
              <select
                className="cuw-form-control min-h-12 px-4"
                value={category}
                onChange={(event) =>
                  setCategory(event.target.value as SupportCategory)
                }
              >
                {categories.map((key) => (
                  <option key={key} value={key}>
                    {copy.categories[key]}
                  </option>
                ))}
              </select>
            </label>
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
          className="self-start rounded-cuw-12 border border-cuw-line bg-white p-5 sm:p-6"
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
                    <select
                      aria-label={`${copy.requestStatus} · ${item.reference}`}
                      className="cuw-form-control min-h-10 px-3"
                      value={item.status}
                      disabled={changing !== null}
                      onChange={(event) =>
                        void changeStatus(
                          item.id,
                          event.target.value as SupportRequest["status"],
                        )
                      }
                    >
                      {statuses.map((status) => (
                        <option key={status} value={status}>
                          {copy.statuses[status]}
                        </option>
                      ))}
                    </select>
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
