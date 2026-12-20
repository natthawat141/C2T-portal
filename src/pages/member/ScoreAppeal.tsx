import { useCallback, useEffect, useState, type FormEvent } from "react";
import { apiRequest } from "@/api/portal";
import { useI18n } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

type Appeal = {
  id: string;
  reason: string;
  state: string;
  response: string | null;
};
const copy = {
  th: {
    title: "ขอตรวจสอบคะแนน",
    reason: "เหตุผลที่ขอตรวจสอบ",
    send: "ส่งคำขอ",
    waiting: "รอพิจารณา",
    done: "ตอบแล้ว",
    response: "คำตอบจากผู้อำนวยการ",
    error: "ดำเนินการไม่สำเร็จ กรุณาโหลดข้อมูลใหม่แล้วลองอีกครั้ง",
    loading: "กำลังโหลดคำขอ…",
    retry: "ลองอีกครั้ง",
  },
  en: {
    title: "Request a score review",
    reason: "Reason for review",
    send: "Send request",
    waiting: "Awaiting review",
    done: "Answered",
    response: "Director's response",
    error: "Could not complete this request. Refresh and try again.",
    loading: "Loading requests…",
    retry: "Try again",
  },
  zh: {
    title: "申请复核成绩",
    reason: "申请原因",
    send: "提交申请",
    waiting: "等待审核",
    done: "已回复",
    response: "主任回复",
    error: "操作失败，请刷新后重试。",
    loading: "正在加载申请…",
    retry: "重试",
  },
};
export function ScoreAppeal({ sessionId }: { sessionId: string }) {
  const { language } = useI18n();
  const t = copy[language];
  const [reason, setReason] = useState("");
  const [items, setItems] = useState<Appeal[]>();
  const [error, setError] = useState(false);
  const [sending, setSending] = useState(false);
  const path = `/programme/sessions/${encodeURIComponent(sessionId)}/appeals`;
  const load = useCallback(
    async (signal?: AbortSignal) => {
      try {
        const value = await apiRequest<Appeal[]>(path, { signal });
        if (!signal?.aborted) {
          setItems(value);
          setError(false);
        }
      } catch {
        if (!signal?.aborted) setError(true);
      }
    },
    [path],
  );
  useEffect(() => {
    const abort = new AbortController();
    void load(abort.signal);
    return () => abort.abort();
  }, [load]);
  async function send() {
    setSending(true);
    setError(false);
    try {
      await apiRequest(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: reason.trim() }),
      });
      setReason("");
      await load();
    } catch {
      setError(true);
      await load();
      setError(true);
    } finally {
      setSending(false);
    }
  }
  return (
    <section className="rounded-2xl bg-white p-4 sm:px-6">
      <h2 className="text-lg font-semibold text-cuw-navy">{t.title}</h2>
      {!items && !error && <p>{t.loading}</p>}
      {error && (
        <p role="alert">
          {t.error}{" "}
          <Button variant="secondary" onClick={() => void load()}>
            {t.retry}
          </Button>
        </p>
      )}
      {items?.map((item) => (
        <div key={item.id} className="mt-3 rounded-xl bg-slate-100 p-3">
          <strong>{item.state === "open" ? t.waiting : t.done}</strong>
          <p className="whitespace-pre-wrap">{item.reason}</p>
          {item.response && (
            <p className="whitespace-pre-wrap">
              <strong>{t.response}: </strong>
              {item.response}
            </p>
          )}
        </div>
      ))}
      {items && !items.some((item) => item.state === "open") && (
        <form
          className="mt-3 grid gap-3"
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            void send();
          }}
        >
          <label className="grid gap-2">
            {t.reason}
            <Textarea
              required
              minLength={3}
              maxLength={3000}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
          </label>

          <Button type="submit" disabled={sending || reason.trim().length < 3}>
            {t.send}
          </Button>
        </form>
      )}
    </section>
  );
}
