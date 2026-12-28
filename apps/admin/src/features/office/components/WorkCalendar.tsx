import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Month } from "@mantine/dates";
import { UnstyledButton } from "@mantine/core";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
} from "lucide-react";
import dayjs from "dayjs";
import { day, time, useOffice } from "../lib/context";
import {
  calendarEntries,
  calendarLabels,
  workDate,
  type CalendarKind,
} from "../lib/workCalendar";
import { Button, IconButton } from "./Controls";
import "./work-calendar.css";

const kinds = Object.keys(calendarLabels) as CalendarKind[];
const moves: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
const shortList = 3;

export function WorkCalendar() {
  const { d, go } = useOffice();
  const today = workDate(d.now);
  const [date, setDate] = useState<string>();
  const selected = date ?? today;
  const current = dayjs(selected).locale("th");
  const [fullMonth, setFullMonth] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const table = useRef<HTMLTableElement>(null);
  const refocus = useRef(false);
  const entries = useMemo(() => calendarEntries(d), [d]);
  const onDate = (value: string) =>
    entries.filter((e) => e.first <= value && value <= e.last);
  const agenda = onDate(selected);
  const next = entries.find((e) => e.first > selected);
  const month = current.format("MMMM YYYY");
  function pick(value: string) {
    setDate(value === today ? undefined : value);
    setShowAll(false);
  }
  useLayoutEffect(() => {
    if (refocus.current)
      table.current
        ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus();
    refocus.current = false;
  }, [selected]);

  function arrows(unit: "month" | "week") {
    const label = unit === "month" ? "เดือน" : "สัปดาห์";
    return (
      <div className={"work-calendar-" + unit}>
        <IconButton
          title={label + "ก่อนหน้า"}
          icon={ChevronLeft}
          onClick={() => pick(current.subtract(1, unit).format("YYYY-MM-DD"))}
        />
        <IconButton
          title={label + "ถัดไป"}
          icon={ChevronRight}
          onClick={() => pick(current.add(1, unit).format("YYYY-MM-DD"))}
        />
      </div>
    );
  }
  return (
    <section
      aria-label="ปฏิทินงานและกิจกรรม"
      className={"work-calendar" + (fullMonth ? "" : " is-week")}
    >
      <div className="work-calendar-header">
        <strong>{month}</strong>
        <UnstyledButton
          className="work-calendar-toggle"
          aria-expanded={fullMonth}
          aria-label={fullMonth ? "ดูสัปดาห์" : "ดูทั้งเดือน"}
          onClick={() => setFullMonth(!fullMonth)}
        >
          {month}
          {fullMonth ? (
            <ChevronUp size={16} aria-hidden />
          ) : (
            <ChevronDown size={16} aria-hidden />
          )}
        </UnstyledButton>
        <Button kind="quiet" aria-label="กลับมาวันนี้" onClick={() => pick(today)}>
          วันนี้
        </Button>
        {arrows("month")}
        {arrows("week")}
      </div>
      <Month
        ref={table}
        month={selected}
        locale="th"
        firstDayOfWeek={1}
        fullWidth
        withCellSpacing={false}
        aria-label={month}
        getDayAriaLabel={(value) => {
          const items = onDate(value);
          const counts = kinds.map((k) => {
            const count = items.filter((e) => e.kind === k).length;
            return count ? calendarLabels[k] + " " + count : "";
          });
          return [dayjs(value).locale("th").format("D MMMM YYYY"), ...counts]
            .filter(Boolean)
            .join(" · ");
        }}
        getDayProps={(value) => ({
          selected: value === selected,
          "aria-pressed": value === selected,
          "aria-current": value === today ? "date" : undefined,
          "data-calendar-date": value,
          onClick: () => pick(value),
          onKeyDown: (event) => {
            if (!moves[event.key]) return;
            event.preventDefault();
            refocus.current = true;
            pick(
              dayjs(value).add(moves[event.key], "day").format("YYYY-MM-DD"),
            );
          },
        })}
        renderDay={(value) => {
          const items = onDate(value);
          return (
            <>
              {Number(value.slice(-2))}
              <span aria-hidden className="work-calendar-dots">
                {kinds.map(
                  (k) =>
                    items.some((e) => e.kind === k) && (
                      <i key={k} data-kind={k} />
                    ),
                )}
              </span>
            </>
          );
        }}
      />
      <div className="work-calendar-legend">
        {kinds.map((k) => (
          <span key={k}>
            <i data-kind={k} aria-hidden />
            {calendarLabels[k]}
          </span>
        ))}
      </div>
      <div className="work-calendar-agenda" aria-live="polite">
        <div className="work-calendar-day">
          <strong>
            {selected === today ? "วันนี้ · " : ""}
            {current.format("dddd D MMM")}
          </strong>
          {agenda.length > 0 && <span>{agenda.length} รายการ</span>}
        </div>
        {!agenda.length && (
          <div className="work-calendar-empty">
            <span>
              {selected === today ? "ไม่มีรายการในวันนี้" : "ไม่มีรายการในวันที่เลือก"}
            </span>
            {next && (
              <UnstyledButton
                className="work-calendar-jump"
                onClick={() => pick(next.first)}
              >
                <span>
                  ถัดไป · {day(next.starts)} {time(next.starts)} น. ·{" "}
                  {calendarLabels[next.kind]}
                  <strong>
                    {next.draft && "ร่าง · "}
                    {next.title}
                  </strong>
                </span>
                <ChevronRight size={15} aria-hidden />
              </UnstyledButton>
            )}
          </div>
        )}
        {agenda.slice(0, showAll ? undefined : shortList).map((item) => (
          <UnstyledButton
            key={item.to.view + ":" + (item.to.id ?? item.to.event)}
            className="work-calendar-entry"
            data-kind={item.kind}
            data-id={item.to.id ?? item.to.event}
            onClick={() => go(item.to)}
          >
            <span>
              <span className="work-calendar-time" data-overdue={item.overdue}>
                {item.overdue ? "เกินกำหนด" : calendarLabels[item.kind]} ·{" "}
                {item.ends &&
                  item.first !== workDate(item.ends) &&
                  day(item.starts) + " "}
                {time(item.starts)}
                {item.ends &&
                  "–" +
                    (item.first !== workDate(item.ends)
                      ? day(item.ends) + " "
                      : "") +
                    time(item.ends)}{" "}
                น.
              </span>
              <strong>{item.title}</strong>
              {item.detail && <small>{item.detail}</small>}
            </span>
            <ChevronRight size={15} aria-hidden />
          </UnstyledButton>
        ))}
        {agenda.length > shortList && (
          <Button
            kind="quiet"
            aria-expanded={showAll}
            onClick={() => setShowAll(!showAll)}
          >
            {showAll
              ? "ย่อรายการ"
              : "ดูอีก " + (agenda.length - shortList) + " รายการ"}
          </Button>
        )}
      </div>
    </section>
  );
}
