import type { AssistantResult } from "@c2t/types/office";

type Guidance = NonNullable<AssistantResult["guidance"]>;

// Match the request outside quoted examples. Keep the original for content
// fields (e.g. an event title) and for the existing privacy filter.
const quotes = /"[^"]*"|“[^”]*”|‘[^’]*’|'[^'\n]*'|「[^」]*」/gu;
export function instruction(text: string) {
  return text.replace(quotes, " ").trim();
}

export const chatTerm = (text: string) =>
  /^(?:แช็?[ตท]|chat)[?？!.\s]*$/i.test(text.trim());

export function isCorrection(text: string) {
  return /(?:ผม|ฉัน|เรา|เมื่อกี้)?ถามว่า.*(?:แต่|ตอบว่า)|ตอบ(?:มา)?(?:ไม่ตรง|ผิด|มั่ว|คนละ|นอกเรื่อง)|(?:ไม่|มัน|มา)เกี่ยว(?:อะไร|ยังไง|อย่างไร|กัน|กับ)|เกี่ยว(?:อะไร|ยังไง|อย่างไร)กับ|ทำไม(?:คุณ|ถึง|มัน|เมื่อกี้|ดัน)*ตอบ|why (?:are you|did you) (?:talk|mention)|ไม่ได้ถาม|ไม่ได้สั่ง|ไม่ตรงคำถาม|that[’']s not what i asked|why did you (?:say|answer)|what does .* have to do with/i.test(
    instruction(text).replace(/\n/g, " "),
  );
}

export function modeQuestion(text: string): Guidance | undefined {
  const s = text
    .replace(/["“”‘’「」]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  if (
    /โหมด.{0,15}ในระบบ|ค้[นา](?:หา)?(?:ข้อมูล)?ในระบบเท่านั้น|ค้นในระบบ\s*(?:คือ|$|ต่าง|หมายถึง|ใช้|ทำอะไร)|local[ -]?(?:search|only)|system search only/i.test(
      s,
    )
  )
    return "local";
  if (
    /(?:โมเดล|เลือก\s*model|เปลี่ยน\s*model|model picker|openrouter|โหมดนี้|which model)/i.test(
      s,
    )
  )
    return "model";
}

// A correction or product question has no reason to open an operational
// form, even if the quoted message lists all of the available actions.
export function dialogue(
  text: string,
  previous?: Guidance,
): AssistantResult | undefined {
  const request = instruction(text);
  const correction = isCorrection(text);
  const explaining =
    /อธิบาย|หมายถึง|แปลว่า|คืออะไร|ใช้อย่างไร|ใช้ยังไง|what (?:is|does)|explain|ยังไม่ต้อง|ไม่ต้องเปิด/i.test(
      request,
    );
  const chat = /แช็?[ตท]|\bchat\b/i;
  const bareChat = chatTerm(request);
  const quoted = text.trim() !== request;
  const mode =
    correction || explaining || !request
      ? modeQuestion(text)
      : modeQuestion(request);
  let guidance: Guidance | undefined;
  if (correction) guidance = mode ?? previous ?? "correction";
  else if (
    mode &&
    (explaining || !/(?:สร้าง|ร่าง|เพิ่ม|บันทึก|draft|create)/i.test(request))
  )
    guidance = mode;
  else if (bareChat || (chat.test(request) && explaining)) guidance = "chat";
  else if (
    (quoted && (!request || explaining)) ||
    /(?:อย่า|ไม่ต้อง|ไม่ได้ขอให้)(?:เปิด|ร่าง|สร้าง|ส่ง|แก้ไข|เตรียม|บันทึก|ทำรายการ)|\bdo not (?:open|draft|create|send)\b/i.test(
      request,
    )
  )
    guidance = "discussion";
  if (!guidance) return;
  const answers: Record<Guidance, string> = {
    local:
      "โหมดค้นในระบบใช้ข้อมูลใน C2T ตามสิทธิ์ของคุณ โดยไม่ส่งคำถามไปยังโมเดลภายนอกครับ คุณตรวจงานและเตรียมร่างที่รองรับได้ ถ้าต้องการคุยวางแผนให้เลือกโมเดลที่ช่องพิมพ์",
    model:
      "เลือกโมเดลที่ด้านล่างของช่องพิมพ์เพื่อคุยและวางแผนผ่าน OpenRouter ครับ ถ้าต้องการใช้เฉพาะข้อมูลภายใน ให้เลือก “ค้นในระบบ”",
    chat: bareChat
      ? "อยากคุยกับ C2T AI ต่อ หรือถามเรื่องแชตสมาชิกครับ"
      : "แชตนี้ใช้คุยกับ C2T AI ครับ ส่วนแชตสมาชิกเป็นพื้นที่ที่เจ้าหน้าที่คุยกับสมาชิกโดยตรง",
    correction: "ช่วยระบุเรื่องที่อยากให้ผมตอบใหม่อีกครั้งได้ไหมครับ",
    capabilities: "คุณถามถึงงานที่ผมช่วยได้ครับ",
    discussion: "ผมยังไม่ได้ทำรายการครับ อยากให้ช่วยอธิบายส่วนไหนเพิ่มเติมครับ",
  };
  return {
    guidance,
    conversation: true,
    title: "",
    items: [],
    summary:
      (correction ? "ขอโทษครับ คำตอบก่อนหน้าของผมไม่ตรงคำถาม " : "") +
      answers[guidance],
  };
}
