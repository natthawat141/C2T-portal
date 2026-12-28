import { ActionIcon, Group, Popover, Select, Text } from "@mantine/core";
import {
  AlignLeft,
  Check,
  ChevronDown,
  Cloud,
  Info,
  ListChecks,
  LockKeyhole,
  MessagesSquare,
} from "lucide-react";
import { modelName, modelExample } from "../lib/assistantModels";

const icons = {
  anthropic: AlignLeft,
  openai: MessagesSquare,
  google: ListChecks,
};

function ModelIcon({ id }: { id: string }) {
  const vendor = id.split("/")[0]!;
  const Icon = !id
    ? LockKeyhole
    : Object.hasOwn(icons, vendor)
      ? icons[vendor as keyof typeof icons]
      : Cloud;
  return <Icon size={17} aria-hidden />;
}

export function AssistantModelPicker({
  allowed,
  network,
  model,
  disabled,
  change,
}: {
  allowed?: string[];
  network: boolean;
  model: string;
  disabled: boolean;
  change: (id: string) => void;
}) {
  if (!allowed?.length)
    return (
      <Group
        gap={6}
        wrap="nowrap"
        className="ask-local"
        title={
          network
            ? "หน้าเครือข่ายใช้ข้อมูลในระบบเท่านั้น"
            : "ยังไม่ได้เปิดใช้โมเดลภายนอกในระบบนี้"
        }
      >
        <LockKeyhole size={14} aria-hidden />
        <span>{modelName("")}</span>
      </Group>
    );

  return (
    <>
      <Select
        variant="unstyled"
        classNames={{ root: "ask-model", dropdown: "ask-model-menu" }}
        aria-label="โมเดลสำหรับคำถาม"
        value={model}
        searchValue={modelName(model)}
        disabled={disabled}
        allowDeselect={false}
        onChange={(value) => change(value ?? "")}
        leftSection={
          model ? (
            <Cloud size={16} aria-hidden />
          ) : (
            <LockKeyhole size={15} aria-hidden />
          )
        }
        leftSectionPointerEvents="none"
        rightSection={<ChevronDown size={15} aria-hidden />}
        data={[
          {
            group: "ผ่าน OpenRouter · มีค่าใช้จ่ายตามการใช้งาน",
            items: allowed.map((id) => ({ value: id, label: modelName(id) })),
          },
          { value: "", label: modelName("") },
        ]}
        comboboxProps={{
          position: "bottom-start",
          width: "min(332px, calc(100vw - 20px))",
          offset: 6,
          zIndex: 1200,
          middlewares: { flip: true, shift: { padding: 8 }, size: false },
        }}
        maxDropdownHeight="min(340px, calc(100dvh - 90px))"
        renderOption={({ option, checked }) => (
          <span className="ask-model-choice">
            <ModelIcon id={option.value} />
            <span>
              <span className="ask-model-label">{option.label}</span>
              <span className="ask-model-example">
                {modelExample(option.value)}
              </span>
            </span>
            {checked && <Check size={17} strokeWidth={2.5} aria-hidden />}
          </span>
        )}
      />
      <Popover width={258} position="bottom" zIndex={1200} withArrow>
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
            OpenRouter อาจได้รับคำถาม ประวัติที่ผ่านการกรอง และยอดรวม
            เมื่อเลือกโมเดลภายนอก เลือก “ค้นในระบบเท่านั้น” เมื่อต้องใช้ข้อมูลติดต่อหรือบันทึกภายใน
          </Text>
        </Popover.Dropdown>
      </Popover>
    </>
  );
}
