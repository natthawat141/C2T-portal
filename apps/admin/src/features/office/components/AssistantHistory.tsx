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
import { ArrowLeft, ChevronRight } from "lucide-react";
import type { AssistantThread, AssistantTurn } from "@c2t/types/office";
import { api } from "../services/http";
import { modelName } from "../lib/assistantModels";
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

type Props = { resume?: (turns: AssistantTurn[]) => void; close: () => void };
export function HistoryPanel({ resume, close }: Props) {
  const { d } = useOffice();
  const scope = useRef(d.context);
  const [heads, setHeads] = useState<AssistantThread[]>([]);
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [moreHeads, more] = useState(false);
  const [earlier, older] = useState(false);
  const [pending, wait] = useState(true);
  const [error, fail] = useState("");
  const [attempt, retry] = useState(0);
  const scroll = useRef<HTMLDivElement>(null);
  const opened = turns.length > 0;
  const message = "โหลดประวัติไม่ได้ กรุณาตรวจสิทธิ์แล้วลองอีกครั้ง";
  useEffect(() => {
    let live = true;
    api
      .assistantThreads(scope.current)
      .then((r) => {
        if (live) {
          setHeads(r.threads);
          more(r.more);
        }
      })
      .catch(() => {
        if (live) fail(message);
      })
      .finally(() => {
        if (live) wait(false);
      });
    return () => {
      live = false;
    };
  }, [attempt]);
  async function load(thread?: string, before?: number) {
    if (pending) return;
    wait(true);
    fail("");
    try {
      if (thread) {
        const page = await api.assistantHistory(scope.current, thread, before);
        const previous = scroll.current?.scrollHeight || 0;
        setTurns((t) => (before ? [...page.turns, ...t] : page.turns));
        older(page.more);
        requestAnimationFrame(() => {
          const box = scroll.current;
          if (box)
            box.scrollTop = before
              ? box.scrollHeight - previous
              : box.scrollHeight;
        });
      } else {
        const page = await api.assistantThreads(
          scope.current,
          heads.at(-1)?.latest,
        );
        setHeads((h) => [...h, ...page.threads]);
        more(page.more);
      }
    } catch {
      fail(message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="helper-layout ask-history">
      <div className="helper-scope">
        {opened ? (
          <Button
            variant="subtle"

            size="sm"
            disabled={pending}
            leftSection={<ArrowLeft size={15} />}
            onClick={() => {
              setTurns([]);
              fail("");
              scroll.current?.scrollTo({ top: 0 });
            }}
          >
            ทุกแชต
          </Button>
        ) : (
          <strong>ประวัติแชตของฉัน</strong>
        )}
        <span>
          {d.context.title} · รุ่น {d.cohort.number}
        </span>
      </div>
      <div className="helper-scroll" ref={scroll}>
        <div className="helper-content">
          {opened ? (
            <>
              {earlier && (
                <Button
                  variant="default"

                  size="sm"
                  disabled={pending}
                  onClick={() => void load(turns[0]!.thread, turns[0]!.seq)}
                >
                  โหลดข้อความก่อนหน้า
                </Button>
              )}
              <Transcript turns={turns} archive />
            </>
          ) : (
            <Stack gap={0}>
              {heads.map((h) => (
                <UnstyledButton
                  key={h.thread}
                  className="ask-history-row"
                  disabled={pending}
                  onClick={() => void load(h.thread)}
                >
                  <span>
                    <Text component="span" size="sm" fw={600} lineClamp={2}>
                      {h.title}
                    </Text>
                    <small>
                      {time(h.at)} · {h.count} รายการ
                    </small>
                  </span>
                  <ChevronRight size={16} aria-hidden />
                </UnstyledButton>
              ))}
              {moreHeads && (
                <Button
                  variant="subtle"

                  disabled={pending}
                  onClick={() => void load()}
                >
                  ดูแชตก่อนหน้า
                </Button>
              )}
              {!pending && !heads.length && !error && (
                <Stack align="center" mt="xl" gap="xs">
                  <h3>ยังไม่มีประวัติแชต</h3>
                  <Button color="ink" variant="default" onClick={close}>
                    เริ่มถาม Ask AI
                  </Button>
                </Stack>
              )}
            </Stack>
          )}
          {pending && (
            <Group justify="center" py="sm">
              <Loader color="ink" size="sm" aria-label="กำลังเปิดประวัติ" />
            </Group>
          )}
          {error && (
            <Text role="alert" c="red" size="sm">
              {error}{" "}
              {!heads.length && (
                <Button
                  variant="subtle"
                  onClick={() => {
                    wait(true);
                    fail("");
                    retry((x) => x + 1);
                  }}
                >
                  ลองใหม่
                </Button>
              )}
            </Text>
          )}
        </div>
      </div>
      <Group className="helper-scope ask-history-foot" justify="space-between">
        <Group gap={6} wrap="nowrap">
          <span>ประวัติแชตบันทึกอัตโนมัติและลบไม่ได้</span>
        </Group>
        {opened && resume && (
          <Button
            size="sm"

            onClick={() => resume(turns)}
          >
            ถามต่อในแชตนี้
          </Button>
        )}
      </Group>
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
