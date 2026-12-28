// The same interpretation is used for the first local draft and later edits.
// undefined means the field wasn't mentioned, "" asks the editor for a value.
export const digits = (s: string) =>
  s.replace(/[๐-๙]/g, (n) => String(n.charCodeAt(0) - 0x0e50));

const units: Record<string, number> = {
  ล้าน: 1_000_000,
  แสน: 100_000,
  หมื่น: 10_000,
  พัน: 1000,
  million: 1_000_000,
  m: 1_000_000,
  k: 1000,
};
export function baht(input: string) {
  const s = digits(input);
  const matches = [
    ...s.matchAll(
      /(มูลค่า(?:ดีล)?|จำนวนเงิน|ยอด(?:เงิน|รับ|ดีล)?|รับเงิน|รับจริง|รายรับ(?:จริง)?|ราคา|เป็นเงิน)?\s*(?:เป็น|คือ|[:=])?\s*([+-]?\d[\d,.]*)\s*(ล้าน|แสน|หมื่น|พัน|million\b|[km]\b)?\s*(บาท|thb\b)?/gi,
    ),
  ].filter(([, prefix, , unit, currency]) => prefix || unit || currency);
  if (!matches.length) return;
  const [, , raw, unit] = matches[0]!;
  if (
    matches.length !== 1 ||
    !/^(?:\d+|\d{1,3}(?:,\d{3})+)(?:\.\d{1,6})?$/.test(raw!) ||
    /(?:\d[\d,.]*\s*(?:ถึง|[-–—/])\s*\d|ดอลลาร์|หยวน|usd|cny|ล้านครึ่ง|แสนครึ่ง|\d\s*ล้าน\s*\d)/i.test(
      s.replace(/\b(?:\d{4}-\d\d?-\d\d?|\d\d?\/\d\d?\/\d{4})\b/g, ""),
    )
  )
    return "";
  const [whole, fraction = ""] = raw!.replaceAll(",", "").split(".");
  const scale = unit ? units[unit.toLowerCase()]! : 1;
  const n =
    Number(whole) * scale + (Number(fraction) * scale) / 10 ** fraction.length;
  return Number.isSafeInteger(n) && n <= 999999999999 ? String(n) : "";
}

export function dealStage(input: string) {
  const s = input.replace(/\s+/g, "");
  const pending =
    /ยัง(?:ไม่(?:ได้)?(?:ปิด|ชนะ|จบ|สำเร็จ|ตกลง)|ปิด(?:ดีล)?ไม่ได้)|ไม่ได้ปิด|ไม่ใช่(?:สถานะ)?(?:ปิด|ชนะ)|อย่า(?:เพิ่ง)?ปิด|ยังไม่จบ|not(?:yet)?(?:won|closed)/i.test(
      s,
    );
  const negotiating =
    /เจรจา|ต่อรอง|negotiating/i.test(s) && !/ไม่(?:ได้)?(?:กำลัง)?เจรจา/.test(s);
  if (pending) return negotiating ? "negotiating" : "";
  const lost = /แพ้|ไม่สำเร็จ|ปิด(?:ดีล)?ไม่ได้|ไม่ตกลง|lost/i.test(s);
  const won =
    /ชนะ|ปิด(?:ดีล)?(?:สำเร็จ|ได้|แล้ว|เรียบร้อย)|ปิดดีล.{1,90}(?:สำเร็จ|เรียบร้อย)|ปิดดีล(?:นี้|เรื่องนี้|ไป|นี้ไป|กัน)?แล้ว|ตกลงกันแล้ว|won/i.test(
      s.replaceAll("ไม่สำเร็จ", ""),
    );
  if ((lost && won) || ((lost || won) && negotiating)) return "";
  if (lost) return "lost";
  if (won) return "won";
  if (negotiating) return "negotiating";
  if (/ข้อมูลเพิ่ม/.test(s)) return "returned";
  if (/ติดต่อแล้ว|โทรแล้ว|contacted/i.test(s)) return "contacted";
  if (/ปิดดีล|ปิดงาน|สถานะ/.test(s)) return "";
}

const pad = (n: number) => String(n).padStart(2, "0");
export function appointment(input: string, now: string, previous = "") {
  const s = digits(input);
  const iso = s.match(/\b(\d{4})-(\d\d?)-(\d\d?)\b/);
  const local = s.match(/\b(\d\d?)\/(\d\d?)\/(\d{4})\b/);
  const offset = /มะรืน/.test(s)
    ? 2
    : /พรุ่งนี้|tomorrow/i.test(s)
      ? 1
      : /วันนี้|today/i.test(s)
        ? 0
        : undefined;
  const clock = s
    .replace(/\d[\d,.]*\s*(?:ล้าน|หมื่น|แสน|พัน|บาท)/g, "")
    .match(
      /(?:บ่าย|เย็น|เช้า|ตอน)?\s*(\d{1,2})(?:[:.](\d\d)(?!\d)|\s*(โมง|ทุ่ม|นาฬิกา)(?:เช้า|เย็น)?\s*(ครึ่ง|\d\d)?)/,
    );
  if (!iso && !local && offset === undefined && !clock) return;
  const localTime = (t: string, days = 0) =>
    new Date(Date.parse(t) + (days * 24 + 7) * 3600000).toISOString();
  const before =
    previous && Number.isFinite(Date.parse(previous))
      ? localTime(previous)
      : "";
  let day =
    offset === undefined
      ? before.slice(0, 10)
      : localTime(now, offset).slice(0, 10);
  if (iso || local) {
    const year = Number(iso?.[1] ?? local?.[3]);
    day = [
      year > 2400 ? year - 543 : year,
      pad(Number(iso?.[2] ?? local?.[2])),
      pad(Number(iso?.[3] ?? local?.[1])),
    ].join("-");
  }
  if (
    !day ||
    !Number.isFinite(Date.parse(day)) ||
    new Date(day).toISOString().slice(0, 10) !== day
  )
    return "";
  let time = before.slice(11, 16);
  if (clock) {
    let hour = Number(clock[1]);
    const minute = clock[4] === "ครึ่ง" ? 30 : Number(clock[2] || clock[4] || 0);
    if (clock[3] === "ทุ่ม") hour += 18;
    else if (/บ่าย|เย็น/.test(clock[0]) && hour < 12) hour += 12;
    else if (clock[3] === "โมง" && hour < 7 && !/เช้า/.test(clock[0])) return "";
    if (hour > 23 || minute > 59) return "";
    time = pad(hour) + ":" + pad(minute);
  }
  return time ? new Date(day + "T" + time + ":00+07:00").toISOString() : "";
}

export function defaultDealNote(stage: string) {
  const notes: Record<string, string> = {
    won: "ปิดดีลสำเร็จ",
    lost: "ปิดดีลไม่สำเร็จ",
    negotiating: "กำลังเจรจา",
    contacted: "ติดต่อแล้ว",
  };
  return notes[stage] ?? "";
}

export function requestsReview(prompt: string) {
  if (/ไม่|อย่า|หยุด|ยกเลิก|แต่|แก้|เปลี่ยน|ยัง|ไหม|หรือ|[?？]/.test(prompt))
    return false;
  const normalized = prompt
    .toLowerCase()
    .replace(/[.!?,，\s]/g, "")
    .replace(/^(?:โอเค|ตกลง|ok|ได้|ครับ|ค่ะ|ใช่)+/, "")
    .replace(/(?:ครับ|ค่ะ|นะ|หน่อย|ให้ที|ได้เลย|เลย)+$/, "");
  return (
    /^(?:ข้อมูลนี้|ข้อมูล|แบบนี้|ร่างนี้|ทุกอย่าง)?(?:ถูกต้อง|ถูกแล้ว|ถูกต้องแล้ว|ถูก|พร้อม)?(?:ช่วย)?(?:กด)?(?:บันทึก(?:ข้อมูล|ร่าง|ผลดีล)?|เซฟ|save|confirm|ยืนยัน(?:ผลดีล)?|ตกลง)$/.test(
      normalized,
    ) ||
    /^(?:ช่วย|ขอ|กรุณา|กด|ตกลง|โอเค|\s)*(?:เผยแพร่|เผยแผร่|เปิดรุ่น|เปิดรอบ|ยืนยัน|อนุมัติ|publish|approve|ตรวจร่าง|ประกาศเลย|ส่งเลย)/i.test(
      prompt,
    )
  );
}
