import { useEffect, useRef, useState } from "react";
import type {
  AssistantThread,
  AssistantTurn,
  NetworkNode,
} from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { Button } from "../components/Controls";
import { byId, dateTime, useOffice } from "../lib/context";
import { nodeTitle } from "../lib/network-labels";
import { api } from "../services/http";

// Open only on demand. The preview stays in the current user's scope until
// they review one specific answer and explicitly share that text.
export function NetworkNoteSource({ node }: { node: NetworkNode }) {
  const { d, edit, run } = useOffice();
  const scope = useRef(d.context);
  const [thread, choose] = useState("");
  const [threads, setThreads] = useState<AssistantThread[]>([]);
  const [turns, setTurns] = useState<AssistantTurn[]>([]);
  const [loading, wait] = useState(true);
  const [error, fail] = useState(false);
  const [attempt, retry] = useState(0);
  useEffect(() => {
    let live = true;
    async function read() {
      wait(true);
      fail(false);
      try {
        if (!thread) {
          const page = await api.assistantThreads(scope.current);
          if (live) setThreads(page.threads);
        } else {
          const page = await api.assistantHistory(scope.current, thread);
          if (live)
            setTurns(
              page.turns
                .filter(
                  (t) => !t.hidden && t.answer.conversation && t.answer.model,
                )
                .reverse(),
            );
        }
      } catch {
        if (live) fail(true);
      } finally {
        if (live) wait(false);
      }
    }
    void read();
    return () => {
      live = false;
    };
  }, [thread, attempt]);
  const review = (turn: AssistantTurn) =>
    edit({
      title: "ตรวจโน้ตก่อนแชร์กับทีม",
      note: (
        <div className="n-note-review">
          <p>
            {nodeTitle(node)} · ร่างโดย Ask AI · {turn.answer.model}
          </p>
          <p className="network-prose">{turn.answer.summary}</p>
          <p>ทีมจะเห็นเฉพาะข้อความนี้กับชื่อผู้อนุมัติ แชตที่เหลือยังเป็นส่วนตัว</p>
        </div>
      ),
      sameRecord: (data) =>
        byId(data.network?.nodes ?? [], node.id)?.version === node.version,
      submit: "อนุมัติและเพิ่มโน้ต",
      save: () =>
        run("network.log", {
          id: node.id,
          version: node.version,
          knowledge: true,
          text: turn.answer.summary,
          sourceThread: turn.thread,
          sourceTurn: turn.seq,
          approveNote: true,
        }),
    });
  return (
    <div className="n-note-source">
      {!!threads.length && (
        <AdminSelect
          label="แชตล่าสุดของคุณ"
          placeholder="เลือกแชต"
          searchable
          value={thread}
          data={threads.map((t) => ({
            value: t.thread,
            label: t.title + " · " + dateTime(t.at),
          }))}
          onChange={(id) => {
            setTurns([]);
            choose(id);
          }}
          comboboxProps={{ withinPortal: false }}
        />
      )}
      {loading ? (
        <p role="status">กำลังโหลด…</p>
      ) : error ? (
        <p role="alert">
          เปิดประวัติไม่ได้{" "}
          <Button onClick={() => retry(attempt + 1)}>ลองอีกครั้ง</Button>
        </p>
      ) : !threads.length ? (
        <p>ยังไม่มีประวัติ Ask AI ในรุ่นและสิทธิ์นี้</p>
      ) : thread && !turns.length ? (
        <p>
          ไม่พบคำตอบที่ใช้ได้ใน 30 ข้อความล่าสุด
          เลือกได้เฉพาะข้อความจากโมเดลที่ไม่มีข้อมูลจากเครื่องมือและยาวไม่เกิน 2,000 ตัวอักษร
        </p>
      ) : (
        turns.map((turn) => (
          <div className="n-note-choice" key={turn.seq}>
            <div>
              <small>
                {turn.answer.model} · {dateTime(turn.at)}
              </small>
              <p>{turn.answer.summary}</p>
            </div>
            <Button onClick={() => review(turn)}>ตรวจโน้ต</Button>
          </div>
        ))
      )}
    </div>
  );
}
