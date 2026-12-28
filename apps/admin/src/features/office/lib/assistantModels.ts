// These are suggestions for staff, not rankings. Only the API grants a model.
const models: Record<string, { name: string; example: string }> = {
  "anthropic/claude-haiku-5.5": {
    name: "Claude Haiku 5.5",
    example: "Anthropic · ย่อข้อความและสรุปประเด็น",
  },
  "openai/gpt-6-luna": {
    name: "GPT-6 Luna",
    example: "OpenAI · คุยต่อและวางแผนงาน",
  },
  "google/gemini-helium": {
    name: "Gemini Helium",
    example: "Google · จัดหัวข้อและร่างแบบสำรวจ",
  },
  "": {
    name: "ค้นในระบบเท่านั้น",
    example: "ข้อมูลงานอยู่ในระบบ ไม่ส่งออกภายนอก",
  },
};

export function modelName(id: string) {
  return models[id]?.name ?? id;
}
export function modelExample(id: string) {
  return models[id]?.example ?? "ช่วยคิดและเตรียมร่างผ่าน OpenRouter";
}

export function preferredModel(
  allowed: string[] | undefined,
  saved: string | null,
) {
  if (!allowed?.length) return "";
  // Keep the configured initial default. If a saved option has gone away,
  // never send a message to another provider on the user's behalf.
  if (saved === null) return allowed[0]!;
  return allowed.includes(saved) ? saved : "";
}
