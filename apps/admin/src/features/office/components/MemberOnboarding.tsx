import type { ReactNode } from "react";
import { ActionIcon, Group } from "@mantine/core";
import {
  AlertCircle,
  Check,
  Circle,
  CircleDot,
  Ellipsis,
  UserRoundCog,
} from "lucide-react";
import type { Person } from "@c2t/types/office";
import {
  accessProgress,
  delegatedToManager,
  rmGreetings,
} from "@c2t/types/office-work";
import { useMemberAccess, accessLabels } from "../hooks/useMemberAccess";
import { useMemberInvitation } from "../hooks/useMemberInvitation";
import { welcomeStep } from "../lib/workBoard";
import { useActions } from "../lib/work";
import { dateTime, useOffice } from "../lib/context";
import { Button, Actions } from "./Controls";
import "./member-onboarding.css";

type StepState = "done" | "current" | "waiting" | "issue";
function Step({
  state,
  title,
  detail,
  children,
}: {
  state: StepState;
  title: string;
  detail?: string;
  children?: ReactNode;
}) {
  const Icon = {
    done: Check,
    current: CircleDot,
    waiting: Circle,
    issue: AlertCircle,
  }[state];
  return (
    <li
      data-stage={state}
      aria-current={state === "current" ? "step" : undefined}
    >
      <Icon size={18} aria-hidden />
      <div>
        <strong>{title}</strong>
        {detail && <small>{detail}</small>}
      </div>
      {children && <Group gap={5}>{children}</Group>}
    </li>
  );
}

const linkLabels = {
  none: "ยังไม่ได้ออกลิงก์",
  pending: "ออกลิงก์แล้ว · รอผู้เรียนยืนยัน",
  revoked: "ยกเลิกลิงก์แล้ว",
  expired: "ลิงก์เชิญหมดอายุ",
  accepted: "ผู้เรียนยืนยันบัญชีแล้ว",
};

export function MemberOnboarding({ person: m }: { person: Person }) {
  const { d, can, go } = useOffice();
  const { assign, dispatch, canDispatch, supportFor } = useActions();
  const invitations = useMemberInvitation();
  const { work } = useMemberAccess();
  const access = can("member.access");
  const manage = can("member.assign");
  if (!access && !manage && !invitations.allowed) return null;

  const hasRm = d.staff.some((s) => s.role === "R");
  const rootCover = !!d.cohort.operationsOwner && !m.owner;
  const route = m.rmHandoff;
  const help = supportFor(m);
  const waitingForManager =
    delegatedToManager(m) && route?.manager !== d.context.grant;
  const offerManager =
    !m.owner &&
    canDispatch &&
    d.staff.some((s) => s.role === "H" && s.id !== route?.manager);
  const needsOwner =
    !m.owner && !(rootCover && !hasRm && !offerManager && !route);
  const greet = !!m.introduction && rmGreetings(d).some((p) => p.id === m.id);
  const link = m.portalInvitation;
  const pending = link?.status === "pending";
  const accepted = link?.status === "accepted";
  const invalid = link?.status === "revoked" || link?.status === "expired";
  const logged = accessProgress(m);
  const notified = logged === "notified";
  const problem = logged === "failed" || logged === "help";
  const assignNow = needsOwner && manage && !waitingForManager;
  const inviteNow =
    !assignNow &&
    !m.paused &&
    invitations.allowed &&
    !accepted &&
    !pending &&
    (!notified || invalid);
  const contactNow = !assignNow && !inviteNow && !m.paused;
  const owner = m.owner
    ? m.assigned || "มีผู้ดูแลแล้ว"
    : route
      ? route.inactive
        ? "กรุณาเลือกหัวหน้าใหม่"
        : route.manager === d.context.grant
          ? "รอคุณเลือก RM"
          : "รอ " + route.name + " จัด RM"
      : rootCover
        ? "Root ดูแลอยู่"
        : "ยังไม่มีผู้ดูแล";
  const currentOwner =
    m.owner && m.owner === d.context.grant ? "คุณเป็น RM หลัก" : "RM หลัก";
  const { contact, action } = welcomeStep(m, d.now);
  const followUp = problem
    ? logged === "failed"
      ? "ตรวจช่องทางติดต่อกับผู้เรียนอีกครั้ง"
      : "สอบถามอาการและช่วยผู้เรียนเข้าสู่ระบบ"
    : notified
      ? "ตรวจการเข้าใช้ก่อนติดตามซ้ำ"
      : accepted
        ? "แจ้งให้ผู้เรียนเข้าสู่ระบบด้วยอีเมลที่ยืนยันแล้ว"
        : pending
          ? "ส่งลิงก์ส่วนตัวให้ผู้เรียน แล้วบันทึกช่องทางที่แจ้ง"
          : invitations.allowed
            ? "บันทึกเมื่อแจ้งวิธีเข้าใช้งานให้ผู้เรียนแล้ว"
            : "ตรวจว่าผู้เรียนได้รับวิธีเข้าใช้แล้ว หากต้องออกลิงก์ให้ประสานทีมหลักสูตร";

  return (
    <div className="member-onboarding">
      <ol aria-label="การเริ่มใช้งานในรุ่นนี้">
        <Step state="done" title="อนุมัติทะเบียนแล้ว" detail={m.student || m.code} />
        <Step
          state={needsOwner ? (assignNow ? "current" : "waiting") : "done"}
          title={currentOwner + " · " + owner}
          detail={
            route
              ? (route.unstaffed ? "ทีมนี้ยังไม่มี RM ที่รับงานได้ · " : "") +
                route.by +
                " ส่งมา · " +
                route.note +
                " · " +
                dateTime(route.at) +
                " น."
              : m.coverage
                ? (m.coverage === d.context.grant
                    ? "คุณรับเวรถึง "
                    : "มีผู้รับเวรถึง ") +
                  dateTime(m.coverageTo) +
                  " น."
                : needsOwner
                  ? manage
                    ? "เลือกผู้รับผิดชอบดูแลสมาชิกในรุ่นนี้"
                    : "รอหัวหน้าทีมมอบหมาย RM"
                  : undefined
          }
        >
          {offerManager && (
            <Button
              kind={assignNow && !hasRm ? "primary" : ""}
              onClick={() => dispatch([m])}
            >
              {route ? "เปลี่ยนหัวหน้า RM" : "ส่งให้หัวหน้า RM"}
            </Button>
          )}
          {manage && (!offerManager || hasRm) && (
            <Button
              icon={UserRoundCog}
              kind={assignNow ? "primary" : ""}
              onClick={help ? help.open : () => assign([m])}
            >
              {help?.label ??
                (m.owner
                  ? "เปลี่ยน RM"
                  : rootCover && !hasRm
                    ? "เพิ่ม RM"
                    : "มอบหมาย RM")}
            </Button>
          )}
        </Step>
        {m.activated ? (
          <>
            <Step
              state="done"
              title="เข้าใช้รุ่นนี้แล้ว"
              detail={
                m.lastSeen ? "ล่าสุด " + dateTime(m.lastSeen) + " น." : undefined
              }
            />
            {m.introduction && (
              <Step
                state={
                  m.introduction.sentAt ? "done" : greet ? "current" : "waiting"
                }
                title={
                  m.introduction.sentAt
                    ? "RM ส่งข้อความแรกแล้ว"
                    : greet
                      ? "ทักแนะนำตัวกับสมาชิก"
                      : "รอ RM ส่งข้อความแรก"
                }
                detail={
                  m.introduction.sentAt
                    ? dateTime(m.introduction.sentAt) + " น."
                    : m.paused
                      ? "สมาชิกขอพักการติดต่อเชิงรุก"
                      : "มอบหมายโดย " +
                        m.introduction.by +
                        " · " +
                        dateTime(m.introduction.at) +
                        " น."
                }
              >
                {greet && (
                  <Button
                    kind="primary"
                    onClick={() =>
                      go({
                        view: "chats",
                        tab: "direct",
                        id: "rm." + m.id,
                        from: "members",
                      })
                    }
                  >
                    ทักแนะนำตัว
                  </Button>
                )}
              </Step>
            )}
          </>
        ) : (
          <>
            {invitations.allowed && (
              <Step
                state={
                  accepted || pending
                    ? "done"
                    : inviteNow
                      ? "current"
                      : invalid
                        ? "issue"
                        : "waiting"
                }
                title={
                  link ? linkLabels[link.status] : "ตรวจสอบลิงก์เชิญเข้า Portal"
                }
                detail={
                  pending && link?.expiresAt
                    ? "ใช้ได้ถึง " +
                      dateTime(link.expiresAt) +
                      " น. · ระบบไม่ส่งลิงก์อัตโนมัติ"
                    : accepted
                      ? "ใช้บัญชีเดิมได้เลย"
                      : invalid
                        ? "ลิงก์เก่าใช้ไม่ได้แล้ว ตรวจอีเมลก่อนออกใหม่"
                        : !notified
                          ? m.owner && !m.contact?.includes("@")
                            ? "ให้ RM ยืนยันอีเมลส่วนตัวกับผู้เรียน แล้วให้ Root ตรวจและออกลิงก์"
                            : "ยืนยันอีเมลส่วนตัวกับผู้เรียนก่อนออกลิงก์"
                          : "หากมีบัญชีแล้ว ให้ใช้บัญชีเดิม"
                }
              >
                {!accepted &&
                  (!m.paused || pending) &&
                  invitations.trigger(
                    m,
                    pending
                      ? "จัดการลิงก์"
                      : invalid
                        ? "ออกลิงก์ใหม่"
                        : link
                          ? "ออกลิงก์เชิญ"
                          : "ตรวจลิงก์เชิญ",
                    inviteNow,
                  )}
              </Step>
            )}
            {access && (
              <Step
                state={
                  m.paused || problem
                    ? "issue"
                    : notified
                      ? "done"
                      : contactNow
                        ? "current"
                        : "waiting"
                }
                title={
                  m.paused
                    ? "พักการติดต่อ"
                    : logged === "new"
                      ? "แจ้งวิธีเข้า Portal"
                      : accessLabels[logged] +
                        (m.accessAt ? " · " + dateTime(m.accessAt) + " น." : "")
                }
                detail={
                  m.paused
                    ? "ตรวจประวัติกับหัวหน้าทีมก่อนติดต่อ"
                    : [
                        d.context.role === "R" && !notified ? action : followUp,
                        contact,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                }
              >
                {!m.paused && (
                  <>
                    <Button
                      kind={contactNow && !notified ? "primary" : ""}
                      onClick={() => work([m], "notified")}
                    >
                      {notified ? "บันทึกการแจ้งซ้ำ" : "บันทึกว่าแจ้งแล้ว"}
                    </Button>
                    <Actions
                      items={[
                        { label: "ส่งไม่ถึง", run: () => work([m], "failed") },
                        {
                          label: "ต้องการความช่วยเหลือ",
                          run: () => work([m], "help"),
                        },
                      ]}
                      trigger={
                        <ActionIcon
                          variant="subtle"
                          aria-label="บันทึกปัญหาการเข้าใช้"
                        >
                          <Ellipsis size={16} />
                        </ActionIcon>
                      }
                    />
                  </>
                )}
              </Step>
            )}
            <Step
              state="waiting"
              title="รอเข้าใช้รุ่นนี้ครั้งแรก"
              detail="อัปเดตอัตโนมัติเมื่อผู้เรียนเข้าใช้งาน"
            />
          </>
        )}
      </ol>
      {invitations.dialog}
    </div>
  );
}
