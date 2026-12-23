import { careNotice } from "@c2t/types";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  Group,
  Loader,
  Paper,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useInfiniteQuery, useMutation } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { apiRequest, PortalApiError } from "@c2t/api-client";
import type { CarePage } from "@c2t/types";
import { message, submit } from "@/api/staffApi";
import { AdminDate } from "@/components/ui/AdminDate";
import { stamp, blank, type Props, type Draft } from "../lib/care";
import { FollowUp } from "./CareActions";
export function Conversation({
  room,
  path,
  refresh,
  staff,
  draft,
  update,
}: Props & { staff: string; draft: Draft; update: (d: Draft) => void }) {
  const timeline = useInfiniteQuery({
    queryKey: ["care", staff, path, room.expectedOwner],
    initialPageParam: "",
    queryFn: ({ signal, pageParam }) =>
      apiRequest<CarePage>(
        "/admin" +
          path +
          "/messages" +
          (pageParam ? "?cursor=" + encodeURIComponent(pageParam) : ""),
        { signal },
      ),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    refetchInterval: 5000,
    gcTime: 0,
    retry: false,
  });
  const posts =
    timeline.data?.pages
      .slice()
      .reverse()
      .flatMap((p) => p.items) ?? [];
  const last = posts.at(-1)?.id ?? "";
  const scroll = useRef<HTMLDivElement>(null);
  const nearEnd = useRef(true);
  const latestUnread = timeline.data?.pages[0]?.firstUnreadId;
  const [unseen, notify] = useState(false);
  const read = useMutation({
    mutationFn: (through: string) => submit(path + "/read", { through }, "PUT"),
    onSuccess: refresh,
    onError: refresh,
  });
  const acknowledge = read.mutate;
  const seen = useRef("");
  useEffect(() => {
    const end = scroll.current;
    if (!end || !last) return;
    function sync() {
      if (!end || document.hidden) return;
      if (!nearEnd.current) {
        notify(true);
        return;
      }
      end.scrollTop = end.scrollHeight;
      notify(false);
      if (latestUnread && seen.current !== last) {
        seen.current = last;
        acknowledge(last);
      }
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, [last, latestUnread, acknowledge, unseen]);
  const reload = () => {
    refresh();
    void timeline.refetch();
  };
  const send = useMutation({
    mutationFn: () =>
      submit(path + "/messages", {
        text: draft.text,
        clientMessageId: draft.clientMessageId,
        expectedLatest: draft.latest ?? last,
        ...(draft.follow && {
          followUp: {
            subject: draft.subject,
            dueAt: new Date(draft.due + "+07:00").toISOString(),
          },
        }),
      }),
    onSuccess: () => {
      update(blank);
      nearEnd.current = true;
      reload();
    },
    onError: reload,
  });
  if (timeline.error)
    return (
      <Alert color="red">
        {message(timeline.error)}{" "}
        <Button variant="subtle" onClick={reload}>
          โหลดใหม่
        </Button>
      </Alert>
    );
  if (!timeline.data) return <Loader size="sm" />;
  const delivered =
    !!draft.clientMessageId &&
    posts.some((p) => p.clientMessageId === draft.clientMessageId);
  const stale = draft.latest !== undefined && draft.latest !== last;
  const invalidDue =
    draft.follow && !(Date.parse(draft.due + "+07:00") > Date.now());
  function edit(p: Partial<Draft>) {
    send.reset();
    update({
      ...draft,
      latest: draft.latest ?? last,
      ...p,
      clientMessageId: crypto.randomUUID(),
    });
  }
  return (
    <>
      {!!room.followUps?.length && (
        <Stack px="sm" py="xs" gap={4}>
          <Text size="xs" fw={600}>
            นัดที่ยังไม่เสร็จ {room.followUps.length} นัด
          </Text>
          <Stack
            gap="xs"
            mah={125}
            style={{ overflowY: "auto" }}
            role="region"
            aria-label="นัดที่ยังไม่เสร็จ"
            tabIndex={0}
          >
            {room.followUps.map((task) => (
              <FollowUp
                key={task.messageId}
                task={task}
                path={path}
                refresh={reload}
              />
            ))}
          </Stack>
        </Stack>
      )}
      <Divider />
      <Box
        flex={1}
        mih={145}
        p="sm"
        ref={scroll}
        style={{ overflowY: "auto", overflowWrap: "anywhere" }}
        onScroll={(e) => {
          const a = e.currentTarget;
          nearEnd.current = a.scrollHeight - a.scrollTop - a.clientHeight < 36;
          if (nearEnd.current) notify(false);
        }}
      >
        {timeline.hasNextPage && (
          <Button
            variant="subtle"
            fullWidth
            loading={timeline.isFetchingNextPage}
            onClick={() => {
              nearEnd.current = false;
              void timeline.fetchNextPage();
            }}
          >
            โหลดข้อความก่อนหน้า
          </Button>
        )}
        {!posts.length && (
          <Text ta="center" c="dimmed" size="sm">
            เริ่มสนทนากับ {room.name} ได้ที่ช่องด้านล่าง
          </Text>
        )}
        {posts.map((p) => (
          <Box
            key={p.id}
            mb="md"
            w="fit-content"
            mx={p.author === "system" ? "auto" : undefined}
            ml={p.author === "staff" ? "auto" : undefined}
            maw={p.author === "system" ? "100%" : "88%"}
            ta={p.author === "system" ? "center" : undefined}
          >
            <Text size="xs" c="dimmed">
              {p.authorName} · {stamp(p.createdAt)}
            </Text>
            {p.replyTo && (
              <Text c="dimmed" size="xs" lineClamp={2}>
                ↳ {p.replyTo.authorName} · {p.replyTo.text}
              </Text>
            )}
            <Paper
              w="fit-content"
              maw="100%"
              mx={p.author === "system" ? "auto" : undefined}
              py={6}
              px="sm"
              withBorder={p.author === "member"}
              bg={p.author === "staff" ? "gray.1" : undefined}
            >
              <Text size="sm" style={{ whiteSpace: "pre-wrap" }}>
                {p.author === "system"
                  ? careNotice(p.notice, p.authorName, "th", p.text)
                  : p.text}
              </Text>
            </Paper>
            {p.commitment && (
              <Text size="xs" c="dimmed">
                ภายในทีม · {p.commitment.subject} ·{" "}
                {p.commitment.completedAt
                  ? "เสร็จ " +
                    stamp(p.commitment.completedAt) +
                    " · " +
                    p.commitment.outcome
                  : "นัด " + stamp(p.commitment.dueAt)}
              </Text>
            )}
          </Box>
        ))}
      </Box>
      {unseen && (
        <Button
          size="compact-sm"
          variant="subtle"
          onClick={() => {
            nearEnd.current = true;
            notify(false);
          }}
        >
          ดูข้อความล่าสุด
        </Button>
      )}
      <Divider />
      <Stack p="sm" gap="xs">
        {send.error && (
          <Alert color="red">
            {send.error instanceof PortalApiError && send.error.status === 409
              ? "ข้อมูลเปลี่ยนแล้ว โปรดตรวจข้อความและเวลานัด"
              : message(send.error)}
          </Alert>
        )}
        {delivered && (
          <Alert color="green">
            ส่งข้อความนี้แล้ว{" "}
            <Button
              size="compact-sm"
              variant="subtle"
              onClick={() => update(blank)}
            >
              ล้างร่าง
            </Button>
          </Alert>
        )}
        {stale && !delivered && (
          <Alert color="yellow">
            มีข้อความใหม่ ร่างยังอยู่{" "}
            <Button
              variant="subtle"
              size="compact-sm"
              onClick={() => edit({ latest: last })}
            >
              อ่านแล้ว ใช้ร่างต่อ
            </Button>
          </Alert>
        )}
        <Textarea
          aria-label={"ตอบ " + room.name}
          placeholder={"พิมพ์ถึง " + room.name}
          autosize
          minRows={2}
          maxRows={4}
          maxLength={3000}
          value={draft.text}
          disabled={send.isPending}
          onChange={(e) => edit({ text: e.currentTarget.value })}
        />
        {draft.follow && (
          <Group grow align="start">
            <TextInput
              label="งานภายในทีม"
              required
              maxLength={240}
              value={draft.subject}
              disabled={send.isPending}
              onChange={(e) => edit({ subject: e.currentTarget.value })}
            />
            <AdminDate
              withTime
              required
              label="กำหนดติดตาม (ไทย)"
              disabled={send.isPending}
              value={draft.due}
              onChange={(due) => edit({ due })}
              error={invalidDue && draft.due ? "เลือกเวลาในอนาคต" : undefined}
            />
          </Group>
        )}
        <Group justify="space-between">
          <Checkbox
            label="นัดติดตามภายในทีม"
            checked={draft.follow}
            disabled={send.isPending}
            onChange={(e) => edit({ follow: e.currentTarget.checked })}
          />
          <Button
            loading={send.isPending}
            disabled={
              !draft.text.trim() ||
              delivered ||
              stale ||
              unseen ||
              invalidDue ||
              (draft.follow && !draft.subject.trim())
            }
            onClick={() => send.mutate()}
          >
            {draft.follow ? "ส่งและสร้างนัด" : "ส่งข้อความ"}
          </Button>
        </Group>
      </Stack>
    </>
  );
}
