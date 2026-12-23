import {
  Alert,
  Badge,
  Box,
  Button,
  Divider,
  Flex,
  Group,
  Loader,
  Select,
  Stack,
  Text,
  TextInput,
  UnstyledButton,
} from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useSearchParams } from "react-router";
import { apiRequest } from "@c2t/api-client";
import type { CareRoom } from "@c2t/types";
import { message } from "@/api/staffApi";
import { stamp, blank, type Draft } from "../lib/care";
import { Takeover } from "../components/CareActions";
import { Conversation } from "../components/Conversation";
const filters = [
  { value: "all", label: "ทุกห้อง" },
  { value: "waiting", label: "รอตอบ" },
  { value: "mine", label: "ฉันดูแล" },
  { value: "follow", label: "นัดที่ยังไม่เสร็จ" },
  { value: "free", label: "ยังไม่มีผู้ดูแล" },
  { value: "cover", label: "รับช่วงชั่วคราว" },
];
function matches(r: CareRoom, filter: string) {
  switch (filter) {
    case "waiting":
      return r.waiting;
    case "mine":
      return r.mine;
    case "cover":
      return !!r.coverUntil;
    case "free":
      return !r.owner;
    case "follow":
      return !!r.followUps?.length;
    default:
      return true;
  }
}
export function CareInbox({
  cohort,
  staff,
}: {
  cohort: string;
  staff: string;
}) {
  const base = "/cohorts/" + encodeURIComponent(cohort) + "/care/rooms";
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState("");
  const [drafts, store] = useState<Record<string, Draft>>({});
  const small = useMediaQuery("(max-width: 58em)");
  const filter = params.get("queue") ?? "all";
  const rooms = useQuery({
    queryKey: ["care", staff, base],
    queryFn: ({ signal }) =>
      apiRequest<CareRoom[]>("/admin" + base, { signal }),
    refetchInterval: 6000,
    gcTime: 0,
    retry: false,
  });
  const refresh = () => {
    void rooms.refetch();
  };
  const room = rooms.data?.find((r) => r.id === params.get("room"));
  const path = base + "/" + encodeURIComponent(room?.id ?? "");
  const visible = (rooms.data ?? [])
    .filter(
      (r) =>
        matches(r, filter) &&
        [r.name, r.studentId, r.owner]
          .join(" ")
          .toLowerCase()
          .includes(query.trim().toLowerCase()),
    )
    .sort((a, b) =>
      filter === "follow"
        ? (a.followUps?.[0]?.dueAt ?? "").localeCompare(
            b.followUps?.[0]?.dueAt ?? "",
          )
        : Number(b.waiting) - Number(a.waiting) ||
          (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""),
    );
  function select(id?: string, queue = filter) {
    const next = new URLSearchParams(params);
    if (id) next.set("room", id);
    else next.delete("room");
    next.set("queue", queue);
    setParams(next);
  }
  if (rooms.error)
    return (
      <Alert color="red">
        {message(rooms.error)}
        <Button variant="subtle" onClick={refresh}>
          ลองอีกครั้ง
        </Button>
      </Alert>
    );
  if (!rooms.data) return <Loader />;
  return (
    <Flex
      h="calc(100dvh - 176px)"
      mih={490}
      style={{ overflowWrap: "anywhere" }}
    >
      {(!small || !room) && (
        <Stack
          w={small ? "100%" : "32%"}
          miw={small ? 0 : 220}
          gap="xs"
          pr={small ? 0 : "md"}
        >
          <Select
            aria-label="คิวแชต"
            data={filters.map((f) => ({
              ...f,
              label:
                f.label +
                " (" +
                rooms.data.filter((r) => matches(r, f.value)).length +
                ")",
            }))}
            value={filter}
            allowDeselect={false}
            onChange={(v) => select(undefined, v ?? "all")}
          />
          <TextInput
            aria-label="ค้นหาห้อง"
            placeholder="ชื่อ รหัส หรือผู้ดูแล"
            value={query}
            onChange={(e) => setQuery(e.currentTarget.value)}
          />
          <Box style={{ overflowY: "auto" }}>
            {!visible.length && (
              <Text size="sm" py="md" c="dimmed">
                ไม่มีห้องในคิวนี้
              </Text>
            )}
            {visible.map((r) => (
              <UnstyledButton
                key={r.id}
                display="block"
                w="100%"
                p="sm"
                bg={r.id === room?.id ? "gray.1" : undefined}
                aria-current={r.id === room?.id}
                onClick={() => select(r.id)}
              >
                <Group gap={4} justify="space-between">
                  <Text fw={600} size="sm">
                    {r.name}
                  </Text>
                  {!!r.unread && <Badge>{r.unread}</Badge>}
                </Group>
                <Text size="xs" c="dimmed">
                  {[r.studentId, r.language, r.owner ?? "รอมอบหมาย"]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text size="sm" lineClamp={1}>
                  {r.mine
                    ? (drafts[r.id]?.text ? "มีร่าง · " : "") +
                      (r.preview ?? "เริ่มสนทนา")
                    : "รับช่วงก่อนอ่าน"}
                </Text>
                <Text size="xs" c={r.waiting ? "orange.9" : "dimmed"}>
                  {r.waiting ? "รอตอบ · " : ""}
                  {r.updatedAt ? "ล่าสุด " + stamp(r.updatedAt) : "ยังไม่มีข้อความ"}
                </Text>
                {r.followUps?.[0] && (
                  <Text size="xs" c="blue">
                    นัด {stamp(r.followUps[0].dueAt)}
                  </Text>
                )}
              </UnstyledButton>
            ))}
          </Box>
        </Stack>
      )}
      {!small && <Divider orientation="vertical" />}
      {room ? (
        <Stack flex={1} miw={0} gap={0}>
          <Group p="sm" justify="space-between">
            <Box>
              <Text fw={600}>{room.name}</Text>
              <Text size="xs" c="dimmed">
                {room.owner ?? "ยังไม่มีผู้ดูแล"}
                {room.coverUntil && " · รับช่วงถึง " + stamp(room.coverUntil)}
              </Text>
            </Box>
            <Group gap="xs">
              {small && (
                <Button size="xs" variant="subtle" onClick={() => select()}>
                  กลับไปที่คิว
                </Button>
              )}
              <Takeover
                key={room.id + room.expectedOwner}
                room={room}
                path={path}
                refresh={refresh}
              />
            </Group>
          </Group>
          <Divider />
          {room.mine ? (
            <Conversation
              key={path + room.expectedOwner}
              staff={staff}
              path={path}
              room={room}
              refresh={refresh}
              draft={drafts[room.id] ?? blank}
              update={(d) => store((all) => ({ ...all, [room.id]: d }))}
            />
          ) : (
            <Text c="dimmed" size="sm" p="md">
              เฉพาะผู้ดูแลปัจจุบันที่อ่านและตอบแชตนี้ได้
            </Text>
          )}
        </Stack>
      ) : (
        !small && (
          <Text m="auto" size="sm" c="dimmed">
            เลือกสมาชิกเพื่อเริ่มอ่านและตอบแชต
          </Text>
        )
      )}
    </Flex>
  );
}
