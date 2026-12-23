import { Select, type SelectProps } from "@mantine/core";

type Choice = string | { value: string; label: string; disabled?: boolean };
type Props = Omit<
  SelectProps,
  "onChange" | "data" | "value" | "defaultValue"
> & {
  data: readonly Choice[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
};

// Filters may deliberately select "". Only required fields treat it as a prompt.
export function AdminSelect({
  data,
  value,
  defaultValue,
  onChange,
  required,
  placeholder,
  ...props
}: Props) {
  const items = data.map((item) =>
    typeof item === "string" ? { value: item, label: item } : item,
  );
  const prompt = required ? items.find((item) => item.value === "") : undefined;
  const selected = (v: string | undefined) => (prompt && v === "" ? null : v);
  return (
    <Select
      {...props}
      data={prompt ? items.filter((item) => item.value !== "") : items}
      required={required}
      searchable={props.searchable ?? !!prompt}
      placeholder={placeholder ?? prompt?.label}
      allowDeselect={false}
      value={selected(value)}
      defaultValue={selected(
        defaultValue ?? items.find((item) => !item.disabled)?.value,
      )}
      onChange={(next) => onChange?.(next ?? "")}
    />
  );
}
