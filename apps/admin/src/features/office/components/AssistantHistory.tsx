import { useEffect, useRef, useState } from "react";
import {
  Button,
  Group,
  Loader,
  Stack,
  Text,
  UnstyledButton,
  Spoiler,
} from "@mantine/core";
import { ArrowLeft } from "lucide-react";
import type { AssistantTurn } from "@c2t/types/office";
import { api } from "../services/http";
import { modelName } from "../lib/assistantModels";
import { Conversations } from "./AssistantConversations";
import { useOffice } from "../lib/context";

const formatter = new Intl.DateTimeFormat("th-TH", {
  timeZone: "Asia/Bangkok",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});
const time = (at: string) => formatter.format(new Date(at));

export function Question({ prompt }: { prompt: string }) {
  return (
    <div className="ask-question" dir="auto">
      {prompt}
    </div>
  );
}

export function Transcript({
  turns,
  archive = false,
}: {
  turns: AssistantTurn[];
  archive?: boolean;
}) {
  return (
    <>
      {turns.map(({ seq, prompt, answer, at, hidden }) => (
        <article key={seq} className="ask-earlier">
          {archive && <time dateTime={at}>{time(at)}</time>}
          {!hidden && <Question prompt={prompt} />}
          <div className="ask-reply">
            {answer.title && answer.title !== prompt && (
              <Text size="sm" fw={600}>
                {answer.title}
              </Text>
            )}
            <Text size="sm">
              {answer.summary.replace(/\*\*([^*\n]+)\*\*/g, "$1")}
            </Text>
            {answer.model && (
              <small className="ask-source">
                ตอบโดย {modelName(answer.model)}
              </small>
            )}
            {answer.notice && (
              <Text c="var(--warning)" size="sm">
                {answer.notice}
              </Text>
            )}
            {!answer.conversation && answer.items.length > 0 && (
              <Spoiler
                maxHeight={0}
                showLabel={"ดูรายละเอียด " + answer.items.length + " รายการ"}
                hideLabel="ย่อรายละเอียด"
              >
                {answer.items.map((item, i) => (
                  <div className="ask-record" key={i}>
                    <strong>{item.label}</strong> · {item.detail}
                  </div>
                ))}
              </Spoiler>
            )}
          </div>
        </article>
      ))}
    </>
  );
}

// Keep the in-progress editor mounted while looking up a previous exchange.
// Previewing an archive must never replay its buttons or replace the draft.
export function HistoryPanel({
  thread,
  latest,
  previewOnly,
  locked,
  overlay,
  select,
}: {
  thread?: string;
  latest: number;
  previewOnly: boolean;
  locked: boolean;
  overlay: boolean;
  select: (id?: string) => void;
}) {
  const [preview, show] = useState<string>();
  return (
    <aside
      className="ask-history"
      aria-label="ประวัติแชต"
      data-overlay={overlay || undefined}
    >
      {preview ? (
        <HistoryPreview thread={preview} back={() => show(undefined)} />
      ) : (
        <Conversations
          current={thread}
          latest={latest}
          locked={locked}
          previewOnly={previewOnly}
          select={(id) => {
            if (id && previewOnly) show(id);
            else select(id);
          }}
        />
      )}
    </aside>
  );
}

function HistoryPreview({
  thread,
  back,
}: {
  thread: string;
  back: () => void;
}) {
  const { d } = useOffice();
  const scope = useRef(d.context);
  const scroll = useRef<HTMLDivElement>(null);
  const [page, setPage] =
    useState<Awaited<ReturnType<typeof api.assistantHistory>>>();
  const [failed, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    api
      .assistantHistory(scope.current, thread)
      .then((result) => {
        if (!live) return;
        if (result.turns.length) setPage(result);
        else fail(true);
      })
      .catch(() => {
        if (live) fail(true);
      });
    return () => {
      live = false;
    };
  }, [thread, attempt]);
  useEffect(() => {
    const box = scroll.current;
    if (box && page) box.scrollTop = box.scrollHeight;
  }, [page]);
  return (
    <div className="helper-layout">
      <div className="helper-scope">
        <Button
          variant="subtle"
          size="sm"
          leftSection={<ArrowLeft size={15} />}
          onClick={back}
        >
          ทุกแชต
        </Button>
      </div>
      <div className="helper-scroll" ref={scroll}>
        <div className="helper-content">
          {page ? (
            <>
              {page.more && (
                <EarlierMessages first={page.turns[0]!} scroll={scroll} />
              )}
              <Transcript turns={page.turns} archive />
            </>
          ) : failed ? (
            <Text role="alert" size="sm">
              โหลดประวัติไม่ได้
              <Button
                variant="subtle"
                onClick={() => {
                  fail(false);
                  retry((n) => n + 1);
                }}
              >
                ลองใหม่
              </Button>
            </Text>
          ) : (
            <Loader size="sm" aria-label="กำลังเปิดประวัติ" />
          )}
        </div>
      </div>
    </div>
  );
}

// The archive is read-only. Never replay a saved turn as a pending action.
export function EarlierMessages({
  first,
  scroll,
}: {
  first: AssistantTurn;
  scroll: React.RefObject<HTMLDivElement | null>;
}) {
  const { d } = useOffice();
  const [rows, setRows] = useState<AssistantTurn[]>([]);
  const [pending, wait] = useState(false);
  const [more, setMore] = useState(true);
  const [failed, fail] = useState(false);
  async function load() {
    wait(true);
    fail(false);
    try {
      const page = await api.assistantHistory(
        d.context,
        first.thread,
        (rows[0] ?? first).seq,
      );
      const before = scroll.current?.scrollHeight ?? 0;
      setRows((prev) => [...page.turns, ...prev]);
      setMore(page.more);
      requestAnimationFrame(() => {
        const box = scroll.current;
        if (box) box.scrollTop += box.scrollHeight - before;
      });
    } catch {
      fail(true);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      {failed && (
        <Text role="alert" size="sm">
          โหลดข้อความไม่ได้ ลองอีกครั้งได้ครับ
        </Text>
      )}
      {more && (
        <Group justify="center" mb="md">
          <Button variant="default" size="sm" loading={pending} onClick={load}>
            โหลดข้อความก่อนหน้า
          </Button>
        </Group>
      )}
      <Transcript turns={rows} />
    </>
  );
}
