// Use Bangkok calendar boundaries even if a source row carries a UTC offset.
export function bangkokDay(iso: string, offset = 0) {
  return new Date(Date.parse(iso) + (offset * 24 + 7) * 3_600_000)
    .toISOString()
    .slice(0, 10);
}

export function queuePeriod(
  question: string,
  now: string,
  beforeToday = false,
) {
  const morning = /เช้านี้/.test(question);
  const day = /พรุ่งนี้|tomorrow/i.test(question)
    ? 1
    : morning || /วันนี้|today/i.test(question)
      ? 0
      : undefined;
  const when = beforeToday
    ? "ค้างจากวันก่อน · "
    : morning
      ? "เช้านี้ "
      : day === 1
        ? "พรุ่งนี้ "
        : day === 0
          ? "วันนี้ "
          : "";
  const targetDay = bangkokDay(now, day);
  const matches = (iso?: string) => {
    if (!iso) return day === undefined && !beforeToday;
    if (beforeToday) return bangkokDay(iso) < targetDay;
    if (day === undefined) return true;
    return (
      bangkokDay(iso) === targetDay &&
      (!morning || Date.parse(iso) < Date.parse(targetDay + "T12:00:00+07:00"))
    );
  };
  return { when, matches, dated: day !== undefined };
}
