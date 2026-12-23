import {
  ActionIcon,
  Badge,
  Button,
  Checkbox,
  Menu,
  Select,
  Table,
  Text,
  Anchor as MantineAnchor,
} from "@mantine/core";

import {
  Ellipsis,
  UserRound,
  UserRoundCheck,
  UserRoundMinus,
} from "lucide-react";
import type { Detail } from "@/api/cohortTypes";
import { useRecord } from "@/hooks/useRecord";
import "./member-register.css";

type Person = Detail["members"][number];
const states = {
  approved: { color: "teal", label: "อนุมัติแล้ว" },
  pending: { color: "orange", label: "รออนุมัติ" },
  suspended: { color: "red", label: "ระงับแล้ว" },
};

type Props = {
  data: Detail;
  members: Person[];
  total: number;
  selected: string[];
  onSelect: (ids: string[]) => void;
  assignable: boolean;
  canManage: boolean;
  busy: boolean;
  patch: (to: string, body: unknown) => void;
  review: (kind: "suspend" | "restore", id: string, name: string) => void;
};

export function MemberRegister({
  data,
  members,
  total,
  selected,
  onSelect,
  assignable,
  canManage,
  busy,
  patch,
  review,
}: Props) {
  const [, record] = useRecord();
  return (
    <Table aria-label="ทะเบียนสมาชิก" className="registry" highlightOnHover>
      <Table.Thead>
        <Table.Tr>
          {assignable && <Table.Th className="reg-check">เลือก</Table.Th>}
          <Table.Th>ผู้เรียน ({total})</Table.Th>
          <Table.Th className="reg-status">สถานะ</Table.Th>
          {assignable && <Table.Th className="reg-owner">ผู้ดูแลหลัก</Table.Th>}
          {canManage && (
            <Table.Th className="reg-actions" ta="right">
              จัดการ
            </Table.Th>
          )}
        </Table.Tr>
      </Table.Thead>
      <Table.Tbody>
        {members.map((person) => {
          const { id, name, contact, status, team, rmGrantId, studentId } =
            person;
          const { color, label } = states[status];
          const owners = assignable
            ? data.rmOptions.filter((r) => r.team === team)
            : [];
          const approved = status === "approved";
          const inReview = data.reviews.some((r) => r.entityId === id);
          return (
            <Table.Tr key={id}>
              {assignable && (
                <Table.Td className="reg-check">
                  <Checkbox
                    aria-label={"เลือก " + name}
                    checked={selected.includes(id)}
                    onChange={(e) =>
                      onSelect(
                        e.currentTarget.checked
                          ? [...selected, id]
                          : selected.filter((s) => s !== id),
                      )
                    }
                  />
                </Table.Td>
              )}
              <Table.Td className="reg-person">
                <MantineAnchor
                  component="button"
                  type="button"
                  className="wb-link"
                  onClick={() => record(id)}
                >
                  {name}
                </MantineAnchor>
                <Text size="sm" c="gray.7">
                  {[contact, studentId].filter(Boolean).join(" · ")}
                </Text>
              </Table.Td>
              <Table.Td className="reg-status">
                <Badge color={color} variant="light">
                  {label}
                </Badge>
              </Table.Td>
              {assignable && (
                <Table.Td className="reg-owner">
                  {team ? (
                    <Select
                      aria-label={"ผู้ดูแลหลัก " + name}
                      allowDeselect={false}
                      checkIconPosition="right"
                      value={
                        owners.some((o) => o.id === rmGrantId)
                          ? rmGrantId
                          : "unassigned"
                      }
                      data={[
                        { value: "unassigned", label: "ยังไม่ได้มอบหมาย" },
                        ...owners.map((r) => ({
                          value: r.id,
                          label: r.administrator.contact,
                        })),
                      ]}
                      disabled={busy}
                      onChange={(value) => {
                        if (value === null) return;
                        patch("/members/" + id + "/rm", {
                          grantId: value === "unassigned" ? null : value,
                          previousGrantId: rmGrantId ?? null,
                        });
                      }}
                    />
                  ) : (
                    "—"
                  )}
                </Table.Td>
              )}
              {canManage && (
                <Table.Td className="reg-actions" ta="right">
                  {inReview ? (
                    <Text size="sm" c="gray.7">
                      มีคำขอแล้ว
                    </Text>
                  ) : status === "pending" ? (
                    <Button
                      disabled={busy}
                      onClick={() =>
                        patch("/members/" + id, { status: "approved" })
                      }
                    >
                      อนุมัติ
                    </Button>
                  ) : (
                    <Menu position="bottom-end" withinPortal>
                      <Menu.Target>
                        <ActionIcon
                          size="lg"
                          variant="subtle"
                          color="gray"
                          aria-label={"จัดการ " + name}
                        >
                          <Ellipsis size={20} />
                        </ActionIcon>
                      </Menu.Target>
                      <Menu.Dropdown>
                        <Menu.Item
                          leftSection={<UserRound size={16} />}
                          onClick={() => record(id)}
                        >
                          {person.canContact
                            ? "ข้อมูลผู้เรียนและส่งต่อ BD"
                            : "ข้อมูลผู้เรียน"}
                        </Menu.Item>
                        <Menu.Divider />
                        <Menu.Item
                          disabled={busy}
                          color={approved ? "red" : undefined}
                          leftSection={
                            approved ? (
                              <UserRoundMinus size={16} />
                            ) : (
                              <UserRoundCheck size={16} />
                            )
                          }
                          onClick={() =>
                            review(approved ? "suspend" : "restore", id, name)
                          }
                        >
                          {approved ? "ขอระงับสิทธิ์" : "ขอคืนสิทธิ์"}
                        </Menu.Item>
                      </Menu.Dropdown>
                    </Menu>
                  )}
                </Table.Td>
              )}
            </Table.Tr>
          );
        })}
      </Table.Tbody>
    </Table>
  );
}
