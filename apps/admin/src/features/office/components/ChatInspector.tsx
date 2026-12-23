import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Eye, RefreshCw, X } from "lucide-react";
import type { ChatReview } from "@c2t/types/office";
import { api } from "../services/http";
import { useOffice, dateTime } from "../lib/context";
import { Button, Empty, IconButton } from "./Controls";

export function ChatInspector({
  header,
  person,
  take,
}: {
  header: ReactNode;
  person: string;
  take?: () => void;
}) {
  const { d } = useOffice();
  const [review, setReview] = useState<ChatReview>();
  const [busy, pending] = useState(false);
  const [error, fail] = useState("");
  const stream = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  useLayoutEffect(() => {
    const el = stream.current;
    if (el && review) el.scrollTop = el.scrollHeight - position.current;
  }, [review]);
  async function inspect(before?: number) {
    if (busy) return;
    pending(true);
    fail("");
    try {
      const data = await api.inspectChat(d.context, person, before);
      const el = stream.current;
      position.current = before && el ? el.scrollHeight - el.scrollTop : 0;
      setReview(
        before && review
          ? {
              ...review,
              before: data.before,
              posts: [...data.posts, ...review.posts],
            }
          : data,
      );
    } catch (e) {
      setReview(undefined);
      fail(e instanceof Error ? e.message : "เปิดแชตไม่ได้ โปรดลองอีกครั้ง");
    } finally {
      pending(false);
    }
  }
  const handover = take && (
    <Button disabled={busy} onClick={take}>
      รับช่วงแชต
    </Button>
  );
  return (
    <div className="talk-body">
      {header}
      {!review ? (
        <Empty
          title="ตรวจบทสนทนาสมาชิกกับ RM"
          hint={
            error ||
            "ระบบบันทึกว่าใครเปิดอ่าน สมาชิกยังมี RM คนเดิม และงานรอตอบยังอยู่ในคิวของ RM"
          }
          action={
            <div className="review-buttons">
              <Button
                icon={Eye}
                kind="primary"
                disabled={busy}
                onClick={() => void inspect()}
              >
                {busy ? "กำลังเปิด…" : "เปิดอ่าน"}
              </Button>
              {handover}
            </div>
          }
        />
      ) : (
        <>
          <div className="review-toolbar">
            <span role="status">
              <strong>อ่านอย่างเดียว</strong> ·{" "}
              {busy ? "กำลังโหลด…" : "ข้อมูล ณ " + dateTime(review.checkedAt)}
            </span>
            <IconButton
              title="โหลดข้อความล่าสุด"
              icon={RefreshCw}
              disabled={busy}
              onClick={() => void inspect()}
            />
            {handover}
            <IconButton
              title="ปิดการตรวจอ่าน"
              icon={X}
              disabled={busy}
              onClick={() => setReview(undefined)}
            />
          </div>
          <div
            className="talk-stream"
            ref={stream}
            aria-label="ประวัติแชตสมาชิกกับ RM"
            role="region"
            tabIndex={0}
          >
            {review.before && (
              <div className="review-buttons">
                <Button
                  disabled={busy}
                  onClick={() => void inspect(review.before)}
                >
                  โหลดข้อความก่อนหน้า
                </Button>
              </div>
            )}
            {!review.posts.length && (
              <p className="talk-hello">ยังไม่มีข้อความระหว่างสมาชิกกับ RM</p>
            )}
            {review.posts.map((m) =>
              m.system ? (
                <div className="talk-date" key={m.id}>
                  {dateTime(m.at)} · {m.text}
                </div>
              ) : (
                <div
                  key={m.id}
                  className={"talk-wrap" + (m.staff ? " mine" : "")}
                >
                  <div className="talk-message">
                    <div className="talk-author">
                      {m.name} <span>{m.staff ? "เจ้าหน้าที่" : "สมาชิก"}</span>{" "}
                      <time>{dateTime(m.at)}</time>
                    </div>
                    <div className="talk-bubble">
                      <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
                      {m.hasFile && (
                        <small>มีไฟล์แนบ · เปิดไฟล์ไม่ได้ในโหมดตรวจอ่าน</small>
                      )}
                    </div>
                  </div>
                </div>
              ),
            )}
          </div>
          <div className="review-disclosure">
            ถ้าต้องการตอบ ให้รับช่วงแชต ระบบจะแจ้งชื่อคุณให้สมาชิกทราบ
          </div>
        </>
      )}
    </div>
  );
}
