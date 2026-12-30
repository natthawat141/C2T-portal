import { useState } from "react";
import { Group, Modal, Stack, ThemeIcon, UnstyledButton } from "@mantine/core";
import {
  ArrowRight,
  ClipboardPlus,
  UsersRound,
  ChevronRight,
  Phone,
  MessageCircle,
  Mail,
  HandHelping,
  Bookmark,
} from "lucide-react";
import {
  taskDue,
  rmOnboarding,
  accessProgress,
  type WorkItem,
} from "@c2t/types/office-work";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { dateTime, useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { useActions } from "../lib/work";
import { useAssignment } from "../lib/assign";
import {
  dealStep,
  reviewBrief,
  welcomeStep,
  type workBoard,
} from "../lib/workBoard";
import { Avatar, Button } from "./Controls";

type Board = ReturnType<typeof workBoard>;

export function AssignFollowUp() {
  const { d, can, go } = useOffice();
  const assignTask = useAssignment();
  const [picked, pick] = useState<string>();
  if (!can("task.assign") || !d.context.pages.includes("members")) return null;
  const people = d.people.filter((m) => m.status === "approved" && !m.paused);
  if (!people.length) return null;
  const member = people.find((m) => m.id === picked);
  const close = () => pick(undefined);
  return (
    <>
      <Button icon={ClipboardPlus} onClick={() => pick("")}>
        มอบหมายงานติดตาม
      </Button>
      <Modal
        opened={picked !== undefined}
        title="มอบหมายงานติดตาม"
        onClose={close}
        centered
      >
        <Stack>
          <AdminSelect
            label="สมาชิกที่ต้องติดตาม"
            description="ฝากงานครั้งนี้ได้โดยคง RM ประจำตัวไว้"
            placeholder="ค้นหาชื่อหรือรหัสผู้เรียน"
            searchable
            required
            nothingFoundMessage="ไม่พบสมาชิกที่ติดต่อได้ในรุ่นนี้"
            data={people.map((m) => ({
              value: m.id,
              label: [m.name, m.student].filter(Boolean).join(" · "),
            }))}
            value={member?.id ?? ""}
            onChange={pick}
          />
          <Group justify="space-between">
            <Button
              kind="flat"
              icon={UsersRound}
              onClick={() => {
                close();
                go({ view: "members", filter: "approved" });
              }}
            >
              เลือกหลายคนในทะเบียน
            </Button>
            <Button
              kind="primary"
              disabled={!member}
              onClick={() => {
                if (!member) return;
                close();
                assignTask([member]);
              }}
            >
              เลือกผู้รับงาน <ArrowRight size={15} aria-hidden />
            </Button>
          </Group>
        </Stack>
      </Modal>
    </>
  );
}

// Compact, directly actionable rows. Opening a row never marks a contact as made.
export function WelcomeTasks({ item }: { item: WorkItem }) {
  const { d, go } = useOffice();
  const rank = { help: 0, new: 1, failed: 2, expired: 3, sent: 4, notified: 5 };
  const people = rmOnboarding(d).sort(
    (a, b) => rank[accessProgress(a)] - rank[accessProgress(b)],
  );
  return (
    <section className="work-direct" aria-label={item.label}>
      <div className="work-tools">
        <h3>ช่วยเข้าเรียนครั้งแรก · {people.length} คน</h3>
        <Button className="rm-welcome" kind="flat" onClick={() => go(item.to)}>
          ดูรายชื่อทั้งหมด <ChevronRight size={14} aria-hidden />
        </Button>
      </div>
      {people.slice(0, 3).map((m) => {
        const { action, contact, channel } = welcomeStep(m, d.now);
        const Icon =
          channel === "โทรศัพท์"
            ? Phone
            : channel === "อีเมล"
              ? Mail
              : MessageCircle;
        return (
          <UnstyledButton
            key={m.id}
            className="work-next"
            onClick={() => go({ ...item.to, id: m.id })}
          >
            <Icon size={17} aria-hidden />
            <span>
              <strong>{m.name}</strong> · {action}
              {contact && <small>{contact}</small>}
            </span>
            <span className="work-action">
              ดูและลงผล <ChevronRight size={14} aria-hidden />
            </span>
          </UnstyledButton>
        );
      })}
    </section>
  );
}

export function WorkRequests({
  board,
  saved = false,
}: {
  board: Board;
  saved?: boolean;
}) {
  const { d, go } = useOffice();
  const [all, expand] = useState(false);
  const rows = saved ? board.notes : board.reviews;
  if (!rows.length) return null;
  const rm = d.context.role === "R";
  const title = saved
    ? "คุณเก็บไว้ตามต่อ"
    : rm
      ? "หัวหน้ารอคำตอบของคุณ"
      : "RM ขอให้ช่วย";
  const Icon = saved ? Bookmark : HandHelping;
  return (
    <section
      className="work-direct work-requests"
      aria-label={title}
      data-saved={saved}
    >
      <div className="work-tools">
        <h3>
          <Icon size={18} aria-hidden /> {title} · {rows.length} เรื่อง
        </h3>
        {rows.length > 2 && (
          <Button kind="flat" aria-expanded={all} onClick={() => expand(!all)}>
            {all ? "ย่อรายการ" : "ดูครบทุกเรื่อง"}
          </Button>
        )}
      </div>
      {rows.slice(0, all ? undefined : 2).map((n) => {
        const review = reviewBrief(d, n);
        if (!saved && !review) return null;
        const person = d.people.find((m) => m.id === n.person);
        const when = review
          ? dateTime(review.at)
          : n.due
            ? "นัด " + dateTime(n.due)
            : "";
        const action = saved ? "ติดตาม" : rm ? "ตอบหัวหน้า" : "ตรวจเรื่อง";
        return (
          <UnstyledButton
            key={n.id}
            className="work-next"
            onClick={() => go({ view: "needs", id: n.id })}
          >
            <span>
              <strong>{review?.context || person?.name}</strong>
              {when && (
                <small
                  className={saved && n.due && n.due < d.now ? "work-late" : ""}
                >
                  {when} น.
                </small>
              )}
              <span className="work-excerpt">
                {review ? review.title : n.description}
              </span>
              {review?.summary && (
                <small className="work-excerpt">{review.summary}</small>
              )}
              {review?.hasImage && <small>มีรูปแนบในเรื่อง</small>}
            </span>
            <span className="work-action">
              {action} <ChevronRight size={14} aria-hidden />
            </span>
          </UnstyledButton>
        );
      })}
    </section>
  );
}

export function WorkFocus({ board }: { board: Board }) {
  const { d, go } = useOffice();
  const { assign, dispatch, canDispatch, supportFor } = useActions();
  const { focus, member, deals, task } = board;
  const deal = deals[0];
  if (deal) {
    const { next, due, late } = dealStep(deal, d.now);
    return (
      <section className="work-focus" aria-label="ดีลที่ต้องทำก่อน">
        <div className="work-focus-main">
          <h3>{deal.topic}</h3>
          <p>
            {deal.name} · {next}
          </p>
          <strong className={late ? "work-late" : ""}>{due}</strong>
        </div>
        <Button
          kind="primary"
          onClick={() => go({ view: "deals", id: deal.id })}
        >
          เปิดดีล <ArrowRight size={15} aria-hidden />
        </Button>
      </section>
    );
  }
  if (!focus) return null;
  const { to, count, unit } = focus;
  const returned = to.tab === "returned";
  const transfer = to.view === "deals" && d.deals.find((t) => t.id === to.id);
  const request = transfer
    ? d.needs.find((n) => n.id === transfer.need)
    : undefined;
  const review = request && reviewBrief(d, request);
  const Icon = links[to.view][1];
  const route = member?.rmHandoff;
  const help = member && supportFor(member);
  const send =
    member &&
    canDispatch &&
    d.staff.some((s) => s.role === "H" && s.id !== route?.manager);
  const title = member
    ? help && route?.unstaffed
      ? "ทีมนี้ยังไม่มี RM ที่รับงานได้"
      : route && !route.inactive
        ? "เลือก RM ให้สมาชิกที่ส่งมา"
        : d.cohort.operationsOwner
          ? "เลือก RM รับช่วงดูแลจาก Root"
          : "มอบหมาย RM ให้สมาชิก"
    : returned
      ? "จัดคนรับงานติดตาม"
      : focus.label;
  const direct = !send || d.staff.some((s) => s.role === "R");
  const action = member
    ? (help?.label ?? "มอบหมาย RM")
    : returned
      ? "เลือกผู้รับงานใหม่"
      : transfer
        ? "เลือก BD"
        : focus.action;
  const open = () => {
    if (help) help.open();
    else if (member) assign([member]);
    else if (task) go({ ...to, id: task.id });
    else go(to);
  };
  return (
    <section
      className="work-focus"
      data-transfer={!!transfer}
      aria-label={title}
    >
      <div className="work-focus-main">
        <h3>
          {title}{" "}
          <span>
            {member && d.cohort.operationsOwner ? "สมาชิก " : ""}
            {count} {unit}
          </span>
        </h3>
        {member ? (
          <div className="work-person">
            <Avatar name={member.name} size={34} />
            <div>
              <strong>{member.name}</strong>
              <small>
                {[member.student, member.company].filter(Boolean).join(" · ")}
              </small>
              {route && (
                <small>
                  {route.inactive
                    ? "หัวหน้าเดิมไม่มีสิทธิ์แล้ว กรุณาเลือกใหม่"
                    : route.by + " ส่งมา · " + route.note}
                </small>
              )}
            </div>
          </div>
        ) : (
          <p>
            <ThemeIcon color="gray" variant="light" radius="md" size={32}>
              <Icon size={17} aria-hidden />
            </ThemeIcon>
            {task
              ? [
                  task.name,
                  task.subject,
                  task.assignee,
                  dateTime(taskDue(task)),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : transfer
                ? [
                    review?.context ||
                      [
                        transfer.name,
                        transfer.rmName && "RM " + transfer.rmName,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    review?.title || transfer.topic,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : focus.detail}
          </p>
        )}
        {transfer && (
          <small className="work-excerpt">
            {transfer.released
              ? "BD ส่งคืน · " + transfer.released.reason
              : review?.summary || transfer.description}
          </small>
        )}
      </div>
      <Group gap="xs" justify="flex-end">
        {count > 1 && (member || task) && (
          <Button onClick={() => go(to)}>ดูทั้งหมด</Button>
        )}
        {send && (
          <Button
            kind={direct ? "" : "primary"}
            onClick={() => dispatch([member])}
          >
            ส่งให้หัวหน้า RM
          </Button>
        )}
        {direct && (
          <Button kind="primary" onClick={open}>
            {action} <ArrowRight size={15} aria-hidden />
          </Button>
        )}
      </Group>
    </section>
  );
}
