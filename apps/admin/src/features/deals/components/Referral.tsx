import { useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Select,
  Modal,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { Send } from "lucide-react";
import { PortalApiError } from "@c2t/api-client";
import type { Detail, Person as Member } from "@/api/cohortTypes";
import { message } from "@/api/staffApi";
import { dates } from "@/shared/dates";
import { useSave } from "@/hooks/useSave";

export function Referral({ data, member }: { data: Detail; member: Member }) {
  const [open, setOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const save = useSave(data, () => setOpen(false));
  const referrals = (data.referrals ?? []).filter(
    (r) => r.enrollmentId === member.id,
  );
  const duplicate =
    save.error instanceof PortalApiError && save.error.code === "DEAL_EXISTS"
      ? save.error.message
      : "";
  const stages: Record<string, string> = {
    new: "รอติดต่อ",
    contacted: "ติดต่อแล้ว",
    negotiating: "กำลังเจรจา",
    won: "ปิดดีลสำเร็จ",
    lost: "ยุติดีล",
  };
  return (
    <>
      {referrals.map((r) => (
        <Text size="sm" style={{ overflowWrap: "anywhere" }} key={r.id}>
          เรื่อง {r.id} · {stages[r.stage] ?? r.stage} · {r.owner ?? "ยังไม่มีผู้ดูแล"}
          {r.nextAt && " · ติดตาม " + dates.format(new Date(r.nextAt))}
        </Text>
      ))}
      {notice && (
        <Alert color="orange" onClose={() => setNotice("")} withCloseButton>
          {notice}
        </Alert>
      )}
      <Button
        variant="light"
        size="sm"
        leftSection={<Send size={15} />}
        onClick={() => {
          save.reset();
          setOpen(true);
        }}
      >
        {referrals.length ? "ส่งเรื่องใหม่ให้ BD" : "ส่งต่อ BD"}
      </Button>
      <Modal
        title="ส่งต่อให้ทีม BD"
        opened={open}
        onClose={() => !save.isPending && setOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const input = new FormData(e.currentTarget);
            save.mutate({
              path: "deals",
              body: {
                enrollmentId: member.id,
                topic: input.get("topic"),
                agreed: input.has("agreed"),
                agreedVia: input.get("agreedVia"),
              },
            });
          }}
        >
          <Stack>
            <Text>
              {member.name} · {member.contact}
            </Text>
            <TextInput
              name="topic"
              required
              minLength={3}
              maxLength={200}
              label="หัวข้อที่ต้องการให้ BD ติดต่อ"
            />
            <Select
              required
              label="ช่องทางที่สมาชิกอนุญาต"
              name="agreedVia"
              placeholder="เลือกช่องทาง"
              allowDeselect={false}
              data={[
                { value: "call", label: "โทรศัพท์" },
                { value: "chat", label: "แชต" },
                { value: "in_person", label: "พบสมาชิก" },
                { value: "email", label: "อีเมล" },
              ]}
            />
            <Checkbox
              name="agreed"
              required
              label="ผู้เรียนตกลงให้ส่งชื่อ ช่องทางติดต่อ และหัวข้อนี้ให้ทีม BD ในรุ่นแล้ว"
            />
            {save.error &&
              (save.error instanceof PortalApiError &&
              save.error.status === 409 ? (
                <Alert color="orange">
                  {duplicate
                    ? "ส่งเรื่องนี้แล้ว เลขอ้างอิง " + duplicate
                    : "รายการนี้เปลี่ยนสถานะแล้ว กรุณาตรวจรายการล่าสุด"}{" "}
                  <Button
                    variant="subtle"
                    onClick={() => {
                      setOpen(false);
                      setNotice(
                        duplicate
                          ? "ติดตามเรื่องเดิม " + duplicate
                          : "กรุณาตรวจสถานะเรื่องที่ส่งแล้วก่อนส่งอีกครั้ง",
                      );
                    }}
                  >
                    ปิดและตรวจรายการ
                  </Button>
                </Alert>
              ) : (
                <Alert color="red">{message(save.error)}</Alert>
              ))}
            <Button type="submit" loading={save.isPending}>
              ยืนยันส่งต่อ
            </Button>
          </Stack>
        </form>
      </Modal>
    </>
  );
}
