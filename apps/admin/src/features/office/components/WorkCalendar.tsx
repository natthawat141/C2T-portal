import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { RmFollowUpGroup } from "@c2t/types/office-work";
import { Month } from "@mantine/dates";
import { UnstyledButton, VisuallyHidden } from "@mantine/core";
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
import { CalendarJump, type Jump } from "./CalendarJump";
import "./work-calendar.css";

const kinds = Object.keys(calendarLabels) as CalendarKind[];
const moves: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -7,
  ArrowDown: 7,
};
const shortList = 3;

function keyboardDate(value: string, key: string) {
  const date = dayjs(value);
  if (moves[key]) return date.add(moves[key], "day");
  if (key === "PageUp" || key === "PageDown")
    return date.add(key === "PageUp" ? -1 : 1, "month");
  // The work week starts on Monday, including when it spans two months.
  if (key === "Home" || key === "End") {
    const weekday = (date.day() + 6) % 7;
    return date.add((key === "Home" ? 0 : 6) - weekday, "day");
  }
}

export function WorkCalendar({ followUps }: { followUps: RmFollowUpGroup[] }) {
  const { d, go } = useOffice();
  const today = workDate(d.now);
  const [date, setDate] = useState<string>();
  const selected = date ?? today;
  const current = dayjs(selected).locale("th");
  const [fullMonth, setFullMonth] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const [jump, setJump] = useState<Jump>();
  const table = useRef<HTMLTableElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const refocus = useRef(false);
  const entries = useMemo(() => calendarEntries(d, followUps), [d, followUps]);
  const onDate = (value: string) =>
    entries.filter((e) => e.first <= value && value <= e.last);
  const agenda = onDate(selected);
  const next = entries.find((e) => e.first > selected);
  const month = current.format("MMMM YYYY");
  const year = jump?.year ?? current.year();
  const yearLabel =
    jump?.view === "years" ? year - 5 + "–" + (year + 6) : String(year);

  function pick(value: string, focus = false) {
    refocus.current = (focus && selected !== value) || !!jump;
    setJump(undefined);
    setDate(value === today ? undefined : value);
    setShowAll(false);
  }
  useLayoutEffect(() => {
    if (refocus.current)
      table.current
        ?.querySelector<HTMLButtonElement>('[aria-pressed="true"]')
        ?.focus();
    refocus.current = false;
  }, [selected, jump]);

  function periodButton(direction: 1 | -1) {
    const suffix = direction === 1 ? "ถัดไป" : "ก่อนหน้า";
    const icon = direction === 1 ? ChevronRight : ChevronLeft;
    if (jump) {
      const years = jump.view === "years";
      return (
        <IconButton
          title={(years ? "ช่วงปี" : "ปี") + suffix}
          icon={icon}
          onClick={() =>
            setJump({ ...jump, year: year + direction * (years ? 12 : 1) })
          }
        />
      );
    }
    return (
      <>
        <IconButton
          className="iconbtn work-calendar-month"
          title={"เดือน" + suffix}
          icon={icon}
          onClick={() =>
            pick(current.add(direction, "month").format("YYYY-MM-DD"))
          }
        />
        <IconButton
          className="iconbtn work-calendar-week"
          title={"สัปดาห์" + suffix}
          icon={icon}
          onClick={() =>
            pick(current.add(direction, "week").format("YYYY-MM-DD"))
          }
        />
      </>
    );
  }

  function jumpButton(view: Jump["view"], label: string) {
    const open = jump?.view === view;
    const title = view === "months" ? "เลือกเดือน" : "เลือกปี";
    return (
      <UnstyledButton
        aria-label={title}
        aria-description={label}
        aria-expanded={open}
        title={title}
        onClick={(event) => {
          opener.current = event.currentTarget;
          setJump(open ? undefined : { view, year });
        }}
      >
        {label}
      </UnstyledButton>
    );
  }

  return (
    <section
      aria-label="ปฏิทินงานและกิจกรรม"
      className={"work-calendar" + (fullMonth ? "" : " is-week")}
      onKeyDown={(event) => {
        if (jump && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setJump(undefined);
          opener.current?.focus();
        }
      }}
    >
      <div className="work-calendar-panel">
        <div className="work-calendar-header">
          {periodButton(-1)}
          <div className="work-calendar-period">
            {jumpButton("months", current.format("MMMM"))}
            <span aria-hidden />
            {jumpButton("years", yearLabel)}
          </div>
          {periodButton(1)}
        </div>
        <VisuallyHidden aria-live="polite" aria-atomic="true">
          {jump ? yearLabel : month}
        </VisuallyHidden>
        {jump ? (
          <CalendarJump
            current={current}
            jump={jump}
            onYear={(year) => setJump({ view: "months", year })}
            onMonth={(target) => {
              setFullMonth(true);
              pick(
                target
                  .date(Math.min(current.date(), target.daysInMonth()))
                  .format("YYYY-MM-DD"),
              );
            }}
          />
        ) : (
          <Month
            key={month}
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
              return [
                dayjs(value).locale("th").format("D MMMM YYYY"),
                ...counts,
              ]
                .filter(Boolean)
                .join(" · ");
            }}
            getDayProps={(value) => ({
              selected: value === selected,
              "aria-pressed": value === selected,
              "aria-current": value === today ? "date" : undefined,
              "data-calendar-date": value,
              onClick: () => pick(value, true),
              onKeyDown: (event) => {
                const target = keyboardDate(value, event.key);
                if (!target) return;
                event.preventDefault();
                pick(target.format("YYYY-MM-DD"), true);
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
        )}
        {!jump && (
          <div className="work-calendar-footer">
            <div className="work-calendar-legend">
              {kinds.map((k) => (
                <span key={k}>
                  <i data-kind={k} aria-hidden />
                  {calendarLabels[k]}
                </span>
              ))}
            </div>
            <UnstyledButton
              className="work-calendar-toggle"
              aria-expanded={fullMonth}
              onClick={() => setFullMonth(!fullMonth)}
            >
              {fullMonth ? "ดูสัปดาห์" : "ดูทั้งเดือน"}
              {fullMonth ? (
                <ChevronUp size={14} aria-hidden />
              ) : (
                <ChevronDown size={14} aria-hidden />
              )}
            </UnstyledButton>
          </div>
        )}
      </div>
      <div className="work-calendar-agenda" aria-live="polite">
        <div className="work-calendar-day">
          <strong>
            {selected === today ? "วันนี้ · " : ""}
            {current.format("dddd D MMM")}
          </strong>
          {agenda.length > 0 && <span>{agenda.length} รายการ</span>}
          {selected !== today && (
            <Button
              kind="quiet"
              aria-label="กลับมาวันนี้"
              onClick={() => pick(today, true)}
            >
              วันนี้
            </Button>
          )}
        </div>
        {!agenda.length && (
          <div className="work-calendar-empty">
            <span>
              {selected === today ? "ไม่มีรายการในวันนี้" : "ไม่มีรายการในวันที่เลือก"}
            </span>
            {next && (
              <UnstyledButton
                className="work-calendar-jump"
                onClick={() => pick(next.first, true)}
              >
                <span>
                  ถัดไป · {day(next.starts)} {time(next.starts)} น. ·{" "}
                  {next.to.view === "queue"
                    ? "ปิดรับคำตอบ"
                    : calendarLabels[next.kind]}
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
            data-id={
              item.to.view === "queue"
                ? "rsvp:" + item.to.event
                : (item.to.id ?? item.to.event)
            }
            onClick={() => go(item.to)}
          >
            <span>
              <span className="work-calendar-time" data-overdue={item.overdue}>
                {item.to.view === "queue"
                  ? item.overdue
                    ? "ปิดรับทางระบบแล้ว"
                    : "ปิดรับคำตอบ"
                  : item.overdue
                    ? "เกินกำหนด"
                    : calendarLabels[item.kind]}{" "}
                ·{" "}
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
