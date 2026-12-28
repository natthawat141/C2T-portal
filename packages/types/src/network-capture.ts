import { knownNetworkArea } from "@c2t/types/network-search";

// Extract suggestions only. The caller keeps the original note for review and
// never uses a name to identify an existing record without confirmation.
const field =
  /(?:^|[\n;,，])\s*(บุคคล|ชื่อ|บริษัท|องค์กร|ตำแหน่ง|บทบาท|บริการ|ช่วยเรื่อง|ต้องการ|กำลังหา|พื้นที่|สถานที่|ความสัมพันธ์|รู้จักกับ)\s*[:：]\s*([^\n;,，]+)/gu;
const role =
  /เจ้าของ(?:กิจการ)?|ผู้ก่อตั้ง|ผู้ร่วมก่อตั้ง|กรรมการผู้จัดการ|ผู้บริหาร|ผู้จัดการ(?:ฝ่ายขาย)?|ฝ่ายขาย|สถาปนิก|วิศวกร|\b(?:CEO|CTO|CFO|COO|MD|Founder|Director)\b/iu;
const clause =
  /(?:แล้วก็|และยัง|และเขา|และรู้จัก|ตอนนี้|เขา(?:กำลัง|อยาก|สนใจ)|กำลัง|อยาก|สนใจ|ต้องการ|รู้จักกับ|ช่วยแนะนำ|(?:รับ|ช่วย)?จัดหา|รับขาย|รับเหมา|ให้บริการ|รับสร้าง|รับออกแบบ|นำเข้า|ส่งออก|ขาย|จำหน่าย|ทำธุรกิจ|อยู่ที่|พื้นที่|ติดต่อ|เบอร์โทร|[;,，\n])/u;
const relation =
  /(?:รู้จักกับ|รู้จัก|แนะนำให้รู้จักกับ|เคยร่วมงานกับ|เป็นคู่ค้ากับ|เป็นหุ้นส่วนกับ|ร่วมทุนกับ)\s*([^;,，\n]+)/u;

export function parseNetworkCapture(input: string) {
  const text = input.slice(0, 5000).normalize("NFC").trim();
  const labels = new Map(
    Array.from(text.matchAll(field), (m) => [m[1], m[2]?.trim()] as const),
  );
  const value = (...keys: string[]) =>
    keys.map((k) => labels.get(k)).find(Boolean);
  const first = (s = "") => s.split(clause, 1)[0]?.trim() ?? "";
  // Scope role, organization and service to the first person. A later
  // introduction is its own suggestion, not a fact about the first person.
  const intro = text.match(relation);
  const firstPerson = text
    .slice(0, intro?.index ?? text.length)
    .replace(/(?:แล้วก็|และยัง|และ)\s*$/u, "")
    .trim();
  const need = firstPerson.match(
    /(?:สนใจ|อยาก|ต้องการ|กำลังมองหา|มองหา|กำลังหา)\s*([^;,，\n]+)/u,
  );
  const subject = firstPerson
    .slice(0, need?.index ?? firstPerson.length)
    .trim();
  const position = subject.match(role);
  const who = first(subject.split(role, 1)[0]);
  const person =
    who.match(/(?:คุณ|พี่|น้อง|นาย|นางสาว|ดร\.)\s*[\p{L}\p{M}.-]+/u)?.[0] ??
    who.match(
      /(?:เจอกับ|พบกับ|คุยกับ|ไปเจอ|ไปพบ|กินข้าวกับ|ประชุมกับ)\s*([\p{L}\p{M}.-]+)/u,
    )?.[1];
  const employer =
    subject.match(
      /(?:บริษัท|ทำงานที่|อยู่ที่บริษัท|จากบริษัท|สังกัด)\s*([^\n,;，]+)/u,
    )?.[1] ??
    (position
      ? subject
          .slice((position.index ?? 0) + position[0].length)
          .trim()
          .replace(/^(?:ของ|ที่|จาก)\s*/u, "")
      : "");
  const company = first(employer)
    .replace(/\s+(?:เขา|ทำ|มี|เพิ่ง|เป็น|เปิด|อยู่|ที่)\s*$/u, "")
    .trim();
  // "ฝ่ายขาย" is a role. "สินค้าที่พักอาศัย" is not a location.
  const service =
    subject
      .replace(role, " ")
      .match(
        /(?:(?:รับ|ช่วย)?จัดหา|รับเหมา|ให้บริการ|รับสร้าง|รับออกแบบ|จำหน่าย|รับขาย|ขาย|ผลิต|นำเข้า|ส่งออก|ทำธุรกิจ)[^;,，\n]*/u,
      )?.[0]
      ?.split(/(?:อยู่ที่|พื้นที่|แถว|รับงาน|ตอนนี้|กำลัง|เขา|ย่าน|จังหวัด|ติดต่อ|เบอร์โทร)/u)[0]
      ?.trim() ?? "";
  const suffix = service.match(/(?:ที่|ใน)\s*([^\s;,，]+)$/u);
  const area = suffix?.[1] && knownNetworkArea(suffix[1]) ? suffix[1] : "";
  const place =
    subject.match(
      /(?:รับงาน(?:ใน|ที่)|พื้นที่(?:ให้บริการ)?|อยู่ที่(?!บริษัท)|แถว|สาขาที่|ย่าน|จังหวัด)\s*([^\s;,，]+)/u,
    )?.[1] ?? area;
  return {
    person: (value("บุคคล", "ชื่อ") ?? person ?? "").slice(0, 120),
    company: (value("บริษัท", "องค์กร") ?? company).slice(0, 160),
    role: (value("ตำแหน่ง", "บทบาท") ?? position?.[0] ?? "").slice(0, 100),
    service: (
      value("บริการ", "ช่วยเรื่อง") ??
      (area ? service.slice(0, suffix?.index).trim() : service)
    ).slice(0, 100),
    need: (
      value("ต้องการ", "กำลังหา") ??
      need?.[1]?.split(/(?:แล้วก็|และยัง|และรู้จัก|แล้ว|เบอร์โทร)/u)[0]?.trim() ??
      ""
    ).slice(0, 180),
    place: (value("พื้นที่", "สถานที่") ?? first(place)).slice(0, 80),
    relation: (
      value("ความสัมพันธ์", "รู้จักกับ") ??
      intro?.[1]
        ?.trim()
        .replace(/(?:ด้วย|ครับ|ค่ะ|[.!])(?:ครับ|ค่ะ)?$/u, "")
        .trim() ??
      ""
    ).slice(0, 160),
  };
}
