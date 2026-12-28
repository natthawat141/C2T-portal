import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { SimpleGrid } from "@mantine/core";
import { PickerControl } from "@mantine/dates";
import type { Dayjs } from "dayjs";

export type Jump = { view: "months" | "years"; year: number };

const step: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  ArrowUp: -3,
  ArrowDown: 3,
};

// The two grids share one 3 × 4 layout. The year window is centred on
// the year being browsed, independently of the selected agenda date.
export function CalendarJump({
  current,
  jump,
  onYear,
  onMonth,
}: {
  current: Dayjs;
  jump: Jump;
  onYear: (year: number) => void;
  onMonth: (month: Dayjs) => void;
}) {
  const grid = useRef<HTMLDivElement>(null);
  const years = jump.view === "years";
  const first = jump.year - 5;
  const yearStart = current.startOf("year").year(jump.year);
  useLayoutEffect(() => {
    grid.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus();
  }, [years]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const move = step[event.key];
    if (!move) return;
    event.preventDefault();
    grid.current?.querySelectorAll("button")[index + move]?.focus();
  }

  return (
    <SimpleGrid
      ref={grid}
      role="group"
      aria-label={years ? "ปี" : "เดือน"}
      cols={3}
      spacing={4}
      className="work-calendar-options"
    >
      {Array.from({ length: 12 }, (_, i) => {
        const month = yearStart.month(i);
        const year = first + i;
        const selected = years
          ? year === current.year()
          : month.isSame(current, "month");
        return (
          <PickerControl
            key={i}
            fullWidth
            selected={selected}
            aria-pressed={selected}
            aria-label={years ? String(year) : month.format("MMMM YYYY")}
            tabIndex={
              (years ? year === jump.year : i === current.month()) ? 0 : -1
            }
            onKeyDown={(event) => navigate(event, i)}
            onClick={() => (years ? onYear(year) : onMonth(month))}
          >
            {years ? year : month.format("MMM")}
          </PickerControl>
        );
      })}
    </SimpleGrid>
  );
}
