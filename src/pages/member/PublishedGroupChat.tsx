import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { apiRequest, PortalApiError } from "@/api/portal";
import { useI18n } from "@/i18n";

const copy = {
  th: {
    title: "แชตกลุ่ม",
    empty: "ยังไม่มีข้อความ",
    mine: "คุณ",
    label: "ข้อความ",
    placeholder: "เขียนข้อความ",
    send: "ส่ง",
    loadError: "โหลดข้อความไม่สำเร็จ",
    sendError: "ส่งข้อความไม่สำเร็จ กรุณาลองอีกครั้ง",
    locale: "th-TH",
  },
  en: {
    title: "Group chat",
    empty: "No messages yet.",
    mine: "You",
    label: "Message",
    placeholder: "Write a message",
    send: "Send",
    loadError: "Could not load messages.",
    sendError: "Could not send. Please try again.",
    locale: "en-US",
  },
  zh: {
    title: "群聊",
    empty: "暂无消息。",
    mine: "你",
    label: "消息",
    placeholder: "输入消息",
    send: "发送",
    loadError: "无法加载消息。",
    sendError: "发送失败，请重试。",
    locale: "zh-CN",
  },
} as const;

type Message = {
  id: string;
  senderName: string;
  text: string;
  createdAt: string;
  mine: boolean;
};

export function PublishedGroupChat({ groupId }: { groupId: string }) {
  const { language } = useI18n();
  const labels = copy[language];
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const latest = useRef(0);
  const last = messages.at(-1);
  useLayoutEffect(() => {
    if (list.current && (follow.current || last?.mine))
      list.current.scrollTop = list.current.scrollHeight;
  }, [last?.id, last?.mine]);
  const path = `/community/group/${encodeURIComponent(groupId)}/messages`;
  useEffect(() => {
    let active = true;
    const refresh = () => {
      const request = ++latest.current;
      return apiRequest<Message[]>(path)
        .then((rows) => {
          if (active && latest.current === request) {
            setMessages(rows);
            setError("");
          }
        })
        .catch((err) => {
          if (!active || latest.current !== request) return;
          if (
            err instanceof PortalApiError &&
            [401, 403, 404].includes(err.status)
          )
            setMessages([]);
          setError(labels.loadError);
        });
    };
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [path, labels.loadError]);
  async function send(event: React.FormEvent) {
    event.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      await apiRequest(path, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });
      setText("");
      try {
        const request = ++latest.current;
        const rows = await apiRequest<Message[]>(path);
        if (latest.current === request) setMessages(rows);
      } catch (err) {
        if (
          err instanceof PortalApiError &&
          [401, 403, 404].includes(err.status)
        )
          setMessages([]);
        setError(labels.loadError);
        return;
      }
      setError("");
    } catch {
      setError(labels.sendError);
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="min-w-0 px-4 py-4 sm:px-6" aria-label={labels.title}>
      <h2 className="text-lg font-semibold">{labels.title}</h2>
      <div
        ref={list}
        role="log"
        className="my-3 max-h-72 overflow-auto overscroll-contain"
        aria-live="polite"
        onScroll={({ currentTarget: t }) => {
          follow.current = t.scrollHeight - t.clientHeight - t.scrollTop < 48;
        }}
      >
        {messages.length ? (
          messages.map((m) => (
            <div
              key={m.id}
              className={
                "mb-3 flex flex-col gap-1 last:mb-0 " +
                (m.mine ? "items-end" : "items-start")
              }
            >
              <strong className={m.mine ? "sr-only" : "text-sm"}>
                {m.mine ? labels.mine : m.senderName}
              </strong>
              <p
                className={
                  "max-w-[86%] whitespace-pre-wrap [overflow-wrap:anywhere] rounded-2xl px-4 py-2 " +
                  (m.mine
                    ? "rounded-br-md bg-cuw-blue text-white"
                    : "rounded-bl-md bg-slate-100 text-cuw-navy")
                }
              >
                {m.text}
              </p>
              <time
                className="text-xs text-cuw-secondary"
                dateTime={m.createdAt}
              >
                {new Date(m.createdAt).toLocaleString(labels.locale, {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </time>
            </div>
          ))
        ) : (
          <p className="text-sm text-cuw-secondary">{labels.empty}</p>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
      <form onSubmit={send} className="flex gap-2">
        <label className="sr-only" htmlFor="group-chat-message">
          {labels.label}
        </label>
        <input
          id="group-chat-message"
          className="min-h-11 min-w-0 flex-1 rounded-full border border-cuw-line bg-slate-50 px-4"
          readOnly={busy}
          maxLength={2000}
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={labels.placeholder}
        />
        <button
          disabled={busy || !text.trim()}
          className="min-h-11 rounded-full bg-cuw-blue px-5 font-semibold text-white disabled:opacity-50"
        >
          {labels.send}
        </button>
      </form>
    </section>
  );
}
