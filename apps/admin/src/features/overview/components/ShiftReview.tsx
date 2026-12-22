import { useWorkClock } from "@/hooks/useWorkClock";
import { useState } from "react";
import { Alert, Button, Modal, Stack, Text } from "@mantine/core";
import { Link } from "react-router";
import type { Detail } from "@/api/cohortTypes";
import { destination } from "@/shared/menuPolicy";
import "./shift-review.css";

export function ShiftReview({
  data,
  tasks,
}: {
  data: Detail;
  tasks: { label: string; count: number; to: string }[];
}) {
  const [opened, setOpened] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const now = useWorkClock();
  const sessions = data.sessions.filter(
    (s) => s.publishedAt && Date.parse(s.endsAt) > now,
  );
  const due = data.calls.filter(
    (c) =>
      c.nextAt &&
      Date.parse(c.nextAt) <= now &&
      sessions.some((s) => s.id === c.sessionId),
  );
  const incoming = data.requests.filter((r) => r.status === "received");
  const active = data.requests.filter((r) => r.status === "in_progress");
  const owners = data.rmOptions
    .map((owner) => ({
      id: owner.id,
      label: owner.administrator.contact,
      count: due.filter(
        (call) =>
          data.members.find((m) => m.id === call.enrollmentId)?.rmGrantId ===
          owner.id,
      ).length,
    }))
    .filter((owner) => owner.count > 0);
  const unassigned = due.filter(
    (call) =>
      !data.rmOptions.some(
        (owner) =>
          owner.id ===
          data.members.find((m) => m.id === call.enrollmentId)?.rmGrantId,
      ),
  ).length;
  const totals = new Map<string, number>();
  for (const task of tasks) {
    const category = task.label.split(" · ")[0];
    totals.set(category, (totals.get(category) ?? 0) + task.count);
  }
  const summary = [
    "ตรวจงานก่อนปิดเวร",
    ...Array.from(totals, ([topic, count]) => topic + " " + count + " รายการ"),
    `โทรซ้ำถึงกำหนด ${due.length} รายการ`,
    `เรื่องใหม่รอรับ ${incoming.length} เรื่อง`,
    `เรื่องที่กำลังดูแล ${active.length} เรื่อง`,
  ].join("\n");
  async function copy() {
    try {
      await navigator.clipboard.writeText(summary);
      setCopyStatus("คัดลอกสรุปแล้ว");
    } catch {
      setCopyStatus("คัดลอกไม่ได้ กรุณาเลือกข้อความสรุปด้วยตนเอง");
    }
  }
  return (
    <>
      <Button
        variant="light"
        onClick={() => {
          setCopyStatus("");
          setOpened(true);
        }}
      >
        ตรวจงานก่อนปิดเวร
      </Button>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title="ตรวจงานก่อนปิดเวร"
        size="lg"
      >
        <Stack gap="md" className="shift-review">
          {tasks.length > 0 && (
            <div>
              <b>งานรอดำเนินการ</b>
              {tasks.map((task) => (
                <Link
                  key={task.to}
                  to={task.to}
                  onClick={() => setOpened(false)}
                >
                  {task.label} · {task.count} รายการ
                </Link>
              ))}
            </div>
          )}
          <div>
            <b>โทรซ้ำถึงกำหนด · {due.length} รายการ</b>
            {!due.length && (
              <Text size="sm" c="dimmed">
                ไม่มีรายการโทรซ้ำถึงกำหนดในคาบที่ยังไม่จบ
              </Text>
            )}
            {owners.map((owner) => (
              <Text size="sm" key={owner.id}>
                {owner.label} · {owner.count} รายการ
              </Text>
            ))}
            {unassigned > 0 && (
              <Text size="sm">ยังไม่มีผู้ดูแลที่ใช้งานอยู่ · {unassigned} รายการ</Text>
            )}
            {sessions.map((session) => {
              const count = due.filter(
                (call) => call.sessionId === session.id,
              ).length;
              return count ? (
                <Link
                  key={session.id}
                  to={
                    destination("calls", data.id) +
                    "&session=" +
                    encodeURIComponent(session.id) +
                    "&filter=due"
                  }
                  onClick={() => setOpened(false)}
                >
                  ดู {session.title} · {count} รายการ
                </Link>
              ) : null;
            })}
          </div>
          <div>
            <b>คำขอช่วยเหลือ</b>
            <Text size="sm">
              เรื่องใหม่รอรับ {incoming.length} · กำลังดูแล {active.length}
            </Text>
            {(incoming.length > 0 || active.length > 0) && (
              <Link
                to={destination("tickets", data.id)}
                onClick={() => setOpened(false)}
              >
                เปิดรายการคำขอช่วยเหลือ
              </Link>
            )}
            {!incoming.length && !active.length && (
              <Text size="sm" c="dimmed">
                ไม่มีคำขอที่เปิดอยู่
              </Text>
            )}
          </div>
          <div>
            <b>สรุปสำหรับส่งต่อ</b>
            <pre>{summary}</pre>
            <Button size="xs" variant="default" onClick={copy}>
              คัดลอกสรุป
            </Button>
          </div>
          {copyStatus && <Alert role="status">{copyStatus}</Alert>}
          <Text size="xs" c="dimmed">
            สรุปไม่ระบุชื่อหรือข้อมูลติดต่อ ตรวจรายการที่เปิดอยู่ก่อนส่งต่อ
          </Text>
        </Stack>
      </Modal>
    </>
  );
}
