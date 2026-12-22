import type { Appointment } from "../hooks/agenda";

function utc(value: Date) {
  return value
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
}

function calendarText(value: string) {
  return value.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
}

// iCalendar folds at 75 UTF-8 octets, including the continuation space.
function fold(line: string) {
  const encoder = new TextEncoder();
  let bytes = 0;
  let result = "";
  for (const character of line) {
    const width = encoder.encode(character).length;
    if (bytes + width > 75) {
      result += "\r\n ";
      bytes = 1;
    }
    result += character;
    bytes += width;
  }
  return result;
}

export function calendarFile(item: Appointment, createdAt: Date) {
  const kind = "rsvp" in item ? "event" : "session";
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//C2T//Member Portal//EN",
    "BEGIN:VEVENT",
    `UID:${kind}-${encodeURIComponent(item.id)}@c2t.portal`,
    `DTSTAMP:${utc(createdAt)}`,
    `DTSTART:${utc(new Date(item.startsAt))}`,
    `DTEND:${utc(new Date(item.endsAt))}`,
    `SUMMARY:${calendarText(item.title)}`,
    `LOCATION:${calendarText(item.venue)}`,
    "CLASS:PRIVATE",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}

export function googleCalendarLink(item: Appointment) {
  const dates = [item.startsAt, item.endsAt]
    .map((value) => utc(new Date(value)))
    .join("/");
  const query = new URLSearchParams({
    action: "TEMPLATE",
    text: item.title,
    dates,
    location: item.venue,
  });
  return `https://calendar.google.com/calendar/render?${query}`;
}
