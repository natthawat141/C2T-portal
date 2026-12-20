import { useSearchParams } from "react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Group,
  Loader,
  Modal,
  NativeSelect,
  Pagination,
  Stack,
  Table,
  Text,
  TextInput,
} from "@mantine/core";
import { Check, CheckCheck, Pencil, Plus, Search, Shuffle } from "lucide-react";
import { apiRequest, PortalApiError } from "@/api/portal";
import type { Detail } from "./ConnectedAdmin";
import { dates, message, submit } from "./staffApi";
import "./classroom.css";

const outcomes = {
  present: ["มาเรียน", "teal"],
  late: ["มาสาย", "orange"],
  absent: ["ขาด", "red"],
  excused: ["ลา", "indigo"],
} as const;
type Status = keyof typeof outcomes;
const options = Object.keys(outcomes) as Status[];
type LearnerGroup = { id: string; name: string; version: number };
type Placement = {
  enrollmentId: string;
  groupId: string | null;
  version: number;
};
type Roll = {
  enrollmentId: string;
  sessionId: string;
  status: Status;
  version: number;
};
export type ClassroomData = {
  published: boolean;
  rosterVersion: number;
  groups: LearnerGroup[];
  placements: Placement[];
  attendance: Roll[];
};
type Props = { data: Detail; page: "groups" | "attendance" };
type Command = {
  path: string;
  body: unknown;
  method?: "PATCH";
  success: string;
};
type Preview = Placement & { name: string; target: string };
type Dialog =
  | { type: "publication"; published: boolean; rosterVersion: number }
  | { type: "new" }
  | { type: "rename"; group: LearnerGroup }
  | { type: "spread"; items: Preview[] };

export function Classroom({ data, page }: Props) {
  const url = "/cohorts/" + data.id + "/classroom";
  const query = useQuery({
    queryKey: ["classroom", data.id],
    queryFn: ({ signal }) =>
      apiRequest<ClassroomData>("/admin" + url, { signal }),
    refetchInterval: 30000,
    gcTime: 0,
  });
  if (query.isError)
    return (
      <Alert color="red">
        {message(query.error)}{" "}
        <Button variant="subtle" onClick={() => void query.refetch()}>
          โหลดใหม่
        </Button>
      </Alert>
    );
  if (!query.data) return <Loader aria-label="กำลังโหลดข้อมูลการเรียน" size="sm" />;
  return (
    <Desk
      key={data.id + page}
      page={page}
      data={data}
      classroom={query.data}
      url={url}
    />
  );
}

function Desk({
  page,
  data,
  classroom,
  url,
}: Props & { classroom: ClassroomData; url: string }) {
  const cache = useQueryClient();
  const canWrite = data.roles.some((r) => r === "L" || r === "P");
  const roll = page === "attendance";
  const { published, rosterVersion } = classroom;
  const editGroups = canWrite && !published;
  const [q, search] = useState("");
  const [status, chooseStatus] = useState("");
  const [group, chooseGroup] = useState("");
  const [params] = useSearchParams();
  const [selected, chooseSession] = useState(params.get("session") ?? "");
  const [pageNo, go] = useState(1);
  const [dialog, open] = useState<Dialog>();
  const [name, typeName] = useState("");
  const [amount, setAmount] = useState("1");
  const [notice, tell] = useState("");
  const save = useMutation({
    mutationFn: ({ path, body, method }: Command) =>
      submit(url + path, body, method),
    onMutate: () => tell(""),
    onSuccess: async (_, cmd) => {
      await cache.invalidateQueries({ queryKey: ["classroom", data.id] });
      void cache.invalidateQueries({ queryKey: ["cohorts"] });
      tell(cmd.success);
      open(undefined);
    },
    onError: () => {
      if (dialog?.type === "spread" || dialog?.type === "publication")
        open(undefined);
      void cache.invalidateQueries({ queryKey: ["cohorts"] });
      void cache.invalidateQueries({ queryKey: ["classroom", data.id] });
    },
  });
  const busy = save.isPending;
  const error = save.isError && (
    <Alert
      color="red"
      role="alert"
      withCloseButton
      onClose={() => save.reset()}
    >
      {save.error instanceof PortalApiError &&
      save.error.status === 409 &&
      save.variables.path === "/publication"
        ? "รายชื่อหรือสถานะกลุ่มเปลี่ยนไป กรุณาตรวจสอบข้อมูลล่าสุดก่อนยืนยันอีกครั้ง"
        : save.error instanceof PortalApiError &&
            save.error.status === 409 &&
            save.variables.path.startsWith("/groups")
          ? "ชื่อกลุ่มซ้ำหรือมีการเปลี่ยนแปลง กรุณาตรวจชื่อกลุ่มอีกครั้ง"
          : message(save.error)}
    </Alert>
  );
  function show(d?: Dialog) {
    if (busy) return;
    save.reset();
    tell("");
    typeName(d?.type === "rename" ? d.group.name : "");
    setAmount("1");
    open(d);
  }
  const sessions = data.sessions.filter(
    (s) => s.publishedAt && Date.parse(s.publishedAt) <= Date.now(),
  );
  const meeting =
    sessions.find((s) => s.id === selected) ??
    sessions.find((s) => Date.parse(s.endsAt) > Date.now()) ??
    sessions.at(-1);
  const marks = new Map(
    classroom.attendance
      .filter((a) => a.sessionId === meeting?.id)
      .map((a) => [a.enrollmentId, a]),
  );
  const groups = classroom.groups;
  const placement = new Map(
    classroom.placements.map((p) => [p.enrollmentId, p]),
  );
  const groupNames = new Map(groups.map((g) => [g.id, g.name]));
  const groupOptions = groups.map((g) => ({ label: g.name, value: g.id }));
  const learners = data.members
    .filter((m) => m.status === "approved")
    .map((m) => {
      const p = placement.get(m.id);
      const assigned = p?.groupId ?? null;
      return {
        ...m,
        assigned,
        version: p?.version ?? 0,
        attendance: marks.get(m.id),
      };
    });
  const sizes = new Map<string, number>();
  for (const m of learners)
    if (m.assigned) sizes.set(m.assigned, (sizes.get(m.assigned) ?? 0) + 1);
  const free = learners.filter((m) => !m.assigned);
  const ready = learners.length > 0 && free.length === 0 && groups.length > 0;
  const staleDialog =
    dialog?.type === "publication"
      ? dialog.rosterVersion !== rosterVersion ||
        dialog.published === published ||
        (dialog.published && !ready)
      : !editGroups;
  function preview() {
    const counts = new Map(sizes);
    const items = free.slice(0, 500).map((m) => {
      const next = groups.reduce((a, b) =>
        (counts.get(a.id) ?? 0) <= (counts.get(b.id) ?? 0) ? a : b,
      );
      counts.set(next.id, (counts.get(next.id) ?? 0) + 1);
      return {
        enrollmentId: m.id,
        groupId: next.id,
        version: m.version,
        name: m.name,
        target: next.name,
      };
    });
    show({ type: "spread", items });
  }
  const filtered = learners.filter(
    (m) =>
      (!group || (m.assigned ?? "none") === group) &&
      (!status || (m.attendance?.status ?? "pending") === status) &&
      (m.name + " " + (m.studentId ?? ""))
        .toLowerCase()
        .includes(q.toLowerCase().trim()),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / 20));
  const currentPage = Math.min(pageNo, pages);
  const rows = filtered.slice(20 * (currentPage - 1), 20 * currentPage);
  const count = Number(amount);
  const names = Array.from({ length: count }, (_, i) =>
    count === 1
      ? name.trim()
      : name.trim() + " " + String(i + 1).padStart(2, "0"),
  );
  const nameKey = (v: string) =>
    v.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
  const duplicate = names.some((n) =>
    groups.some(
      (g) =>
        nameKey(g.name) === nameKey(n) &&
        (dialog?.type !== "rename" || g.id !== dialog.group.id),
    ),
  );
  const valid =
    !!name.trim() && !duplicate && names.every((n) => n.length <= 64);
  const title =
    dialog?.type === "publication"
      ? dialog.published
        ? "ประกาศกลุ่ม"
        : "หยุดแสดงกลุ่ม"
      : dialog?.type === "rename"
        ? "เปลี่ยนชื่อกลุ่ม"
        : dialog?.type === "spread"
          ? "ตรวจรายชื่อก่อนจัดกลุ่ม"
          : "สร้างกลุ่ม";
  const tally = [
    { value: "", label: "ทั้งหมด", count: learners.length },
    {
      value: "pending",
      label: "ยังไม่เช็ก",
      count: learners.filter((m) => !m.attendance).length,
    },
    ...options.map((k) => ({
      value: k,
      label: outcomes[k][0],
      count: learners.filter((m) => m.attendance?.status === k).length,
    })),
  ];
  if (roll && !meeting)
    return (
      <Alert color="gray" title="ยังไม่มีคาบที่ประกาศ">
        เมื่อเผยแพร่คาบในตารางเรียนแล้ว จะเปิดรายชื่อผู้เรียนเพื่อเช็กชื่อได้ที่นี่
      </Alert>
    );
  return (
    <div className="classroom">
      <div className="classroom-head">
        {roll ? (
          <NativeSelect
            aria-label="คาบเรียน"
            value={meeting?.id}
            data={sessions.map((s) => ({
              value: s.id,
              label: s.title + " · " + dates.format(new Date(s.startsAt)),
            }))}
            onChange={(e) => {
              chooseSession(e.currentTarget.value);
              go(1);
              chooseStatus("");
              tell("");
            }}
            disabled={busy}
          />
        ) : (
          <Text size="sm" fw={550}>
            {groups.length} กลุ่ม · จัดแล้ว {learners.length - free.length} จาก{" "}
            {learners.length} คน
          </Text>
        )}
        {!canWrite ? (
          <Badge variant="light" color="gray">
            ดูได้อย่างเดียว
          </Badge>
        ) : roll ? (
          <Text size="sm" c="dimmed">
            เช็กแล้ว {learners.filter((m) => m.attendance).length} /{" "}
            {learners.length} คน
          </Text>
        ) : (
          <Group gap={8}>
            {editGroups && !!groups.length && !!free.length && (
              <Button
                variant="default"
                leftSection={<Shuffle size={16} />}
                onClick={preview}
                disabled={busy}
              >
                จัดกลุ่มอัตโนมัติ
              </Button>
            )}
            {editGroups && (
              <Button
                variant={ready ? "default" : "filled"}
                leftSection={<Plus size={16} />}
                onClick={() => show({ type: "new" })}
                disabled={busy}
              >
                สร้างกลุ่ม
              </Button>
            )}
            {(published || ready) && (
              <Button
                variant={published ? "default" : "filled"}
                disabled={busy}
                onClick={() =>
                  show({
                    type: "publication",
                    published: !published,
                    rosterVersion,
                  })
                }
              >
                {published ? "หยุดแสดงกลุ่ม" : "ประกาศกลุ่ม"}
              </Button>
            )}
          </Group>
        )}
      </div>
      {!roll && (
        <Text c="dimmed" size="sm">
          {published
            ? "ประกาศแล้ว · หยุดแสดงกลุ่มก่อนแก้ไขรายชื่อหรือชื่อกลุ่ม"
            : ready
              ? "จัดกลุ่มครบแล้ว · ผู้เรียนจะเห็นกลุ่มเมื่อประกาศ"
              : "ยังไม่ประกาศ · ต้องจัดกลุ่มให้ผู้เรียนที่อนุมัติครบทุกคนก่อนประกาศ"}
        </Text>
      )}
      {roll && (
        <div
          role="group"
          aria-label="กรองการเข้าเรียน"
          className="classroom-counts"
        >
          {tally.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={status === t.value}
              onClick={() => {
                chooseStatus(t.value);
                go(1);
              }}
            >
              {t.label} <strong>{t.count}</strong>
            </button>
          ))}
        </div>
      )}
      {!dialog && error}
      <div role="status" className="classroom-saved">
        {notice && (
          <>
            <CheckCheck size={16} />
            {notice}
          </>
        )}
      </div>
      <div
        className="classroom-work"
        data-list={(!roll && groups.length > 0) || undefined}
      >
        {!roll && !!groups.length && (
          <section className="classroom-group-index" aria-label="จำนวนคนต่อกลุ่ม">
            {[
              { id: "", name: "ทั้งหมด", total: learners.length },
              { id: "none", name: "ยังไม่มีกลุ่ม", total: free.length },
              ...groups.map((g) => ({ ...g, total: sizes.get(g.id) ?? 0 })),
            ].map((g) => (
              <div key={g.id} data-active={group === g.id || undefined}>
                <button
                  type="button"
                  aria-pressed={group === g.id}
                  onClick={() => {
                    chooseGroup(g.id);
                    go(1);
                  }}
                >
                  {g.name} <strong>{g.total}</strong>
                </button>
                {editGroups && "version" in g && (
                  <ActionIcon
                    aria-label={"เปลี่ยนชื่อ " + g.name}
                    size={32}
                    color="gray.8"
                    variant="subtle"
                    disabled={busy}
                    onClick={() => show({ type: "rename", group: g })}
                  >
                    <Pencil size={15} />
                  </ActionIcon>
                )}
              </div>
            ))}
          </section>
        )}
        <section className="classroom-list" aria-label="รายชื่อผู้เรียน">
          <div className="classroom-filters">
            <TextInput
              type="search"
              aria-label="ค้นหาผู้เรียน"
              placeholder="ค้นหาชื่อหรือรหัสผู้เรียน"
              leftSection={<Search size={16} />}
              value={q}
              onChange={(e) => {
                search(e.currentTarget.value);
                go(1);
              }}
            />
            {!!groups.length && (
              <NativeSelect
                className={roll ? "" : "classroom-mobile-filter"}
                aria-label="กรองตามกลุ่ม"
                value={group}
                data={[
                  { value: "", label: "ทุกกลุ่ม" },
                  { value: "none", label: "ยังไม่มีกลุ่ม" },
                  ...groupOptions,
                ]}
                onChange={(e) => {
                  chooseGroup(e.currentTarget.value);
                  go(1);
                }}
              />
            )}
            <Text size="sm" c="dimmed">
              {filtered.length} คน
            </Text>
          </div>
          {!rows.length ? (
            <Text size="sm" c="dimmed" py={28} ta="center">
              {learners.length
                ? "ไม่พบผู้เรียนตามตัวกรอง"
                : "ยังไม่มีผู้เรียนที่อนุมัติแล้วในรุ่นนี้"}
            </Text>
          ) : (
            <Table
              className="classroom-table"
              verticalSpacing="xs"
              horizontalSpacing="sm"
              highlightOnHover
            >
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>ผู้เรียน</Table.Th>
                  <Table.Th>{roll ? "การเข้าเรียน" : "กลุ่มผู้เรียน"}</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {rows.map((m) => {
                  const groupLabel = m.assigned
                    ? groupNames.get(m.assigned)
                    : "ยังไม่มีกลุ่ม";
                  const current = m.attendance?.status;
                  return (
                    <Table.Tr key={m.id}>
                      <Table.Td>
                        <Text fw={550} size="sm">
                          {m.name}
                        </Text>
                        <Text c="dimmed" size="xs">
                          {[m.studentId, roll && groupLabel]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </Table.Td>
                      <Table.Td>
                        {roll ? (
                          canWrite ? (
                            <div
                              className="classroom-actions"
                              role="group"
                              aria-label={"เช็กชื่อ " + m.name}
                            >
                              {options.map((s) => (
                                <Button
                                  key={s}
                                  aria-pressed={current === s}
                                  leftSection={
                                    current === s && <Check size={13} />
                                  }
                                  size="compact-sm"
                                  variant={current === s ? "filled" : "default"}
                                  color={outcomes[s][1]}
                                  disabled={busy}
                                  onClick={() => {
                                    if (current !== s)
                                      save.mutate({
                                        path: "/attendance",
                                        body: {
                                          sessionId: meeting?.id,
                                          rows: [
                                            {
                                              enrollmentId: m.id,
                                              status: s,
                                              version:
                                                m.attendance?.version ?? 0,
                                            },
                                          ],
                                        },
                                        success:
                                          m.name + " · " + outcomes[s][0],
                                      });
                                  }}
                                >
                                  {outcomes[s][0]}
                                </Button>
                              ))}
                            </div>
                          ) : (
                            <Badge
                              color={current ? outcomes[current][1] : "gray"}
                              variant="light"
                            >
                              {current ? outcomes[current][0] : "ยังไม่เช็ก"}
                            </Badge>
                          )
                        ) : editGroups && groups.length ? (
                          <NativeSelect
                            aria-label={"กลุ่มของ " + m.name}
                            value={m.assigned ?? ""}
                            data={[
                              { label: "ยังไม่มีกลุ่ม", value: "" },
                              ...groupOptions,
                            ]}
                            disabled={busy}
                            onChange={(e) => {
                              const groupId = e.currentTarget.value || null;
                              save.mutate({
                                path: "/placements",
                                body: {
                                  rows: [
                                    {
                                      enrollmentId: m.id,
                                      groupId,
                                      version: m.version,
                                    },
                                  ],
                                },
                                success:
                                  m.name +
                                  " · " +
                                  (groupId
                                    ? groupNames.get(groupId)
                                    : "นำออกจากกลุ่มแล้ว"),
                              });
                            }}
                          />
                        ) : (
                          <Text size="sm" c={m.assigned ? undefined : "dimmed"}>
                            {groupLabel}
                          </Text>
                        )}
                      </Table.Td>
                    </Table.Tr>
                  );
                })}
              </Table.Tbody>
            </Table>
          )}
          {pages > 1 && (
            <Pagination
              size="sm"
              my={12}
              mx={12}
              total={pages}
              value={currentPage}
              onChange={go}
              siblings={0}
            />
          )}
        </section>
      </div>
      <Modal
        opened={!!dialog}
        title={title}
        centered
        onClose={() => show()}
        closeButtonProps={{ "aria-label": "ปิด", disabled: busy }}
      >
        {dialog && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (busy || staleDialog || !canWrite) return;
              if (dialog.type === "publication")
                save.mutate({
                  path: "/publication",
                  body: {
                    published: dialog.published,
                    rosterVersion: dialog.rosterVersion,
                  },
                  success: dialog.published
                    ? "ประกาศกลุ่มแล้ว ผู้เรียนจะเห็นกลุ่มเมื่อโหลดหน้าใหม่"
                    : "หยุดแสดงกลุ่มแล้ว แก้ไขรายชื่อและชื่อกลุ่มได้",
                });
              else if (dialog.type === "spread")
                save.mutate({
                  path: "/placements",
                  body: {
                    rows: dialog.items.map((row) => ({
                      enrollmentId: row.enrollmentId,
                      groupId: row.groupId,
                      version: row.version,
                    })),
                  },
                  success: "จัดกลุ่มแล้ว " + dialog.items.length + " คน",
                });
              else if (valid && dialog.type === "new")
                save.mutate({
                  path: "/groups",
                  body: { names },
                  success: "สร้างแล้ว " + names.length + " กลุ่ม",
                });
              else if (valid && dialog.type === "rename")
                save.mutate({
                  path: "/groups/" + dialog.group.id,
                  method: "PATCH",
                  body: { name, version: dialog.group.version },
                  success: "เปลี่ยนชื่อกลุ่มแล้ว",
                });
            }}
          >
            <Stack gap="sm">
              {error}
              {staleDialog ? (
                <Alert color="orange">
                  รายชื่อหรือสถานะกลุ่มเปลี่ยนไป กรุณาปิดหน้าต่างแล้วตรวจสอบอีกครั้ง
                </Alert>
              ) : dialog.type === "publication" ? (
                <Text size="sm">
                  {dialog.published
                    ? "เมื่อโหลดหน้าใหม่ ผู้เรียนจะเห็นชื่อกลุ่มของตนและรายชื่อเพื่อนในกลุ่มตามการตั้งค่าความเป็นส่วนตัว ต้องหยุดแสดงกลุ่มก่อนจึงจะแก้ไขได้"
                    : "เมื่อโหลดหน้าใหม่ ผู้เรียนจะไม่เห็นกลุ่มและรายชื่อเพื่อนในกลุ่มจนกว่าจะประกาศอีกครั้ง ข้อมูลการจัดกลุ่มเดิมจะยังอยู่และแก้ไขได้"}
                </Text>
              ) : dialog.type === "spread" ? (
                <>
                  <Text size="sm">
                    กระจายผู้เรียนที่ยังไม่มีกลุ่ม {dialog.items.length}{" "}
                    คนให้แต่ละกลุ่มมีจำนวนใกล้กัน โดยคงกลุ่มเดิมของคนที่จัดไว้แล้ว
                    {free.length > 500 ? " จัดครั้งละ 500 คน" : ""}
                  </Text>
                  <div className="classroom-preview">
                    <Table>
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>ผู้เรียน</Table.Th>
                          <Table.Th>กลุ่มที่จะเข้า</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {dialog.items.map((item) => (
                          <Table.Tr key={item.enrollmentId}>
                            <Table.Td>{item.name}</Table.Td>
                            <Table.Td>{item.target}</Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </div>
                </>
              ) : (
                <>
                  {dialog.type === "new" && (
                    <NativeSelect
                      label="จำนวนกลุ่ม"
                      data={Array.from({ length: 30 }, (_, i) => String(i + 1))}
                      value={amount}
                      onChange={(e) => setAmount(e.currentTarget.value)}
                      disabled={busy}
                    />
                  )}
                  <TextInput
                    data-autofocus
                    label={count === 1 ? "ชื่อกลุ่ม" : "ชื่อที่ใช้ก่อนหมายเลขกลุ่ม"}
                    placeholder="เช่น Group"
                    maxLength={count === 1 ? 64 : 61}
                    required
                    value={name}
                    onChange={(e) => typeName(e.currentTarget.value)}
                    disabled={busy}
                    error={
                      duplicate
                        ? "ชื่อกลุ่มซ้ำกับกลุ่มที่มีอยู่แล้ว"
                        : name.trim() && !valid
                          ? "กรุณาย่อชื่อกลุ่ม"
                          : undefined
                    }
                  />
                  {count > 1 && name.trim() && (
                    <Text
                      size="sm"
                      c="dimmed"
                      style={{ overflowWrap: "anywhere" }}
                    >
                      {names.join(" · ")}
                    </Text>
                  )}
                </>
              )}
              <Group justify="flex-end">
                <Button
                  variant="default"
                  type="button"
                  disabled={busy}
                  onClick={() => show()}
                >
                  ยกเลิก
                </Button>
                <Button
                  type="submit"
                  loading={busy}
                  disabled={
                    staleDialog ||
                    !canWrite ||
                    (dialog.type !== "spread" &&
                      dialog.type !== "publication" &&
                      !valid)
                  }
                >
                  {dialog.type === "publication"
                    ? dialog.published
                      ? "ยืนยันประกาศกลุ่ม"
                      : "ยืนยันหยุดแสดงกลุ่ม"
                    : dialog.type === "spread"
                      ? "ยืนยันจัดกลุ่ม"
                      : dialog.type === "new"
                        ? "สร้างกลุ่ม"
                        : "บันทึกชื่อ"}
                </Button>
              </Group>
            </Stack>
          </form>
        )}
      </Modal>
    </div>
  );
}
