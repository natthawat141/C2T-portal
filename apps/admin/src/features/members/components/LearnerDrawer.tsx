import type { ReactNode } from "react";
import {
  Badge,
  Button,
  Drawer,
  Group,
  Stack,
  Text,
  Anchor as MantineAnchor,
} from "@mantine/core";

import { useQuery } from "@tanstack/react-query";
import type { Detail } from "@/api/cohortTypes";
import { dates } from "@/shared/dates";
import { useRecord } from "@/hooks/useRecord";
import { Referral } from "@/features/deals/public";
import { getClassroom } from "@/features/classroom/public";

type Learner = Detail["members"][number];
function Facts({ children }: { children: ReactNode }) {
  return <div className="wb-facts">{children}</div>;
}
const status = { approved: "อนุมัติแล้ว", pending: "รออนุมัติ", suspended: "ระงับแล้ว" };
const callOutcome = {
  confirmed: "ยืนยันมาเรียน",
  unavailable: "มาไม่ได้",
  retry: "โทรซ้ำ",
};
const attendance = {
  present: "มาเรียน",
  late: "มาสาย",
  excused: "ลา",
  absent: "ขาด",
};
function LearnerDetail({ data, person }: { data: Detail; person: Learner }) {
  const canSee = data.roles.some((r) => ["D", "L", "P"].includes(r));
  const query = useQuery({
    queryKey: ["classroom", data.id],
    queryFn: ({ signal }) => getClassroom(data.id, signal),
    enabled: canSee,
    gcTime: 0,
  });
  const classroom = canSee ? query.data : undefined;
  const group = classroom?.groups.find(
    (g) =>
      g.id ===
      classroom.placements.find((p) => p.enrollmentId === person.id)?.groupId,
  );
  const owner = data.rmOptions.find((r) => r.id === person.rmGrantId);
  return (
    <Stack gap="md">
      <Text fw={650} size="xl">
        {person.name}
      </Text>
      <Facts>
        <div>
          สถานะ <b>{status[person.status]}</b>
        </div>
        <div>
          รหัสผู้เรียน <b>{person.studentId ?? "ยังไม่ออกเลข"}</b>
        </div>
        {person.contact && (
          <div>
            ติดต่อ
            <MantineAnchor
              className="staff-contact"
              href={
                (person.contact.includes("@") ? "mailto:" : "tel:") +
                person.contact
              }
            >
              {person.contact}
            </MantineAnchor>
          </div>
        )}
        {person.team && (
          <div>
            ผู้ดูแล<b>{owner?.administrator.contact ?? "ยังไม่มีผู้ดูแล"}</b>
          </div>
        )}
        {classroom && (
          <div>
            กลุ่มผู้เรียน<b>{group?.name ?? "ยังไม่จัดกลุ่ม"}</b>
          </div>
        )}
      </Facts>
      {canSee && query.isError && (
        <Button onClick={() => void query.refetch()} variant="light">
          โหลดข้อมูลกลุ่มและการเข้าเรียนอีกครั้ง
        </Button>
      )}
      {person.canContact && <Referral data={data} member={person} />}
      {person.status === "approved" && (
        <>
          <Text fw={600}>ประวัติรายคาบ</Text>
          {data.sessions.filter((s) => s.publishedAt).length === 0 && (
            <Text size="sm">ยังไม่มีคาบที่เผยแพร่</Text>
          )}
          {data.sessions
            .filter((s) => s.publishedAt)
            .map((s) => {
              const roll = classroom?.attendance.find(
                (a) => a.enrollmentId === person.id && a.sessionId === s.id,
              );
              const call = data.calls.find(
                (c) => c.enrollmentId === person.id && c.sessionId === s.id,
              );
              const score = data.marks.find(
                (m) => m.enrollmentId === person.id && m.sessionId === s.id,
              );
              return (
                <div key={s.id} className="wb-log">
                  <Text fw={550} size="sm">
                    {s.title}
                  </Text>
                  <Text size="sm" c="dimmed">
                    {dates.format(new Date(s.startsAt))}
                  </Text>
                  <Group gap={5} mt={6}>
                    {classroom && (
                      <Badge variant="light" color={roll ? "teal" : "gray"}>
                        {roll ? attendance[roll.status] : "ยังไม่เช็กชื่อ"}
                      </Badge>
                    )}
                    {call && (
                      <Badge variant="light">
                        {callOutcome[call.outcome]}{" "}
                        {call.nextAt && dates.format(new Date(call.nextAt))}
                      </Badge>
                    )}
                    {score && (
                      <Badge variant="light" color="violet">
                        {score.published ? "ประกาศแล้ว" : "ร่าง"} {score.points}
                        /100
                      </Badge>
                    )}
                  </Group>
                </div>
              );
            })}
        </>
      )}
    </Stack>
  );
}
export function LearnerDrawer({ data }: { data: Detail }) {
  const [id, select] = useRecord();
  const person = data.members.find((m) => m.id === id);
  return (
    <Drawer title="ข้อมูลผู้เรียน" opened={!!id} onClose={() => select()}>
      {person ? (
        <LearnerDetail key={person.id} data={data} person={person} />
      ) : (
        <Text>ไม่พบผู้เรียนในขอบเขตงานของคุณ</Text>
      )}
    </Drawer>
  );
}
