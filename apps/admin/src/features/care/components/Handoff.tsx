import { Button, Group, Select, Stack, Text } from "@mantine/core";
import { useState } from "react";
import type { CareRoom } from "@c2t/types";
import type { Detail } from "@/api/cohortTypes";
import { stamp } from "../lib/care";

export function Handoff({
  room,
  now,
  data,
  patch,
  busy,
}: {
  room: CareRoom;
  now: number;
  data: Detail;
  patch: (to: string, body: unknown) => void;
  busy: boolean;
}) {
  const [selection, select] = useState<string | null>(null);
  const person = data.members.find((m) => m.id === room.id);
  const choices = data.rmOptions
    .filter((r) => r.team === person?.team)
    .map((r) => ({ value: r.id, label: r.administrator.contact }));
  const grantId = choices.some((o) => o.value === selection) ? selection : null;
  const due = room.followUpDueDates ?? [];
  return (
    <Stack p="md" gap="md" style={{ overflowY: "auto" }}>
      {room.canManage &&
        !room.owner &&
        person?.team &&
        (choices.length ? (
          <Group align="end" gap="xs">
            <Select
              label="ผู้ดูแลหลักคนใหม่"
              placeholder="เลือก RM ในทีม"
              searchable
              data={choices}
              value={grantId}
              onChange={select}
              disabled={busy}
            />
            <Button
              disabled={!grantId || busy}
              onClick={() =>
                patch("/members/" + room.id + "/rm", {
                  grantId,
                  previousGrantId: person.rmGrantId ?? null,
                })
              }
            >
              มอบหมายและแจ้งสมาชิก
            </Button>
          </Group>
        ) : (
          <Text size="sm">ยังไม่มี RM ที่รับงานในทีมนี้ได้ โปรดตรวจสิทธิ์ของทีม</Text>
        ))}
      {due.length > 0 && (
        <Stack gap="xs" maw={480}>
          <Text size="sm" fw={600}>
            นัดที่ยังไม่เสร็จ {due.length} นัด · เวลาไทย
          </Text>
          {due.map((date, index) => {
            const overdue = Date.parse(date) < now;
            return (
              <Group key={index} justify="space-between">
                <Text size="sm" component="time" dateTime={date}>
                  {stamp(date)}
                </Text>
                <Text size="sm" c={overdue ? "red.8" : "dimmed"}>
                  {overdue ? "เกินกำหนด" : "ยังไม่ถึงกำหนด"}
                </Text>
              </Group>
            );
          })}
        </Stack>
      )}
      <Text c="dimmed" size="sm">
        เฉพาะผู้ดูแลปัจจุบันที่อ่านและตอบแชตนี้ได้
      </Text>
    </Stack>
  );
}
