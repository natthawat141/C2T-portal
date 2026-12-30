import { useEffect, useState } from "react";
import { ActionIcon, Drawer, Group, UnstyledButton } from "@mantine/core";
import { Bell, CheckCheck } from "lucide-react";
import { workAlerts, type WorkAlert } from "@c2t/types/office-work";
import { dateTime, useOffice } from "../lib/context";
import { pendingInviteAlerts } from "../lib/invitation";
import { links } from "../lib/navigation";
import { reviewBrief } from "../lib/workBoard";
import { Button, Empty } from "./OfficePrimitives";
import { alertScope, chatAlerts } from "../lib/chatAlerts";
import "./work-alerts.css";

type ReadState = Record<string, string>;
function loadReadState(key: string): ReadState {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key) || "{}");
    if (stored && typeof stored === "object" && !Array.isArray(stored))
      return Object.fromEntries(
        Object.entries(stored).filter(([, v]) => typeof v === "string"),
      );
  } catch {
    // Storage can be disabled. The queue still works for this visit.
  }
  return {};
}

export function NotificationBell() {
  const { d } = useOffice();
  if (d.context.role === "M" || d.context.role === "Y") return null;
  const scope = alertScope(d);
  return <WorkAlerts key={scope} scope={scope} />;
}

function WorkAlerts({ scope }: { scope: string }) {
  const { d, go } = useOffice();
  const [opened, open] = useState(false);
  const [read, setRead] = useState(() => loadReadState(scope));
  const [temporary, setTemporary] = useState(false);
  useEffect(() => {
    function sync(event: StorageEvent) {
      if (event.key === scope || event.key === null) {
        setRead(loadReadState(scope));
        setTemporary(false);
      }
    }
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [scope]);
  const alerts = [
    ...workAlerts(d),
    ...pendingInviteAlerts(d),
    ...chatAlerts(d),
  ].sort((a, b) => (b.at || "").localeCompare(a.at || ""));
  // Keep the board text in its own workspace. Only assignment metadata is
  // shared with the assistant, and no text enters read-state storage.
  const board = new Map(d.team?.jobs.map((j) => ["board:" + j.id, j.text]));
  const detail = (item: WorkAlert) => {
    if (item.to.view === "needs" && item.key.startsWith("need-review:")) {
      const need = d.needs.find((n) => n.id === item.to.id);
      const review = need && reviewBrief(d, need);
      if (review) return review.context + " · " + review.title;
    }
    const task = board.get(item.key)?.trim();
    return task ? task + " · " + item.detail : item.detail;
  };
  const unread = (item: WorkAlert) => read[item.key] !== item.version;
  const pending = alerts.filter(unread);
  const status = (item: WorkAlert) =>
    !unread(item) ? "อ่านแล้ว" : read[item.key] ? "อัปเดต" : "ใหม่";
  const acknowledge = (item?: WorkAlert) => {
    // Keep only identifiers + versions for the current queue. No message,
    // member name, or other content is copied into browser storage.
    const latest = temporary ? read : loadReadState(scope);
    const next = Object.fromEntries(
      alerts
        .filter((a) => !item || item.key === a.key || !!latest[a.key])
        .map((a) => [
          a.key,
          !item || item.key === a.key ? a.version : latest[a.key],
        ]),
    );
    setRead(next);
    try {
      localStorage.setItem(scope, JSON.stringify(next));
      setTemporary(false);
    } catch {
      setTemporary(true);
    }
  };
  const visit = (item: WorkAlert) => {
    acknowledge(item);
    open(false);
    go(item.to);
  };
  return (
    <>
      <ActionIcon
        variant="subtle"
        className="work-bell"
        size={36}
        title="แจ้งเตือนของฉัน"
        aria-haspopup="dialog"
        aria-expanded={opened}
        aria-label={"แจ้งเตือนของฉัน · ยังไม่ได้อ่าน " + pending.length + " รายการ"}
        onClick={() => open(true)}
      >
        <Bell size={19} />
        {pending.length > 0 && (
          <strong>{pending.length > 99 ? "99+" : pending.length}</strong>
        )}
      </ActionIcon>
      <Drawer
        position="right"
        title="แจ้งเตือนของฉัน"
        opened={opened}
        onClose={() => open(false)}
        size="min(450px, 100vw)"
        closeButtonProps={{ "aria-label": "ปิดแจ้งเตือน" }}
      >
        <Group justify="space-between" mb="sm" gap="xs">
          <strong aria-live="polite">ยังไม่ได้อ่าน {pending.length} รายการ</strong>
          <Button
            icon={CheckCheck}
            disabled={!pending.length}
            onClick={() => acknowledge()}
          >
            อ่านทั้งหมด
          </Button>
        </Group>
        <small>
          {temporary
            ? "จำสถานะการอ่านได้เฉพาะขณะเปิดหน้านี้"
            : "จำสถานะการอ่านในอุปกรณ์นี้"}{" "}
          · การอ่านไม่เปลี่ยนสถานะงาน
        </small>
        {!alerts.length && <Empty title="ยังไม่มีแจ้งเตือน" icon={Bell} />}
        {[...pending, ...alerts.filter((a) => !unread(a))].map((item) => {
          const Icon = links[item.to.view][1];
          return (
            <UnstyledButton
              key={item.key}
              className="work-alert"
              onClick={() => visit(item)}
            >
              <Icon size={18} aria-hidden />
              <span>
                <strong>{item.label}</strong>
                <span>{detail(item)}</span>
                <small>
                  {item.at && dateTime(item.at) + " น. · "}
                  {links[item.to.view][0]}
                </small>
              </span>
              <small className={unread(item) ? "work-new" : ""}>
                {status(item)}
              </small>
            </UnstyledButton>
          );
        })}
      </Drawer>
    </>
  );
}
