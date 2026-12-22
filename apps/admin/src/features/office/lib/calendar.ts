import type { Meeting } from "@c2t/types/office";
const utc = (value: string) =>
  new Date(value)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d+Z$/, "Z");
const escape = (s: string) =>
  s
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[,;]/g, (m) => "\\" + m);
function fold(line: string) {
  let size = 0,
    out = "";
  const enc = new TextEncoder();
  for (const ch of line) {
    const width = enc.encode(ch).length;
    if (size + width > 75) {
      out += "\r\n ";
      size = 1;
    }
    size += width;
    out += ch;
  }
  return out;
}
export function saveCalendar(e: Meeting) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//C2T//Member Calendar//TH",
    "BEGIN:VEVENT",
    "UID:" + e.id + "@c2t.local",
    "SEQUENCE:" + e.version,
    "DTSTAMP:" + utc(new Date().toISOString()),
    "DTSTART:" + utc(e.starts),
    "DTEND:" + utc(e.ends),
    "SUMMARY:" + escape(e.title),
    "LOCATION:" + escape(e.venue),
    "DESCRIPTION:" +
      escape(
        [e.description, e.map, e.material, e.contact]
          .filter(Boolean)
          .join("\n"),
      ),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ];
  const link = document.createElement("a");
  link.download = "C2T-" + e.id + ".ics";
  link.href = URL.createObjectURL(
    new Blob([lines.map(fold).join("\r\n")], {
      type: "text/calendar;charset=utf-8",
    }),
  );
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(link.href), 3000);
}
