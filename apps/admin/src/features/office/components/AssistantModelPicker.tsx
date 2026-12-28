import { ActionIcon, Group, Popover, Select, Text } from "@mantine/core";
import { Check, ChevronDown, Info, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { pickerLabel } from "../lib/assistantModels";

export function AssistantModelPicker({
  allowed,
  localReason,
  model,
  disabled,
  change,
}: {
  allowed?: string[];
  localReason?: string;
  model: string;
  disabled: boolean;
  change: (id: string) => void;
}) {
  // The readonly Select input matches :focus-visible even after a mouse click.
  const [pointerFocus, setPointerFocus] = useState(false);
  const markPointer = () => setPointerFocus(true);

  if (!allowed?.length)
    return (
      <Group
        gap={6}
        wrap="nowrap"
        className="ask-local"
        title={localReason ?? "ยังไม่ได้เปิดใช้โมเดลภายนอกในระบบนี้"}
      >
        <LockKeyhole size={14} aria-hidden />
        <span>{pickerLabel("")}</span>
      </Group>
    );

  return (
    <>
      <Select
        variant="unstyled"
        classNames={{ root: "ask-model", dropdown: "ask-model-menu" }}
        data-pointer-focus={pointerFocus || undefined}
        onPointerDownCapture={markPointer}
        attributes={{ dropdown: { onPointerDownCapture: markPointer } }}
        onKeyDownCapture={() => setPointerFocus(false)}
        onBlur={() => setPointerFocus(false)}
        aria-label="โมเดลสำหรับคำถาม"
        value={model}
        searchValue={pickerLabel(model)}
        disabled={disabled}
        allowDeselect={false}
        onChange={(value) => change(value ?? "")}
        rightSection={<ChevronDown size={15} aria-hidden />}
        data={[...allowed, ""].map((id) => ({
          value: id,
          label: pickerLabel(id),
        }))}
        comboboxProps={{
          resetSelectionOnOptionHover: true,
          position: "top-start",
          width: "min(228px, calc(100vw - 20px))",
          offset: 8,
          zIndex: 1200,
          middlewares: { flip: true, shift: { padding: 8 }, size: false },
        }}
        maxDropdownHeight="min(264px, calc(100dvh - 90px))"
        renderOption={({ option, checked }) => (
          <span className="ask-model-choice">
            {!option.value && <LockKeyhole size={15} aria-hidden />}
            <span className="ask-model-label">{option.label}</span>
            {checked && <Check size={17} strokeWidth={2.5} aria-hidden />}
          </span>
        )}
      />
      <Popover
        width="min(275px, calc(100vw - 24px))"
        position="top"
        zIndex={1200}
        withArrow
      >
        <Popover.Target>
          <ActionIcon
            variant="subtle"
            type="button"
            size={34}
            aria-label="ข้อมูลที่อาจส่งให้ OpenRouter"
          >
            <Info size={16} />
          </ActionIcon>
        </Popover.Target>
        <Popover.Dropdown>
          <Text size="sm">
            OpenRouter อาจได้รับคำถาม ประวัติที่กรองแล้ว และยอดรวม
            มีค่าใช้จ่ายตามการใช้โมเดล เลือก “ค้นในระบบ” เพื่อเก็บข้อมูลไว้ใน C2T
          </Text>
        </Popover.Dropdown>
      </Popover>
    </>
  );
}
