import { useEffect, useRef, useState } from "react";
import { Loader, Stack, Text, UnstyledButton } from "@mantine/core";
import { MessageCircle, SquarePen } from "lucide-react";
import type { AssistantThread } from "@c2t/types/office";
import { Button, SearchBox } from "./Controls";
import { dateInput, day, time, useOffice } from "../lib/context";
import { api } from "../services/http";
import "./assistant-conversations.css";

export function Conversations({
  current,
  previewOnly = false,
  select,
  locked,
  latest,
}: {
  current?: string;
  previewOnly?: boolean;
  select: (id?: string) => void;
  locked: boolean;
  latest: number;
}) {
  const { d } = useOffice();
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
      <Button
        icon={SquarePen}
        onClick={() => select()}
        disabled={locked || previewOnly}
      >
        แชตใหม่
      </Button>
      {previewOnly && (
        <Text size="sm" c="dimmed">
          ดูแชตเก่าได้โดยไม่ปิดร่างที่กำลังแก้ไข
        </Text>
      )}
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
                aria-current={current === h.thread ? "page" : undefined}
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
