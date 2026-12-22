import { useState, type FormEvent } from "react";
import {
  Alert,
  Group,
  Button,
  Modal,
  NumberInput,
  Stack,
  Text,
  Textarea,
} from "@mantine/core";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@c2t/api-client";
import { dates } from "@/shared/dates";
import { message, submit } from "@/api/staffApi";
import type { Detail } from "@/api/cohortTypes";

type Appeal = {
  id: string;
  name: string;
  session: string;
  reason: string;
  response: string | null;
  state: string;
  version: number;
  createdAt: string;
  mark: { points: number; version: number } | null;
};
export function Appeals({ data }: { data: Detail }) {
  const cache = useQueryClient();
  const [selected, choose] = useState<Appeal>();
  const [response, setResponse] = useState("");
  const [points, setPoints] = useState<string | number>("");
  const key = ["appeals", data.id];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      apiRequest<Appeal[]>(`/admin/cohorts/${data.id}/appeals`, { signal }),
    enabled: data.roles.includes("D"),
    refetchInterval: 20000,
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: ({ item, value }: { item: Appeal; value: string | number }) =>
      submit(
        `/cohorts/${data.id}/appeals/${item.id}`,
        {
          version: item.version,
          markVersion: item.mark!.version,
          response: response.trim(),
          ...(value === "" ? {} : { points: Number(value) }),
        },
        "PATCH",
      ),
    onSuccess: async () => {
      choose(undefined);
      await Promise.all([
        cache.invalidateQueries({ queryKey: key }),
        cache.invalidateQueries({ queryKey: ["cohorts"] }),
      ]);
    },
    onError: () => void cache.invalidateQueries({ queryKey: key }),
  });

  const open = query.data?.filter((a) => a.state === "open") ?? [];
  const [history, toggleHistory] = useState(false);
  if (!data.roles.includes("D")) return null;
  return (
    <section>
      <Group justify="space-between">
        <Text fw={600}>
          คำขอตรวจสอบคะแนน {query.data ? "· รอพิจารณา " + open.length : ""}
        </Text>
        {query.data && query.data.length > open.length && (
          <Button
            variant="subtle"
            size="compact-sm"
            onClick={() => toggleHistory(!history)}
          >
            {history ? "ซ่อนประวัติ" : "ดูที่ตอบแล้ว"}
          </Button>
        )}
      </Group>
      {query.isLoading && <Text>กำลังโหลดคำขอ…</Text>}
      {query.isError && (
        <Alert color="red">
          โหลดคำขอไม่สำเร็จ{" "}
          <Button variant="subtle" onClick={() => void query.refetch()}>
            ลองอีกครั้ง
          </Button>
        </Alert>
      )}
      {query.data?.length === 0 && <Text size="sm">ยังไม่มีคำขอ</Text>}
      <Stack mt="sm">
        {(history
          ? [...open, ...(query.data ?? []).filter((a) => a.state !== "open")]
          : open
        ).map((item) => (
          <div key={item.id} className="wb-log">
            <Text fw={600}>
              {item.name} · {item.session}
            </Text>
            <Text size="sm">
              {item.state === "open" ? "รอพิจารณา" : "ตอบแล้ว"} ·{" "}
              {dates.format(new Date(item.createdAt))}
            </Text>
            <Text style={{ whiteSpace: "pre-wrap" }}>{item.reason}</Text>
            {item.response && <Text>คำตอบ: {item.response}</Text>}
            {item.state === "open" && (
              <Button
                size="xs"
                mt="xs"
                disabled={!item.mark}
                onClick={() => {
                  save.reset();
                  setResponse("");
                  setPoints("");
                  choose(item);
                }}
              >
                พิจารณาคำขอ
              </Button>
            )}
          </div>
        ))}
      </Stack>
      <Modal
        opened={!!selected}
        onClose={() => !save.isPending && choose(undefined)}
        title="พิจารณาคำขอคะแนน"
      >
        <form
          onSubmit={(event: FormEvent) => {
            event.preventDefault();
            if (selected?.mark) save.mutate({ item: selected, value: points });
          }}
        >
          <Stack>
            <Text>
              {selected?.name} · {selected?.session} · คะแนนปัจจุบัน{" "}
              {selected?.mark?.points}/100
            </Text>
            <Text>{selected?.reason}</Text>
            <Textarea
              label="คำตอบถึงผู้เรียน"
              required
              minLength={3}
              maxLength={3000}
              value={response}
              onChange={(e) => setResponse(e.currentTarget.value)}
            />
            <NumberInput
              label="แก้คะแนน (เว้นว่างหากคงคะแนนเดิม)"
              min={0}
              max={100}
              allowDecimal={false}
              value={points}
              onChange={setPoints}
            />
            {save.error && <Alert color="red">{message(save.error)}</Alert>}
            <Button type="submit" loading={save.isPending}>
              บันทึกผลพิจารณา
            </Button>
          </Stack>
        </form>
      </Modal>
    </section>
  );
}
