import {
  ActionIcon,
  Button,
  Group,
  Input,
  Popover,
  Select,
  Stack,
  type InputWrapperProps,
} from "@mantine/core";
import { DateInput, TimeGrid, TimeInput } from "@mantine/dates";
import { CalendarDays, Clock3, X } from "lucide-react";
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
  onPartialChange?: (partial: boolean) => void;
};

// The field transports a Bangkok wall clock. Its callers convert to UTC once.
function bangkok(hours = 0) {
  return new Date(Date.now() + (7 + hours) * 3600000)
    .toISOString()
    .slice(0, 16);
}
function within(value: string, min?: string, max?: string) {
  if (max?.length === 10 && value.includes("T")) max += "T23:59";
  return (!min || value >= min) && (!max || value <= max);
}

export function AdminDate({
  name,
  value,
  defaultValue = "",
  onChange,
  onPartialChange,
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
  const [open, setOpen] = useState(false);
  if (value !== external) set(parts(value ?? "", value));
  const complete = serialize(date, time, withTime);
  const label =
    aria ?? (typeof wrapper.label === "string" ? wrapper.label : "วันนัด");
  const first = min?.slice(0, 10);
  const last = max?.slice(0, 10);
  const start = min?.startsWith(date + "T") ? min.slice(11, 16) : undefined;
  const end = max?.startsWith(date + "T") ? max.slice(11, 16) : undefined;
  const change = (day: string, clock: string) => {
    const next = serialize(day, clock, withTime);
    set({
      date: day,
      time: clock,
      external: value === undefined ? undefined : next,
    });
    onPartialChange?.(withTime && !!day !== !!clock);
    onChange?.(next);
  };
  const pickDay = (day: string | null) => {
    const selected = day || "";
    const fits = selected && time && within(selected + "T" + time, min, max);
    change(selected, fits ? time : "");
  };
  const quickDays =
    withTime && !disabled
      ? ([
          ["วันนี้", bangkok().slice(0, 10)],
          ["พรุ่งนี้", bangkok(24).slice(0, 10)],
        ] as const)
      : [];
  return (
    <Input.Wrapper id={id} {...wrapper}>
      <Group gap={6} wrap="nowrap" align="flex-start">
        <DateInput
          disabled={disabled}
          id={id}
          flex="1 1 120px"
          miw={0}
          aria-label={aria}
          required={wrapper.required || (withTime && !!time)}
          locale="th"
          valueFormat="YYYY-MM-DD"
          placeholder={placeholder || "ปี-เดือน-วัน"}
          leftSection={<CalendarDays size={15} />}
          leftSectionWidth={28}
          leftSectionPointerEvents="none"
          value={date || null}
          onChange={pickDay}
          minDate={first}
          maxDate={last}
          allowDeselect
          clearable={!withTime && !wrapper.required}
          clearButtonProps={{ "aria-label": "ล้างวันที่" }}
        />
        {withTime && (
          <TimeInput
            disabled={disabled}
            flex="0 0 112px"
            aria-label={"เวลา · " + label}
            value={time}
            onChange={(e) => change(date, e.currentTarget.value)}
            minTime={start}
            maxTime={end}
            required={wrapper.required || !!date}
            rightSection={
              <Popover
                opened={open}
                onChange={setOpen}
                position="bottom-end"
                width={268}
                trapFocus
                returnFocus
              >
                <Popover.Target>
                  <ActionIcon
                    type="button"
                    variant="subtle"
                    disabled={disabled}
                    aria-label={"เลือกเวลา · " + label}
                    onClick={() => setOpen(!open)}
                  >
                    <Clock3 size={16} />
                  </ActionIcon>
                </Popover.Target>
                <Popover.Dropdown p="sm">
                  {open && (
                    <ClockChoices
                      time={time}
                      min={start}
                      max={end}
                      onPick={(clock) => {
                        change(date, clock);
                        setOpen(false);
                      }}
                    />
                  )}
                </Popover.Dropdown>
              </Popover>
            }
          />
        )}
      </Group>
      {withTime && !disabled && (
        <Group gap={2} mt={4}>
          {quickDays.map(([text, day]) => (
            <Button
              key={text}
              type="button"
              size="compact-xs"
              variant={date === day ? "light" : "subtle"}
              disabled={!within(day, first, last)}
              onClick={() => pickDay(day)}
            >
              {text}
            </Button>
          ))}
          <Button
            type="button"
            size="compact-xs"
            variant="subtle"
            disabled={!within(bangkok(1), min, max)}
            onClick={() => {
              const later = parts(bangkok(1));
              change(later.date, later.time);
            }}
          >
            อีก 1 ชม.
          </Button>
          {(date || time) && (
            <Button
              type="button"
              size="compact-xs"
              variant="subtle"
              c="dimmed"
              leftSection={<X size={13} />}
              aria-label={"ล้างวันและเวลา · " + label}
              onClick={() => change("", "")}
            >
              ล้าง
            </Button>
          )}
        </Group>
      )}
      {name && (
        <input type="hidden" name={name} value={complete} disabled={disabled} />
      )}
    </Input.Wrapper>
  );
}

const hours = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const minutes = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);
const choices = [
  "08:00",
  "09:00",
  "10:00",
  "11:00",
  "13:00",
  "14:00",
  "15:00",
  "17:00",
];

// Mount the exact-minute controls only while the clock is open.
function ClockChoices({
  time,
  min,
  max,
  onPick,
}: {
  time: string;
  min?: string;
  max?: string;
  onPick: (value: string) => void;
}) {
  const [hour, setHour] = useState(time.slice(0, 2));
  const [minute, setMinute] = useState(time.slice(3, 5));
  const picked = hour + ":" + minute;
  const options = {
    allowDeselect: false,
    maxDropdownHeight: 156,
    flex: 1,
    miw: 0,
    placeholder: "—",
    comboboxProps: { withinPortal: false },
  };
  return (
    <Stack gap="xs">
      <strong>เลือกเวลาไทย</strong>
      <TimeGrid
        data={choices}
        minTime={min}
        maxTime={max}
        value={time || null}
        simpleGridProps={{ cols: 4, spacing: 4 }}
        onChange={(v) => v && onPick(v)}
      />
      <Group gap="xs" wrap="nowrap">
        <Select
          {...options}
          label="ชั่วโมง"
          value={hour || null}
          onChange={(v) => setHour(v || "")}
          data={hours.map((value) => ({
            value,
            label: value,
            disabled: !within(value, min?.slice(0, 2), max?.slice(0, 2)),
          }))}
        />
        <Select
          {...options}
          label="นาที"
          value={minute || null}
          onChange={(v) => setMinute(v || "")}
          data={minutes.map((value) => ({
            value,
            label: value,
            disabled: !!hour && !within(hour + ":" + value, min, max),
          }))}
        />
      </Group>
      <Button
        type="button"
        size="xs"
        disabled={!hour || !minute || !within(picked, min, max)}
        onClick={() => onPick(picked)}
      >
        ใช้เวลานี้
      </Button>
    </Stack>
  );
}
function parts(text: string, external?: string) {
  return { date: text.slice(0, 10), time: text.slice(11, 16), external };
}
function serialize(date: string, time: string, withTime: boolean) {
  return withTime ? (date && time ? date + "T" + time : "") : date;
}
