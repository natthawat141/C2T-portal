import {
  Alert,
  Button,
  Group,
  Modal,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { message, submit } from "@/api/staffApi";
import { stamp, type Props, type Task } from "../lib/care";
export function Takeover({ room, path, refresh }: Props) {
  const [reason, setReason] = useState("");
  const [opened, setOpened] = useState(false);
  const action = room.mine ? "return" : "take";
  const change = useMutation({
    mutationFn: () =>
      submit(
        path + "/owner",
        {
          action,
          reason: reason.trim(),
          expectedOwner: room.expectedOwner,
          ...(!room.mine && { minutes: 30 }),
        },
        "PATCH",
      ),
    onSuccess: () => {
      setOpened(false);
      refresh();
    },
    onError: refresh,
  });
  if (!room.canManage || (room.mine && !room.coverUntil)) return null;
  const label = room.mine ? "คืนให้ผู้ดูแลหลัก" : "รับช่วง 30 นาที";
  return (
    <>
      <Button size="xs" variant="default" onClick={() => setOpened(true)}>
        {label}
      </Button>
      <Modal
        opened={opened}
        onClose={() => setOpened(false)}
        title={label + " · " + room.name}
      >
        <Stack>
          <Text size="sm">
            สมาชิกจะเห็นการเปลี่ยนผู้ดูแลในแชต ระบบจะบันทึกชื่อคุณและเหตุผลไว้ในประวัติภายใน
          </Text>
          <Textarea
            label="เหตุผล"
            maxLength={300}
            required
            value={reason}
            onChange={(e) => setReason(e.currentTarget.value)}
          />
          {change.error && <Alert color="red">{message(change.error)}</Alert>}
          <Button
            disabled={reason.trim().length < 3}
            loading={change.isPending}
            onClick={() => change.mutate()}
          >
            {label}
          </Button>
        </Stack>
      </Modal>
    </>
  );
}
export function FollowUp({
  task,
  path,
  refresh,
}: {
  task: Task;
  path: string;
  refresh: () => void;
}) {
  const [open, toggle] = useState(false);
  const [outcome, set] = useState("");
  const finish = useMutation({
    mutationFn: () =>
      submit(
        path + "/follow-up",
        { messageId: task.messageId, outcome },
        "PATCH",
      ),
    onSuccess: () => {
      toggle(false);
      refresh();
    },
    onError: refresh,
  });
  const overdue = Date.parse(task.dueAt) < Date.now();
  return (
    <Group gap="xs" justify="space-between">
      <Text size="sm" c={overdue ? "red" : undefined}>
        {overdue ? "เกินนัด" : "นัด"} {stamp(task.dueAt)} · {task.subject}
      </Text>
      <Button size="compact-xs" variant="subtle" onClick={() => toggle(true)}>
        บันทึกผล
      </Button>
      <Modal title={task.subject} opened={open} onClose={() => toggle(false)}>
        <Stack>
          <Textarea
            label="ผลการติดตามภายในทีม"
            required
            maxLength={500}
            value={outcome}
            onChange={(e) => set(e.currentTarget.value)}
          />
          {finish.error && <Alert color="red">{message(finish.error)}</Alert>}
          <Button
            disabled={!outcome.trim()}
            loading={finish.isPending}
            onClick={() => finish.mutate()}
          >
            ปิดงานติดตาม
          </Button>
        </Stack>
      </Modal>
    </Group>
  );
}
