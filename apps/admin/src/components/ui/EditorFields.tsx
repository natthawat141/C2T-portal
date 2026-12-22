import { NativeSelect, Text, Textarea, TextInput } from "@mantine/core";
import type { Meeting } from "@/api/cohortTypes";
import { dateInput } from "@/shared/dates";
import type { Editor } from "@/shared/editing";

export function EditorFields({
  editor,
  draft,
}: {
  editor: Editor;
  draft?: Meeting;
}) {
  if (editor === "cohort")
    return (
      <>
        <TextInput
          type="number"
          label="เลขรุ่น"
          name="number"
          min={1}
          max={999}
          required
        />
        <TextInput name="label" label="ชื่อรุ่น" maxLength={150} required />
      </>
    );
  if (editor === "member")
    return (
      <>
        <TextInput name="name" label="ชื่อที่ลงทะเบียน" maxLength={100} required />
        <TextInput name="contact" label="อีเมลหรือเบอร์โทร" required />
        <NativeSelect
          name="status"
          label="สิทธิ์เข้าใช้"
          data={[
            { value: "pending", label: "รออนุมัติ" },
            { value: "approved", label: "อนุมัติทันที" },
          ]}
        />
      </>
    );
  return (
    <>
      <TextInput
        label="ชื่อนัดหมาย"
        name="title"
        defaultValue={draft?.title}
        maxLength={150}
        required
      />
      <TextInput
        label="สถานที่"
        name="venue"
        defaultValue={draft?.venue}
        required
        maxLength={150}
      />
      <TextInput
        label="เริ่ม (เวลากรุงเทพฯ)"
        name="startsAt"
        defaultValue={draft ? dateInput(draft.startsAt) : undefined}
        type="datetime-local"
        required
      />
      <TextInput
        label="สิ้นสุด (เวลากรุงเทพฯ)"
        name="endsAt"
        defaultValue={draft ? dateInput(draft.endsAt) : undefined}
        type="datetime-local"
        required
      />
      <Textarea name="description" label="รายละเอียด" maxLength={2000} />
      <Text c="gray.7" size="sm">
        ระบบจะบันทึกเป็นฉบับร่าง ให้กดเผยแพร่เมื่อพร้อม
      </Text>
    </>
  );
}
