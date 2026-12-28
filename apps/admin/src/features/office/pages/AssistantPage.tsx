import { useEffect, useRef, useState } from "react";
import { Drawer, Loader, Stack, Text } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { PanelLeftOpen, PanelLeftClose, SquarePen } from "lucide-react";
import type { AssistantTurn } from "@c2t/types/office";
import { Button, Header, IconButton } from "../components/Controls";
import { Conversations } from "../components/AssistantConversations";
import Workspace from "../components/AssistantWorkspace";
import { useOffice } from "../lib/context";
import { api } from "../services/http";
import "./assistant-page.css";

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
    <Conversations
      current={id}
      latest={latest}
      select={select}
      locked={locked}
    />
  );
  return (
    <>
      <Header
        crumb={
          <IconButton
            icon={narrow || hidden ? PanelLeftOpen : PanelLeftClose}
            title="ประวัติแชต"
            aria-expanded={narrow ? drawer : !hidden}
            onClick={() => (narrow ? show(true) : hide(!hidden))}
          />
        }
      >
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
              close={() => show(false)}
              page={{ ...chat, latest, record, lock, drafts: drafts.current }}
            />
          )}
        </section>
      </div>
    </>
  );
}
