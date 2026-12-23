import { AdminSelect } from "@/components/ui/AdminSelect";
import { AdminDate } from "@/components/ui/AdminDate";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Modal,
  Progress,
  Table,
  Text,
  TextInput,
  Stack,
} from "@mantine/core";

import { CheckCheck, Play, Pause, Search } from "lucide-react";
import { apiRequest } from "@c2t/api-client";
import type { Detail } from "@/api/cohortTypes";
import { dates, bangkok } from "@/shared/dates";
import { message, submit } from "@/api/staffApi";
import "./rounds.css";

const states = {
  pending: ["ยังไม่เปิด", "gray"],
  open: ["เปิดรับ", "teal"],
  paused: ["พักรับคำตอบ", "orange"],
  closed: ["ปิดแล้ว", "gray"],
} as const;
type Round = {
  sessionId: string;
  version: number;
  closesAt: string;
  state: Exclude<keyof typeof states, "pending">;
  submitted: number;
  eligible: number;
  legacy: boolean;
  ratings?: { count: number; average: number };
};
type Report = { eligible: number; rounds: Round[] };
type Change = {
  sessionId: string;
  title: string;
  version: number;
  action: "pause" | "resume" | "close" | "open";
  closesAt?: string;
};
const labels = {
  pause: "พักรอบ",
  resume: "เปิดต่อ",
  close: "ปิดรอบ",
  open: "เปิดรอบ",
};
function thaiDate(utc: number) {
  return new Date(utc + 7 * 3600000).toISOString().slice(0, 16);
}
export function Rounds({ data }: { data: Detail }) {
  const canWrite = data.roles.some((r) => r === "L" || r === "P");
  const cache = useQueryClient();
  const queryKey = ["rounds", data.id];
  const url = "/cohorts/" + data.id + "/rounds";
  const report = useQuery({
    queryKey,
    queryFn: ({ signal }) => apiRequest<Report>("/admin" + url, { signal }),
    refetchInterval: 20000,
    gcTime: 0,
  });
  const [q, search] = useState("");
  const [filter, choose] = useState("");
  const [dialog, open] = useState<Change>();
  const [notice, tell] = useState("");
  const save = useMutation({
    mutationFn: ({ sessionId, version, action, closesAt }: Change) =>
      submit(url + "/" + sessionId, { version, action, closesAt }),
    onMutate: () => tell(""),
    onSuccess: async (_, cmd) => {
      await cache.invalidateQueries({ queryKey });
      void cache.invalidateQueries({ queryKey: ["cohorts"] });
      tell(labels[cmd.action] + "แล้ว · " + cmd.title);
      open(undefined);
    },
    onError: () => void cache.invalidateQueries({ queryKey }),
  });
  if (report.isError)
    return (
      <Alert color="red">
        {message(report.error)}{" "}
        <Button variant="subtle" onClick={() => void report.refetch()}>
          โหลดใหม่
        </Button>
      </Alert>
    );
  if (!report.data) return <Loader size="sm" aria-label="กำลังโหลดรอบประเมิน" />;
  const { eligible, rounds } = report.data;
  const map = new Map(rounds.map((r) => [r.sessionId, r]));
  const now = Date.now();
  const sessions = data.sessions
    .filter(
      (s) =>
        s.publishedAt &&
        Date.parse(s.publishedAt) <= now &&
        Date.parse(s.endsAt) <= now,
    )
    .sort((a, b) => Date.parse(b.endsAt) - Date.parse(a.endsAt));
  const rows = sessions
    .map((s) => {
      const round = map.get(s.id);
      const state: keyof typeof states =
        round && Date.parse(round.closesAt) <= now
          ? "closed"
          : (round?.state ?? "pending");
      return { s, round, state };
    })
    .filter(
      ({ s, state }) =>
        (!filter || state === filter) &&
        s.title.toLowerCase().includes(q.toLowerCase().trim()),
    );
  const error = save.isError && (
    <Alert color="red" role="alert">
      {message(save.error)}
    </Alert>
  );
  return (
    <Stack gap="md" className="staff-rounds">
      <div className="rounds-head">
        <Text size="sm">แบบประเมินรายสัปดาห์ · ผู้เรียนปัจจุบัน {eligible} คน</Text>
        {!canWrite && (
          <Badge variant="light" color="gray">
            ดูได้อย่างเดียว
          </Badge>
        )}
      </div>
      {!dialog && error}
      {notice && (
        <Text role="status" c="teal.8" size="sm">
          {notice}
        </Text>
      )}
      {!sessions.length ? (
        <Alert title="ยังไม่มีคาบที่จบแล้ว" color="gray">
          เลือกเปิดแบบประเมินได้เมื่อคาบที่ประกาศจบลงแล้ว
        </Alert>
      ) : (
        <div className="rounds-list">
          <div className="rounds-filters">
            <TextInput
              leftSection={<Search size={16} />}
              aria-label="ค้นหาคาบเรียน"
              placeholder="ค้นหาคาบเรียน"
              type="search"
              value={q}
              onChange={(e) => search(e.currentTarget.value)}
            />
            <AdminSelect
              aria-label="สถานะรอบประเมิน"
              value={filter}
              onChange={(nextValue) => choose(nextValue)}
              data={[
                { value: "", label: "ทุกสถานะ" },
                ...Object.entries(states).map(([value, [label]]) => ({
                  value,
                  label,
                })),
              ]}
            />
          </div>
          {!rows.length ? (
            <Text size="sm" c="dimmed" py="lg" ta="center">
              ไม่พบคาบตามตัวกรอง
            </Text>
          ) : (
            <Table verticalSpacing="sm" horizontalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>คาบเรียน</Table.Th>
                  <Table.Th>สถานะและวันปิดรับ</Table.Th>
                  <Table.Th>ส่งแล้ว</Table.Th>
                  {canWrite && <Table.Th>ดำเนินการ</Table.Th>}
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map(({ s, round, state }) => {
                  const count = round?.submitted ?? 0;
                  const total = round?.eligible ?? 0;
                  const action = (action: Change["action"]) => {
                    const change = {
                      sessionId: s.id,
                      title: s.title,
                      version: round?.version ?? 0,
                      action,
                    };
                    save.reset();
                    if (action === "open" || action === "close") open(change);
                    else save.mutate(change);
                  };
                  return (
                    <Table.Tr key={s.id}>
                      <Table.Td>
                        <Text size="sm" fw={550}>
                          {s.title}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {dates.format(new Date(s.endsAt))}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        <Badge color={states[state][1]} variant="light">
                          {states[state][0]}
                        </Badge>
                        {round && (
                          <Text size="xs" c="dimmed" mt={4}>
                            {state === "closed" ? "ปิดเมื่อ " : "ปิดรับ "}
                            {dates.format(new Date(round.closesAt))}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td>
                        {round ? (
                          <>
                            <Text size="sm">
                              ส่งแล้ว {count} / {total}
                            </Text>
                            <Progress
                              size="sm"
                              mt={6}
                              value={total ? (100 * count) / total : 0}
                              aria-label="สัดส่วนผู้ส่งคำตอบ"
                              color="teal"
                            />
                            {round.legacy && (
                              <Text size="xs" c="orange.9" mt={4}>
                                ข้อมูลเดิม · ตรวจสอบฐานผู้มีสิทธิ์
                              </Text>
                            )}
                            {state === "closed" && (
                              <Text size="xs" c="gray.7" mt={6}>
                                {round.ratings
                                  ? "ค่าเฉลี่ย " +
                                    round.ratings.average.toFixed(1) +
                                    " / 5 จาก " +
                                    round.ratings.count +
                                    " คน"
                                  : "แสดงค่าเฉลี่ยเมื่อมีผู้ให้คะแนน 5 คนขึ้นไป"}
                              </Text>
                            )}
                          </>
                        ) : (
                          <Text c="dimmed" size="sm">
                            ยังไม่รับคำตอบ
                          </Text>
                        )}
                      </Table.Td>
                      {canWrite && (
                        <Table.Td>
                          {state === "pending" ? (
                            <Button
                              size="sm"
                              variant="default"
                              leftSection={<Play size={14} />}
                              disabled={save.isPending}
                              onClick={() => action("open")}
                            >
                              เปิดรอบ
                            </Button>
                          ) : state === "closed" ? (
                            <Text c="dimmed" size="sm">
                              สิ้นสุดรอบแล้ว
                            </Text>
                          ) : (
                            <Group gap={6}>
                              <Button
                                size="sm"
                                variant="default"
                                leftSection={
                                  state === "open" ? (
                                    <Pause size={14} />
                                  ) : (
                                    <Play size={14} />
                                  )
                                }
                                disabled={save.isPending}
                                onClick={() =>
                                  action(state === "open" ? "pause" : "resume")
                                }
                              >
                                {state === "open" ? "พักรอบ" : "เปิดต่อ"}
                              </Button>
                              <Button
                                variant="subtle"
                                color="red.8"
                                size="sm"
                                disabled={save.isPending}
                                onClick={() => action("close")}
                              >
                                ปิดรอบ
                              </Button>
                            </Group>
                          )}
                        </Table.Td>
                      )}
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          )}
        </div>
      )}
      <Modal
        centered
        opened={!!dialog}
        title={dialog && labels[dialog.action] + "ประเมินรายสัปดาห์"}
        onClose={() => {
          if (!save.isPending) {
            save.reset();
            open(undefined);
          }
        }}
        closeButtonProps={{ "aria-label": "ปิด" }}
      >
        {dialog && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const deadline = new FormData(e.currentTarget).get("closesAt");
              save.mutate({
                ...dialog,
                ...(deadline ? { closesAt: bangkok(deadline) } : {}),
              });
            }}
          >
            <Stack gap="sm">
              {error}
              <Text fw={550} size="sm">
                {dialog.title}
              </Text>
              {dialog.action === "open" ? (
                <>
                  <Text size="sm">
                    ผู้เรียนที่อนุมัติแล้วในรุ่นนี้จะเห็นแบบประเมินบนหน้าหลักทันที
                    ใช้แบบมาตรฐานสำหรับให้คะแนน 1–5 และส่งความคิดเห็น
                    ทีมงานเห็นเฉพาะจำนวนที่ส่ง
                  </Text>
                  <AdminDate
                    label="ปิดรับคำตอบ (เวลาไทย)"
                    name="closesAt"
                    withTime
                    required
                    min={thaiDate(now + 60000)}
                    defaultValue={thaiDate(now + 7 * 86400000)}
                  />
                </>
              ) : (
                <Text size="sm">
                  เมื่อปิดแล้วจะเปิดซ้ำไม่ได้ ผู้เรียนจะส่งร่างต่อไม่ได้
                  หากต้องการหยุดชั่วคราวให้เลือกพักรอบ
                </Text>
              )}
              <Group justify="flex-end">
                <Button
                  type="button"
                  variant="default"
                  disabled={save.isPending}
                  onClick={() => {
                    save.reset();
                    open(undefined);
                  }}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  color={dialog.action === "close" ? "red.8" : undefined}
                  loading={save.isPending}
                >
                  ยืนยัน{labels[dialog.action]}
                </Button>
              </Group>
            </Stack>
          </form>
        )}
      </Modal>
    </Stack>
  );
}
