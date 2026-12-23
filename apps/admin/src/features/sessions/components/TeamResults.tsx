import { Disclosure } from "@/components/ui/Disclosure";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
  NumberInput,
} from "@mantine/core";

import { apiRequest } from "@c2t/api-client";
import { message, submit } from "@/api/staffApi";

type Point = { groupId: string; score: number };
type Round = {
  state: "empty" | "submitted" | "returned" | "published";
  groups: { groupId: string; name: string }[];
  results: Point[];
  reason?: string;
  version: number;
  rosterVersion: number;
  canSubmit: boolean;
  canReview: boolean;
  canReopen: boolean;
  changedRoster: boolean;
  hasReleased: boolean;
};
const labels = {
  empty: "ยังไม่ส่งคะแนน",
  submitted: "รอตรวจและประกาศ",
  returned: "ส่งกลับให้แก้ไข",
  published: "ประกาศแล้ว",
};

export function TeamResults({
  cohortId,
  sessionId,
  finished,
}: {
  cohortId: string;
  sessionId: string;
  finished: boolean;
}) {
  const path = "/cohorts/" + cohortId + "/team-results/" + sessionId;
  const key = ["teamResults", cohortId, sessionId];
  const cache = useQueryClient();
  const [notice, notify] = useState("");
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) => apiRequest<Round>("/admin" + path, { signal }),
    refetchInterval: 20000,
    gcTime: 0,
  });
  const write = useMutation({
    mutationFn: (body: unknown) => submit(path, body),
    onMutate: () => notify(""),
    onSuccess: async (_, body) => {
      await cache.invalidateQueries({ queryKey: key });
      void cache.invalidateQueries({ queryKey: ["cohorts"] });
      const action = (body as { action: string }).action;
      notify(
        action === "publish"
          ? "ประกาศอันดับให้ผู้เรียนแล้ว"
          : action === "reopen"
            ? "ส่งกลับให้ผู้ประเมินแก้ไขแล้ว"
            : action === "return"
              ? "ส่งคะแนนคืนให้แก้ไขแล้ว"
              : "ส่งให้ Director ตรวจแล้ว",
      );
    },
    onError: () => void query.refetch(),
  });
  const r = query.data;
  if (query.isError)
    return (
      <Alert color="red">
        {message(query.error)}{" "}
        <Button variant="subtle" onClick={() => void query.refetch()}>
          ลองอีกครั้ง
        </Button>
      </Alert>
    );
  if (!r) return <Loader size="sm" aria-label="กำลังโหลดคะแนนทีม" />;
  if (!r.groups.length)
    return <Alert color="gray">ยังไม่มีกลุ่มที่ประกาศและมีผู้เรียนในรุ่นนี้</Alert>;
  const byId = new Map(r.results.map((p) => [p.groupId, p.score]));
  const complete =
    !r.changedRoster &&
    r.groups.every((g) => byId.has(g.groupId)) &&
    r.groups.length === r.results.length;
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!r || write.isPending) return;
    const form = new FormData(e.currentTarget);
    const action = (
      (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null
    )?.value;
    if (!action) return;
    const results =
      action === "submit"
        ? r.groups.map((g) => ({
            groupId: g.groupId,
            score: Number(form.get("team-" + g.groupId)),
          }))
        : undefined;
    write.mutate({
      action,
      version: r.version,
      rosterVersion: r.rosterVersion,
      reason: form.get("reason"),
      results,
    });
  }
  return (
    <form key={r.version + "-" + r.rosterVersion} onSubmit={save}>
      <Stack gap="sm">
        <Group justify="space-between">
          <Text fw={600}>คะแนนทีม · {r.groups.length} กลุ่ม</Text>
          <Badge
            variant="light"
            color={r.state === "published" ? "teal" : "blue"}
          >
            {labels[r.state]}
          </Badge>
        </Group>
        <Text size="sm" c="gray.7">
          คาบละ 100 คะแนน รวมเฉพาะคาบที่ประกาศแล้ว คะแนนเท่ากันได้อันดับร่วม
        </Text>
        {r.reason && <Text size="sm">{r.reason}</Text>}
        <SimpleGrid
          cols={{ base: 1, sm: 2, lg: 3 }}
          spacing="xl"
          verticalSpacing="xs"
        >
          {r.groups.map((g) =>
            r.canSubmit ? (
              <NumberInput
                role="spinbutton"
                allowDecimal={false}
                key={g.groupId}
                label={g.name}

                min={0}
                max={100}
                step={1}
                required
                name={"team-" + g.groupId}
                defaultValue={byId.get(g.groupId)}
              />
            ) : (
              <Group
                key={g.groupId}
                justify="space-between"
                py={8}
                style={{
                  borderBottom: "1px solid var(--mantine-color-gray-2)",
                }}
              >
                <Text>{g.name}</Text>
                <Text fw={600}>{byId.get(g.groupId) ?? "—"} / 100</Text>
              </Group>
            ),
          )}
        </SimpleGrid>
        {r.hasReleased && !r.canReopen && r.state !== "published" && (
          <Alert>ผู้เรียนยังเห็นอันดับเดิมจนกว่าจะอนุมัติคะแนนใหม่</Alert>
        )}
        {r.canReopen && (
          <Disclosure summary={<> ขอแก้ไขผลที่ประกาศแล้ว </>}>
            <Stack mt="sm">
              <Text size="sm">
                ผู้ประเมินจะได้รับคะแนนคืนเพื่อตรวจแก้ ผู้เรียนยังเห็นอันดับเดิมจนกว่าจะอนุมัติผลใหม่
              </Text>
              <Textarea
                required
                name="reason"
                label="เหตุผลที่ต้องแก้ไข"
                minLength={3}
                maxLength={300}
              />
              <Button
                type="submit"
                value="reopen"
                variant="light"
                loading={write.isPending}
              >
                ส่งกลับให้ผู้ประเมินแก้ไข
              </Button>
            </Stack>
          </Disclosure>
        )}
        {(r.canSubmit || r.canReview) && (
          <Textarea
            label={
              r.canSubmit ? "เกณฑ์และเหตุผลการให้คะแนน" : "เหตุผลประกอบการตัดสิน"
            }
            name="reason"
            required
            minLength={3}
            maxLength={300}
          />
        )}
        {r.canSubmit && (
          <Button type="submit" value="submit" loading={write.isPending}>
            ส่งคะแนนให้ Director ตรวจ
          </Button>
        )}
        {r.canReview && (
          <>
            {!finished && (
              <Text size="sm" c="gray.7">
                ประกาศได้เมื่อจบคาบ
              </Text>
            )}
            {!complete && (
              <Alert color="orange">
                กลุ่มที่กำลังแสดงเปลี่ยนไป ส่งคืนให้ตรวจคะแนนอีกครั้ง
              </Alert>
            )}
            <Group justify="flex-end">
              <Button
                type="submit"
                variant="default"
                value="return"
                disabled={write.isPending}
              >
                ส่งคืนให้แก้ไข
              </Button>
              <Button
                type="submit"
                value="publish"
                disabled={!finished || !complete || write.isPending}
              >
                อนุมัติและประกาศอันดับ
              </Button>
            </Group>
          </>
        )}
        {notice && (
          <Text role="status" c="teal.8">
            {notice}
          </Text>
        )}
        {write.error && <Alert color="red">{message(write.error)}</Alert>}
      </Stack>
    </form>
  );
}
