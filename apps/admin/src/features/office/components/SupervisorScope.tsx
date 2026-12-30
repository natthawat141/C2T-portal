import { SegmentedControl } from "@mantine/core";

export function SupervisorScope({
  value,
  change,
}: {
  value: string;
  change: (role: string) => void;
}) {
  return (
    <SegmentedControl
      aria-label="ขอบเขตหัวหน้า RM"
      data={[
        { value: "H", label: "เฉพาะทีม" },
        { value: "L", label: "ทั้งรุ่น" },
      ]}
      value={value}
      onChange={change}
    />
  );
}
