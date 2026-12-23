import { z } from "zod";
import type { AssistantResult } from "@c2t/types/office";

export const models = [
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
  "google/gemini-helium",
] as const;
export type Model = (typeof models)[number];
export function routerKey() {
  return (
    process.env.OPENROUTER_API_KEY || process.env.open_router_api_key
  )?.trim();
}

const completion = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.string().trim().min(1).max(12000) }),
      }),
    )
    .nonempty(),
});

export async function askOpenRouter(
  model: Model,
  question: string,
  totals: Record<string, string>,
  local: AssistantResult,
): Promise<AssistantResult> {
  const fallback = (notice: string) => ({ ...local, notice });
  const key = routerKey();
  if (!key || !models.includes(model))
    return fallback("ยังไม่พร้อมเชื่อมต่อ OpenRouter");
  try {
    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(20000),
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          max_completion_tokens: 1200,
          messages: [
            {
              role: "system",
              content:
                "คุณเป็นผู้ช่วยเจ้าหน้าที่ C2T ตอบสั้นและชัดเป็นข้อความธรรมดาในภาษาที่ถาม ใช้เฉพาะยอดรวมที่ระบบส่งสำหรับรุ่นและสิทธิ์ปัจจุบัน แยกคำแนะนำออกจากข้อเท็จจริง เมื่อข้อมูลไม่พอบอกตรง ๆ ห้ามเดาชื่อ ข้อมูลบุคคล คะแนน หรือบทสนทนา คุณไม่มีสิทธิ์ส่งข้อความหรือทำรายการใด ๆ ห้ามอ้างว่าได้ทำรายการแล้ว",
            },
            { role: "user", content: JSON.stringify({ question, totals }) },
          ],
        }),
      },
    );
    if (!response.ok) {
      await response.body?.cancel();
      return fallback(
        response.status === 429
          ? "OpenRouter จำกัดจำนวนคำขอชั่วคราว"
          : response.status === 402
            ? "เครดิต OpenRouter ไม่เพียงพอ"
            : [401, 403].includes(response.status)
              ? "OpenRouter ไม่อนุญาตให้ใช้คีย์หรือโมเดลนี้"
              : "โมเดลยังตอบไม่ได้",
      );
    }
    const parsed = completion.parse(await response.json());
    return {
      ...local,
      title: question,
      model,
      summary: parsed.choices[0]!.message.content,
    };
  } catch {
    return fallback("ไม่ได้รับคำตอบจาก OpenRouter ลองอีกครั้งได้");
  }
}
