import { z } from "zod";

const address = z.email();

// One line per member. A spreadsheet's tab separator takes precedence over
// commas within a company name. CSV quotes may contain escaped double quotes.
export function cells(line: string) {
  const separator = line.includes("\t") ? "\t" : ",";
  const fields: string[] = [];
  let value = "",
    quoted = false,
    afterQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (line[i + 1] === '"') {
        value += '"';
        i++;
      } else {
        quoted = false;
        afterQuote = true;
      }
    } else if (ch === separator) {
      fields.push(value.trim());
      value = "";
      afterQuote = false;
    } else if (afterQuote && ch.trim()) return [];
    else if (ch === '"' && !value.trim() && !afterQuote) quoted = true;
    else value += ch;
  }
  return quoted ? [] : [...fields, value.trim()];
}

type Entry = {
  name: string;
  contact: string;
  company: string;
  language: string;
};
export function parseRoster(input: unknown): { rows: Entry[]; error?: string } {
  const seen = new Map<string, number>();
  const rows: Entry[] = [];
  const lines = String(input ?? "").split(/\r?\n/);
  const issue = (i: number, message: string) => ({
    rows: [],
    error: "แถว " + (i + 1) + " · " + message,
  });
  for (const [i, line] of lines.entries()) {
    if (!line.trim()) continue;
    const parts = cells(line);
    if (!parts.length || parts.length > 4)
      return issue(
        i,
        "ตรวจคอลัมน์ หากชื่อบริษัทมีจุลภาค ให้คัดลอกจากตารางหรือใส่เครื่องหมายคำพูดครอบชื่อ",
      );
    const [name, contact = "", company = "", lang = ""] = parts;
    const language = lang.toLowerCase() || "zh";
    if (!name || name.length > 120)
      return issue(i, "ตรวจชื่อสมาชิก ความยาวไม่เกิน 120 ตัวอักษร");
    if (company.length > 140) return issue(i, "ชื่อบริษัทยาวเกิน 140 ตัวอักษร");
    if (!["th", "zh", "en"].includes(language))
      return issue(i, "ภาษาใช้ th, zh หรือ en");
    const key = contact.includes("@")
      ? contact.toLowerCase()
      : contact.replace(/[\s()-]/g, "");
    if (
      contact.length > 150 ||
      (!/^\+?\d{8,15}$/.test(key) && !address.safeParse(key).success)
    )
      return issue(i, "ตรวจอีเมลหรือเบอร์โทรศัพท์");
    if (seen.has(key)) return issue(i, "ช่องทางติดต่อซ้ำกับแถว " + seen.get(key));
    if (rows.length >= 500) return issue(i, "นำเข้าได้ครั้งละไม่เกิน 500 คน");
    seen.set(key, i + 1);
    rows.push({ name, contact, company, language });
  }
  if (!rows.length) return { rows, error: "กรุณาวางอย่างน้อยหนึ่งรายชื่อ" };
  return { rows };
}
