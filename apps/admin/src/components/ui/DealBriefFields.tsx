import {
  Accordion,
  Group,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import type { DealBrief } from "@c2t/types/office";
import { AdminSelect } from "./AdminSelect";

const fields = [
  ["company", "บริษัท", 150],
  ["industry", "อุตสาหกรรม", 100],
  ["location", "พื้นที่เป้าหมาย", 150],
  ["timeframe", "ช่วงเวลาดำเนินการ", 120],
  ["decisionMaker", "ผู้ตัดสินใจ", 150],
] as const;
const opportunity = ["ลงทุน", "ซื้อขาย", "จัดตั้งบริษัท", "ที่ปรึกษา", "หาพันธมิตร", "อื่น ๆ"];
const currencies = ["THB", "CNY", "USD", "EUR", "JPY", "HKD", "SGD"];

export function DealBriefFields({
  value: v,
  onChange,
}: {
  value: DealBrief;
  onChange: (value: DealBrief) => void;
}) {
  return (
    <Accordion
      variant="contained"
      defaultValue={v.budget && !v.currency ? "brief" : null}
    >
      <Accordion.Item value="brief">
        <Accordion.Control>รายละเอียดโอกาสธุรกิจ</Accordion.Control>
        <Accordion.Panel>
          <Stack gap="xs">
            <Text size="xs" c="dimmed">
              เฉพาะผู้ดูแลดีลและผู้ดูแลระบบที่มีสิทธิ์ กรอกเฉพาะข้อมูลที่สมาชิกอนุญาต
            </Text>
            <AdminSelect
              label="ประเภทโอกาส"
              value={v.opportunity ?? ""}
              data={[{ label: "ยังไม่ระบุ", value: "" }, ...opportunity]}
              onChange={(opportunity) => onChange({ ...v, opportunity })}
            />
            {fields.map(([key, label, max]) => (
              <TextInput
                key={key}
                label={label}
                value={v[key] ?? ""}
                maxLength={max}
                onChange={(e) =>
                  onChange({ ...v, [key]: e.currentTarget.value })
                }
              />
            ))}
            <Group grow align="start">
              <TextInput
                label="งบประมาณ"
                inputMode="numeric"
                maxLength={12}
                value={v.budget ?? ""}
                onChange={(e) => {
                  const budget = e.currentTarget.value;
                  if (/^\d*$/.test(budget))
                    onChange({
                      ...v,
                      budget,
                      currency: budget ? v.currency : "",
                    });
                }}
              />
              <AdminSelect
                disabled={!v.budget}
                required={!!v.budget}
                label="สกุลเงิน"
                value={v.currency ?? ""}
                data={[{ value: "", label: "เลือกสกุลเงิน" }, ...currencies]}
                onChange={(currency) => onChange({ ...v, currency })}
              />
            </Group>
            <Textarea
              label="ความต้องการและข้อจำกัด"
              maxLength={900}
              value={v.requirement ?? ""}
              onChange={(e) =>
                onChange({ ...v, requirement: e.currentTarget.value })
              }
            />
          </Stack>
        </Accordion.Panel>
      </Accordion.Item>
    </Accordion>
  );
}

export function BriefSummary({ value: v }: { value?: DealBrief }) {
  if (!v || !Object.values(v).some(Boolean)) return null;
  return (
    <Stack gap={4}>
      <Text fw={600}>รายละเอียดโอกาสธุรกิจ</Text>
      {v.opportunity && <Text size="sm">ประเภท · {v.opportunity}</Text>}
      {fields.map(
        ([key, label]) =>
          v[key] && (
            <Text key={key} size="sm">
              {label} · {v[key]}
            </Text>
          ),
      )}
      {v.budget && (
        <Text size="sm">
          งบประมาณ · {Number(v.budget).toLocaleString("th-TH")} {v.currency}
        </Text>
      )}
      {v.requirement && <Text size="sm">ความต้องการ · {v.requirement}</Text>}
    </Stack>
  );
}
