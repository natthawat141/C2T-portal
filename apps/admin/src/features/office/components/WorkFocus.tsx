import { useState } from "react";
import { Group, Modal, Stack, ThemeIcon } from "@mantine/core";
import { ArrowRight, ClipboardPlus, UsersRound } from "lucide-react";
import { taskDue } from "@c2t/types/office-work";
import { AdminSelect } from "@/components/ui/AdminSelect";
import { dateTime, useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { useActions } from "../lib/work";
import { useAssignment } from "../lib/assign";
import { dealStep, type workBoard } from "../lib/workBoard";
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
          ? "ส่งต่อจาก Root ให้ RM"
          : "มอบหมาย RM ให้สมาชิก"
    : returned
      ? "จัดคนรับงานติดตาม"
      : focus.label;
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
    <section className="work-focus" aria-label={title}>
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
                ? [transfer.name, transfer.topic].filter(Boolean).join(" · ")
                : focus.detail}
          </p>
        )}
      </div>
      <Group gap="xs" justify="flex-end">
        {count > 1 && (member || task) && (
          <Button onClick={() => go(to)}>ดูทั้งหมด</Button>
        )}
        {send && (
          <Button kind="primary" onClick={() => dispatch([member])}>
            ส่งให้หัวหน้า RM
          </Button>
        )}
        {(!send || d.staff.some((s) => s.role === "R")) && (
          <Button kind={send ? "" : "primary"} onClick={open}>
            {action} <ArrowRight size={15} aria-hidden />
          </Button>
        )}
      </Group>
    </section>
  );
}
