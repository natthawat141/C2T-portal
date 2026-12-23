import { Group, Input, type InputWrapperProps } from "@mantine/core";
import { DateInput, TimeInput } from "@mantine/dates";
import { useId, useState } from "react";

type Props = Pick<
  InputWrapperProps,
  "label" | "description" | "required" | "size" | "error"
> & {
  "aria-label"?: string;
  disabled?: boolean;
  name?: string;
  placeholder?: string;
  withTime?: boolean;
  value?: string;
  defaultValue?: string;
  min?: string;
  max?: string;
  onChange?: (value: string) => void;
};

// Keep the local wall clock that the API expects, including while typing one half of a date.
export function AdminDate({
  name,
  value,
  defaultValue = "",
  onChange,
  withTime = false,
  min,
  max,
  disabled,
  placeholder,
  "aria-label": aria,
  ...wrapper
}: Props) {
  const id = useId();
  const [{ date, time, external }, set] = useState(() =>
    parts(value ?? defaultValue, value),
  );
  if (value !== external) set(parts(value ?? "", value));
  const complete = serialize(date, time, withTime);
  const label =
    aria ?? (typeof wrapper.label === "string" ? wrapper.label : "วันนัด");
  const change = (day: string, clock: string) => {
    const next = serialize(day, clock, withTime);
    set({
      date: day,
      time: clock,
      external: value === undefined ? undefined : next,
    });
    onChange?.(next);
  };
  const common = { disabled };
  return (
    <Input.Wrapper id={id} {...wrapper}>
      <Group gap={6} wrap="nowrap" align="flex-start">
        <DateInput
          {...common}
          id={id}
          flex="1 1 120px"
          miw={0}
          aria-label={aria}
          required={wrapper.required || (withTime && !!time)}
          locale="th"
          valueFormat="YYYY-MM-DD"
          placeholder={placeholder || "ปี-เดือน-วัน"}
          value={date || null}
          onChange={(day) => change(day || "", day ? time : "")}
          minDate={min?.slice(0, 10)}
          maxDate={max?.slice(0, 10)}
          allowDeselect
          clearable={!wrapper.required}
          clearButtonProps={{ "aria-label": "ล้างวันที่" }}
        />
        {withTime && (
          <TimeInput
            {...common}
            flex="0 0 105px"
            aria-label={"เวลา · " + label}
            value={time}
            onChange={(e) => change(date, e.currentTarget.value)}
            minTime={
              min?.startsWith(date + "T") ? min.slice(11, 16) : undefined
            }
            maxTime={
              max?.startsWith(date + "T") ? max.slice(11, 16) : undefined
            }
            required={wrapper.required || !!date}
          />
        )}
      </Group>
      {name && (
        <input type="hidden" name={name} value={complete} disabled={disabled} />
      )}
    </Input.Wrapper>
  );
}
function parts(text: string, external?: string) {
  return { date: text.slice(0, 10), time: text.slice(11, 16), external };
}
function serialize(date: string, time: string, withTime: boolean) {
  return withTime ? (date && time ? date + "T" + time : "") : date;
}
