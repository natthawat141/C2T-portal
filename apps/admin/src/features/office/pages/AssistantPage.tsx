import { useEffect, useRef, useState } from "react";
import { Drawer, Loader, Stack, Text, UnstyledButton } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { History, MessageCircle, SquarePen } from "lucide-react";
import type { AssistantThread, AssistantTurn } from "@c2t/types/office";
import { Button, Header, IconButton, SearchBox } from "../components/Controls";
import Workspace from "../components/AssistantWorkspace";
import { dateInput, day, time, useOffice } from "../lib/context";
import { api } from "../services/http";
import "./assistant-page.css";

function Conversations({
  select,
  locked,
  latest,
}: {
  select: (id?: string) => void;
  locked: boolean;
  latest: number;
}) {
  const { d, q } = useOffice();
  const scope = useRef(d.context);
  const [search, setSearch] = useState("");
  const [heads, setHeads] = useState<AssistantThread[]>([]);
  const [more, setMore] = useState(false);
  const [pending, setPending] = useState(true);
  const [failed, setFailed] = useState(false);
  const [request, load] = useState<{ before?: number; version: number }>({
    version: latest,
  });
  useEffect(() => {
    let live = true;
    const before = request.version === latest ? request.before : undefined;
    setFailed(false);
    setPending(true);
    api
      .assistantThreads(scope.current, before)
      .then((result) => {
        if (!live) return;
        setHeads((rows) =>
          before ? [...rows, ...result.threads] : result.threads,
        );
        setMore(result.more);
      })
      .catch(() => {
        if (live) setFailed(true);
      })
      .finally(() => {
        if (live) setPending(false);
      });
    return () => {
      live = false;
    };
  }, [request, latest]);
  const query = search.trim().toLowerCase();
  const matching = heads.filter((h) => h.title.toLowerCase().includes(query));
  const today = (at: string) =>
    dateInput(at).slice(0, 10) === dateInput(d.now).slice(0, 10);
  return (
    <div className="ai-history">
      <Button icon={SquarePen} onClick={() => select()} disabled={locked}>
        แชตใหม่
      </Button>
      <SearchBox value={search} onChange={setSearch} placeholder="ค้นหาชื่อแชต" />
      <div className="ai-history-list" aria-busy={pending}>
        {matching.map((h, i) => {
          const recent = today(h.at);
          return (
            <div key={h.thread}>
              {(!i || recent !== today(matching[i - 1]!.at)) && (
                <h3>{recent ? "วันนี้" : "ก่อนหน้านี้"}</h3>
              )}
              <UnstyledButton
                className="ai-thread"
                aria-current={q.id === h.thread ? "page" : undefined}
                disabled={locked}
                title={h.title}
                onClick={() => select(h.thread)}
              >
                <span>{h.title || "บทสนทนา"}</span>
                <time dateTime={h.at}>{recent ? time(h.at) : day(h.at)}</time>
              </UnstyledButton>
            </div>
          );
        })}
        {!pending && !matching.length && !failed && (
          <Stack gap={8} align="center" mt="xl">
            <MessageCircle size={20} aria-hidden />
            <Text size="sm">
              {query ? "ไม่พบชื่อนี้ในแชตที่โหลดแล้ว" : "ยังไม่มีประวัติแชต"}
            </Text>
          </Stack>
        )}
        {pending ? (
          <Loader size="xs" my="md" aria-label="กำลังโหลดประวัติ" />
        ) : (
          <>
            {failed && (
              <Text role="alert" size="sm">
                โหลดประวัติไม่ได้
              </Text>
            )}
            {(failed || more) && (
              <Button
                kind="quiet"
                onClick={() => {
                  const before = failed
                    ? request.version === latest
                      ? request.before
                      : undefined
                    : heads.at(-1)?.latest;
                  load({ before, version: latest });
                }}
              >
                {failed ? "ลองใหม่" : "ดูแชตก่อนหน้า"}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  );
}

type Conversation = {
  id?: string;
  initial: AssistantTurn[];
  more: boolean;
  key: number;
};
const empty = { initial: [], more: false, key: 0 };
export default function AssistantPage() {
  const { d, q, go } = useOffice();
  const scope = useRef(d.context);
  const [chat, open] = useState<Conversation | undefined>(empty);
  const [latest, refresh] = useState(0);
  const [locked, lock] = useState(false);
  const [failed, fail] = useState<string>();
  const [attempt, retry] = useState(0);
  const narrow = useMediaQuery("(max-width: 1030px)");
  const [hidden, hide] = useState(false);
  const [drawer, show] = useState(false);
  const id = q.id;
  const drafts = useRef(new Map<string, string>());
  const waiting = !chat || id !== chat.id;
  useEffect(() => {
    if (!waiting) return;
    lock(false);
    fail(undefined);
    if (!id) {
      open(empty);
      return;
    }
    // Discard the old snapshot even if loading the new thread fails. Going
    // back must re-read all turns, including the ones sent since opening it.
    open(undefined);
    let live = true;
    api
      .assistantHistory(scope.current, id)
      .then((result) => {
        if (!live) return;
        if (!result.turns.length) fail(id);
        else open({ id, key: 0, initial: result.turns, more: result.more });
      })
      .catch(() => {
        if (live) fail(id);
      });
    return () => {
      live = false;
    };
  }, [waiting, id, attempt]);
  function select(thread?: string) {
    show(false);
    if (locked) return;
    if (thread !== id) go({ view: "ai", id: thread });
    else if (!thread) {
      drafts.current.delete("");
      open((prev) => ({ ...empty, key: (prev?.key ?? 0) + 1 }));
    }
  }
  function record(turn: AssistantTurn) {
    refresh(turn.seq);
    // The first response gives a new conversation its permanent URL. Keep
    // the live workspace mounted so draft editors and actions survive it.
    if (!id) {
      open((prev) => prev && { ...prev, id: turn.thread });
      go({ view: "ai", id: turn.thread }, true);
    }
  }
  const history = (
    <Conversations latest={latest} select={select} locked={locked} />
  );
  return (
    <>
      <Header>
        <IconButton
          icon={History}
          title="ประวัติแชต"
          aria-expanded={narrow ? drawer : !hidden}
          onClick={() => (narrow ? show(true) : hide(!hidden))}
        />
        {(narrow || hidden) && (
          <IconButton
            icon={SquarePen}
            title="แชตใหม่"
            disabled={locked}
            onClick={() => select()}
          />
        )}
      </Header>
      <div className="ai-page">
        {narrow ? (
          <Drawer
            opened={drawer}
            onClose={() => show(false)}
            position="left"
            size="min(320px, 90vw)"
            title="ประวัติแชต"
            classNames={{ body: "ai-history-drawer" }}
          >
            {history}
          </Drawer>
        ) : (
          !hidden && <aside aria-label="ประวัติแชต">{history}</aside>
        )}
        <section className="ai-conversation" aria-label="สนทนากับ AI">
          {waiting ? (
            <Stack align="center" justify="center" h="100%">
              {failed && failed === id ? (
                <>
                  <Text role="alert">เปิดแชตนี้ไม่ได้ในสิทธิ์และรุ่นปัจจุบัน</Text>
                  <Button onClick={() => retry((n) => n + 1)}>ลองใหม่</Button>
                </>
              ) : (
                <Loader size="sm" aria-label="กำลังเปิดแชต" />
              )}
            </Stack>
          ) : (
            <Workspace
              key={chat.key}
              modelSlot={null}
              close={() => show(false)}
              closeHistory={() => show(false)}
              history={false}
              page={{ ...chat, latest, record, lock, drafts: drafts.current }}
            />
          )}
        </section>
      </div>
    </>
  );
}
