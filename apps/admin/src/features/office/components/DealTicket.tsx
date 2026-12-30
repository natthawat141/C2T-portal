import { Group, Stack } from "@mantine/core";
import {
  ArrowLeftRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  CornerUpLeft,
  LockKeyhole,
  MessageCircle,
  PauseCircle,
  UserRoundCheck,
} from "lucide-react";
import type { Deal, Need } from "@c2t/types/office";
import { dateTime, label, useOffice } from "../lib/context";
import { Button, DetailLine, Name } from "./Controls";
import { ReviewSummary } from "./DealReview";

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
  const waiting = !closed && !blocked && t.awaitingAcceptance;
  const returned = !unassigned && t.stage === "returned";
  const bd = d.staff.find((s) => s.role === "B" && s.account === t.owner);
  const peer = bd && d.team?.peers.find((p) => p.id === bd.id);
  const assigned = t.assigned || "BD";
  const heading = closed
    ? "ผลการดำเนินงาน"
    : t.paused
      ? "พักการติดตาม"
      : blocked
        ? "รอสมาชิกอนุญาต"
        : unassigned
          ? onAssign
            ? "เลือก BD ให้สมาชิก"
            : "รอหัวหน้ามอบหมาย BD"
          : waiting
            ? onAccept
              ? "คุณได้รับมอบหมายเคสนี้"
              : "รอ " + assigned + " กดรับเรื่อง"
            : returned
              ? "รอ " + (t.rmName || "RM") + " ตอบคำถามของ BD"
              : "ขั้นตอนถัดไป";
  const next = closed
    ? [label(t.stage), t.next].filter(Boolean).join(" · ")
    : t.paused
      ? t.description
      : blocked
        ? "ขอให้สมาชิกยืนยันขอบเขตอีกครั้งก่อนติดต่อ"
        : unassigned
          ? onAssign
            ? "ตกลงชื่อผู้รับและข้อมูลที่จะส่งกับสมาชิกก่อนมอบหมาย"
            : "หัวหน้าทีมจะเลือกผู้รับหลังสมาชิกอนุญาต"
          : waiting
            ? onAccept
              ? "รับเรื่องเพื่อเริ่มดูแล หรือคืนให้หัวหน้าพร้อมเหตุผล"
              : "เมื่อ BD รับเรื่องแล้ว RM จะเปิดห้องคุยร่วมกับสมาชิกได้"
            : t.next;
  const tone =
    t.paused || blocked || waiting || unassigned || returned
      ? "warning"
      : closed && t.stage !== "won"
        ? "muted"
        : "success";
  const Icon = t.paused
    ? PauseCircle
    : blocked
      ? LockKeyhole
      : unassigned
        ? UserRoundCheck
        : waiting || returned
          ? Clock3
          : CheckCircle2;
  const description = t.description.startsWith(t.topic + "\n")
    ? t.description.slice(t.topic.length).trim()
    : t.description;
  return (
    <Stack gap="md" className="last-contact deal-ticket">
      <Group justify="space-between" gap="xs">
        <h2 className="preline">{t.topic}</h2>
        {t.openedAt && <small>เปิดเคส {dateTime(t.openedAt)}</small>}
      </Group>
      {!t.paused && (
        <>
          <Group justify="space-between" gap="xs">
            <Name value={t.name} size={38} secondary={person?.company} />
            <small>RM · {t.rmName || "ยังไม่มอบหมาย"}</small>
          </Group>
          {need && <ReviewSummary need={need} />}
          {description && description !== t.topic && (
            <Stack gap={5}>
              <h3>
                {d.context.role === "B" || !t.owner
                  ? "สิ่งที่สมาชิกต้องการ"
                  : "สรุปที่ส่งให้ BD"}
              </h3>
              <p className="preline">{description}</p>
            </Stack>
          )}
        </>
      )}
      <Stack gap="xs" p="sm" className="deal-next" data-tone={tone}>
        <Group gap={7} wrap="nowrap" c={"var(--" + tone + ")"}>
          <Icon size={18} style={{ flexShrink: 0 }} />
          <h3>{heading}</h3>
        </Group>
        {next && <p className="preline">{next}</p>}
        {unassigned && t.released && (
          <p className="preline">
            <strong>{t.released.by} คืนเรื่อง</strong> · {t.released.reason}
          </p>
        )}
        {due && (
          <Group gap={6} c={overdue ? "var(--danger)" : "var(--text)"}>
            <CalendarClock size={15} />
            <span>
              {overdue ? "เลยนัด " : "นัดติดตาม "}
              {dateTime(t.due)} น.
            </span>
          </Group>
        )}
        {(onAssign || onAccept || onReturn || (waiting && peer)) && (
          <Group gap="xs">
            {waiting && peer && !onAccept && (
              <Button
                kind="primary"
                icon={MessageCircle}
                onClick={() =>
                  go({ view: "team", tab: "chat", owner: peer.id })
                }
              >
                แชตกับ BD
              </Button>
            )}
            {onAssign &&
              (hasBD ? (
                <Button
                  kind={unassigned ? "primary" : "flat"}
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
              <Button kind="flat" icon={CornerUpLeft} onClick={onReturn}>
                คืนหัวหน้าทีม
              </Button>
            )}
          </Group>
        )}
      </Stack>
    </Stack>
  );
}

export function DealProgress({
  deal: t,
  need,
  closed,
}: {
  deal: Deal;
  need?: Need;
  closed: boolean;
}) {
  const { go, d } = useOffice();
  const assigned = !!t.owner;
  const approved =
    t.contactAllowed || (need?.consent && !t.paused && !closed && !assigned);
  const via =
    need?.via === "call"
      ? "โทรศัพท์"
      : need?.via === "chat"
        ? "แชต"
        : need?.via === "portal"
          ? "Portal"
          : "";
  return (
    <aside className="inspector">
      {!t.paused && (
        <section>
          <h3>การส่งต่อ</h3>
          <Stack gap="md">
            {approved && (
              <ProgressStep
                title="สมาชิกอนุญาตให้ส่งข้อมูล"
                detail={[via, need?.confirmedAt && dateTime(need.confirmedAt)]
                  .filter(Boolean)
                  .join(" · ")}
                done
              />
            )}
            {assigned && (
              <>
                <ProgressStep
                  title={"มอบหมายให้ " + t.assigned}
                  detail={t.assignedAt && dateTime(t.assignedAt)}
                  done
                />
                {t.acceptedAt ? (
                  <ProgressStep
                    title="BD รับเรื่องแล้ว"
                    detail={dateTime(t.acceptedAt)}
                    done
                  />
                ) : t.awaitingAcceptance ? (
                  <ProgressStep title="BD ยังไม่กดรับเรื่อง" />
                ) : null}
              </>
            )}
            {!assigned && !closed && (
              <ProgressStep
                title={t.released ? "รอหัวหน้าเลือก BD ใหม่" : "รอหัวหน้ามอบหมาย BD"}
              />
            )}
            {closed && (
              <ProgressStep
                title={label(t.stage)}
                detail={dateTime(t.updated)}
                done
              />
            )}
            {need && (
              <Button
                kind="flat"
                onClick={() => go({ view: "needs", id: need.id })}
              >
                ดูคำขอต้นทาง
              </Button>
            )}
          </Stack>
        </section>
      )}
      {(t.contact || t.person || t.partnerUntil) && (
        <section>
          <h3>ติดต่อสมาชิก</h3>
          {t.contact && <DetailLine name="ช่องทาง" value={t.contact} />}
          {t.person && d.context.pages.includes("members") && (
            <Button onClick={() => go({ view: "members", id: t.person })}>
              ดูสมาชิก
            </Button>
          )}
          {t.partnerUntil && (
            <DetailLine name="คู่ค้าถึง" value={dateTime(t.partnerUntil)} />
          )}
        </section>
      )}
      <section>
        <DetailLine name="อัปเดต" value={dateTime(t.updated)} />
      </section>
    </aside>
  );
}

function ProgressStep({
  title,
  detail,
  done,
}: {
  title: string;
  detail?: string;
  done?: boolean;
}) {
  const Icon = done ? CheckCircle2 : Clock3;
  return (
    <Group gap="xs" align="flex-start" wrap="nowrap">
      <Icon
        size={17}
        color={done ? "var(--success)" : "var(--warning)"}
        style={{ flexShrink: 0, marginTop: 2 }}
      />
      <Stack gap={2} miw={0}>
        <strong className="preline">{title}</strong>
        {detail && <small>{detail}</small>}
      </Stack>
    </Group>
  );
}
