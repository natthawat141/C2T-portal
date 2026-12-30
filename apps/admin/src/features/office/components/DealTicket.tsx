import { Group, Stack } from "@mantine/core";
import { ArrowLeftRight, CornerUpLeft, UserRoundCheck } from "lucide-react";
import type { Deal, Need } from "@c2t/types/office";
import { dateTime, useOffice } from "../lib/context";
import { Button, Name } from "./Controls";

type Props = {
  deal: Deal;
  need?: Need;
  closed: boolean;
  blocked: boolean;
  hasBD: boolean;
  onAssign?: () => void;
  onReturn?: () => void;
  onAccept?: () => void;
  onAskRM?: () => void;
};

export function DealTicket({
  deal: t,
  need,
  closed,
  blocked,
  hasBD,
  onAssign,
  onAccept,
  onReturn,
  onAskRM,
}: Props) {
  const { d, go, can, busy } = useOffice();
  const person = d.people.find((p) => p.id === t.person);
  const due = t.due && !closed && !blocked;
  const overdue = due && Date.parse(t.due) < Date.parse(d.now);
  const unassigned = !closed && !blocked && !t.owner;
  const heading = closed
    ? "ผลการดำเนินงาน"
    : blocked
      ? t.paused
        ? "พักการติดตาม"
        : "รอสมาชิกอนุญาต"
      : unassigned
        ? "รอมอบหมาย BD"
        : t.awaitingAcceptance
          ? onAccept
            ? "รอคุณรับเรื่อง"
            : "รอ BD รับเรื่อง"
          : t.stage === "returned"
            ? "ข้อมูลที่ BD ขอจาก RM"
            : "ขั้นตอนถัดไป";
  const next = blocked
    ? t.paused
      ? t.description
      : "ขอให้สมาชิกยืนยันขอบเขตอีกครั้งก่อนติดต่อ"
    : unassigned
      ? onAssign
        ? "ยืนยันชื่อ BD และข้อมูลที่จะส่งต่อกับสมาชิกก่อนมอบหมาย"
        : "หัวหน้าทีมกำลังจัดผู้รับผิดชอบ"
      : t.awaitingAcceptance
        ? onAccept
          ? "ตรวจข้อมูลที่สมาชิกอนุญาตแล้วรับเรื่อง หรือคืนให้หัวหน้าพร้อมเหตุผล"
          : "รอผู้รับผิดชอบยืนยันก่อนเปิดห้องคุยร่วมกับสมาชิก"
        : t.next;
  return (
    <Stack gap="md" className="last-contact">
      <Group justify="space-between" gap="xs">
        <h2 className="preline">{t.topic}</h2>
        {t.openedAt && <small>เปิดเคสเมื่อ {dateTime(t.openedAt)}</small>}
      </Group>
      {!t.paused && (
        <>
          <Group justify="space-between" gap="xs">
            <Name value={t.name} size={34} secondary={person?.company} />
            <small>RM · {t.rmName || "ยังไม่มอบหมาย"}</small>
          </Group>
          <Stack gap={5}>
            <h3>ความต้องการของสมาชิก</h3>
            <p className="preline">{t.description}</p>
          </Stack>
        </>
      )}
      <Stack
        gap="xs"
        bg={unassigned || onAccept ? "var(--accent-soft)" : "var(--field)"}
        p="sm"
        style={{ borderRadius: "var(--radius)" }}
      >
        <Group justify="space-between" gap="xs">
          <h3>{heading}</h3>
          {due && (
            <small className={overdue ? "op-alert" : undefined}>
              {overdue ? "เลยนัด " : "นัดติดตาม "}
              {dateTime(t.due)}
            </small>
          )}
        </Group>
        {!!t.assigned && !t.paused && <div>BD · {t.assigned}</div>}
        {next && <p className="preline">{next}</p>}
        {unassigned && t.released && (
          <p className="preline">
            <strong>{t.released.by} คืนเรื่อง</strong> · {t.released.reason}
          </p>
        )}
        {(onAssign || onAccept || onReturn) && (
          <Group gap="xs">
            {onAssign &&
              (hasBD ? (
                <Button
                  kind={unassigned ? "primary" : ""}
                  icon={ArrowLeftRight}
                  onClick={onAssign}
                >
                  {unassigned ? "มอบหมาย BD" : "เปลี่ยน BD"}
                </Button>
              ) : (
                <>
                  <small>
                    {unassigned ? "รุ่นนี้ยังไม่มี BD" : "ไม่มี BD คนอื่นในรุ่นนี้"} ให้ Root
                    เพิ่มผู้รับผิดชอบ
                  </small>
                  {can("staff.create") && (
                    <Button onClick={() => go({ view: "staff" })}>
                      เปิดบัญชีเจ้าหน้าที่
                    </Button>
                  )}
                </>
              ))}
            {onAccept && (
              <Button
                kind="primary"
                icon={UserRoundCheck}
                disabled={busy}
                onClick={onAccept}
              >
                รับเรื่อง
              </Button>
            )}
            {onAskRM && <Button onClick={onAskRM}>ถาม RM เพิ่ม</Button>}
            {onReturn && (
              <Button icon={CornerUpLeft} onClick={onReturn}>
                คืนหัวหน้าทีม
              </Button>
            )}
          </Group>
        )}
      </Stack>
      {need && (
        <Group justify="space-between" gap="xs">
          <small>
            {[
              need.recipientName &&
                (unassigned ? "ผู้รับเดิม · " : "ผู้รับที่ยืนยัน · ") + need.recipientName,
              need.confirmedAt && "ยืนยันเมื่อ " + dateTime(need.confirmedAt),
            ]
              .filter(Boolean)
              .join(" · ")}
          </small>
          <Button
            kind="flat"
            onClick={() => go({ view: "needs", id: need.id })}
          >
            ดูคำขอต้นทาง
          </Button>
        </Group>
      )}
    </Stack>
  );
}
