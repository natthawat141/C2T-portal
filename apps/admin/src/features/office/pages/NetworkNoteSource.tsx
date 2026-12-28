import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type {
  AssistantThread,
  AssistantTurn,
  NetworkNode,
} from "@c2t/types/office";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { Avatar, Button } from "../components/Controls";
import { dateTime, fullDate, time, useOffice } from "../lib/context";
import { nodeTitle } from "../lib/network-labels";
import { api } from "../services/http";

export type NoteDraft = {
  turn: AssistantTurn;
  version: number;
  id: string;
  grant: string;
  cohort: string;
};

export function NetworkNoteReview({
  node,
  draft,
  approved,
}: {
  node: NetworkNode;
  draft: NoteDraft;
  approved: () => void;
}) {
  const { d, run, busy, can } = useOffice();
  const title = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  const [failed, setFailed] = useState(false);
  const { turn } = draft;
  const valid =
    draft.id === node.id &&
    draft.version === node.version &&
    d.context.grant === draft.grant &&
    d.context.cohort === draft.cohort &&
    node.central &&
    can("network.log");
  useLayoutEffect(() => {
    mounted.current = true;
    title.current?.focus({ preventScroll: true });
    return () => {
      mounted.current = false;
    };
  }, []);
  const approve = async () => {
    if (!valid || busy) return;
    setFailed(false);
    const result = await run("network.log", {
      id: draft.id,
      version: draft.version,
      knowledge: true,
      text: turn.answer.summary,
      sourceThread: turn.thread,
      sourceTurn: turn.seq,
      approveNote: true,
    });
    if (!mounted.current) return;
    if (result) approved();
    else setFailed(true);
  };
  return (
    <section className="n-review" aria-label="ตรวจโน้ตก่อนแชร์กับทีม">
      <div className="scroll-page">
        <div className="n-review-page">
          <h2 ref={title} tabIndex={-1}>
            ตรวจโน้ตก่อนแชร์กับทีม
          </h2>
          <div className="n-review-lead">
            <Avatar name={nodeTitle(node)} size={44} />
            <div>
              <strong>{nodeTitle(node)}</strong>
              <p>
                โน้ตของทีม · รุ่น {d.cohort.number} {d.cohort.label}
              </p>
            </div>
          </div>
          <div className="n-review-layout">
            <div className="n-review-content">
              <h3>ข้อความที่ทีมจะเห็น</h3>
              <p className="network-prose">{turn.answer.summary}</p>
            </div>
            <aside>
              <h3>การแชร์โน้ต</h3>
              <p>ทีมที่เข้าถึงรายชื่อนี้จะเห็นโน้ตและชื่อผู้อนุมัติ ข้อความอื่นในแชตยังเป็นส่วนตัว</p>
              <dl>
                <dt>อนุมัติในชื่อ</dt>
                <dd>{d.context.name}</dd>
                <dt>ร่างโดย Ask AI</dt>
                <dd>{turn.answer.model}</dd>
                <dd>
                  {fullDate(turn.at)} · {time(turn.at)} น.
                </dd>
              </dl>
            </aside>
          </div>
        </div>
      </div>
      <footer className="n-review-rail">
        <div>
          {!valid ? (
            <p role="alert">ข้อมูลรายชื่อเปลี่ยนแล้ว โปรดกลับไปตรวจอีกครั้ง</p>
          ) : (
            failed && <p role="alert">ยังบันทึกไม่ได้ โปรดตรวจสิทธิ์และลองอีกครั้ง</p>
          )}
          <Button kind="quiet" disabled={busy} onClick={() => history.back()}>
            ยกเลิก
          </Button>
          <Button kind="primary" disabled={!valid || busy} onClick={approve}>
            {busy ? "กำลังบันทึก…" : "อนุมัติและเพิ่มโน้ต"}
          </Button>
        </div>
      </footer>
    </section>
  );
}

// Open only on demand. The preview stays in the current user's scope until
// they review one specific answer and explicitly share that text.
export function NetworkNoteSource({
  node,
  review,
}: {
  node: NetworkNode;
  review: (draft: NoteDraft) => void;
}) {
  const { d } = useOffice();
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
            <Button
              onClick={() =>
                review({
                  turn,
                  id: node.id,
                  version: node.version,
                  grant: scope.current.grant,
                  cohort: scope.current.cohort,
                })
              }
            >
              ตรวจโน้ต
            </Button>
          </div>
        ))
      )}
    </div>
  );
}
