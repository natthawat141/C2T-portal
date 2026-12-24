import { z } from "zod";
import type { Action } from "./assistant-guide.js";
import type { AssistantResult } from "@c2t/types/office";

export const models = [
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
  "google/gemini-helium",
] as const;
export type Model = (typeof models)[number];
export function routerKey() {
  if (process.env.C2T_POSTGRES_URL) return undefined;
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

// No links, ids, recipients or state transitions can be returned by the model.
// Dates are local wall time. The operator reviews the fields before saving.
const eventFields = z.strictObject({
  title: z.string().trim().min(1).max(160).optional(),
  venue: z.string().trim().min(1).max(200).optional(),
  type: z.enum(["event", "network", "class"]).optional(),
  starts: z.iso
    .datetime({ local: true, precision: -1 })
    .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    .optional(),
  ends: z.iso
    .datetime({ local: true, precision: -1 })
    .regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
    .optional(),
});
// A provider may select a single read or a blank form from the current grant.
// No model-supplied fields, record ids or arguments are forwarded for execution.
export type AssistantChoice = {
  name: string;
  title: string;
  read?: Action;
  draft?: string;
};
const selectedTool = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          tool_calls: z.tuple([
            z.object({
              type: z.literal("function"),
              function: z.object({
                name: z.string(),
                arguments: z.string().max(80),
              }),
            }),
          ]),
        }),
      }),
    )
    .nonempty(),
});
export async function askOpenRouter(
  model: Model,
  question: string,
  totals: Record<string, string>,
  local: AssistantResult,
  instructions: string,
  choices: AssistantChoice[],
  resolve: (selected: AssistantChoice) => Promise<AssistantResult>,
): Promise<AssistantResult> {
  const fallback = (notice: string) => ({ ...local, notice });
  const draft = local.proposal?.kind === "event" && !local.proposal.id;
  const route = !!local.clarify && choices.length > 0;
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
          ...(draft && { response_format: { type: "json_object" } }),
          ...(route && {
            tools: choices.map(({ name, title }) => ({
              type: "function",
              function: {
                name,
                description: title,
                parameters: {
                  type: "object",
                  properties: {},
                  additionalProperties: false,
                },
              },
            })),
            tool_choice: "auto",
            parallel_tool_calls: false,
          }),
          messages: [
            {
              role: "system",
              content:
                instructions +
                "\n" +
                (route
                  ? "เลือกเครื่องมือเดียวตามเจตนาของข้อความล่าสุด ห้ามใส่อาร์กิวเมนต์ เลือกแบบร่างเฉพาะเมื่อขอให้เตรียมงาน ถ้าไม่เกี่ยวข้องหรือไม่ชัดให้ถามกลับ"
                  : draft
                    ? "แยกข้อมูลกิจกรรมจากข้อความเป็น JSON เท่านั้น ใช้เฉพาะข้อมูลที่ระบุชัด ฟิลด์ title, venue, type (event, network หรือ class), starts และ ends เวลาไทย YYYY-MM-DDTHH:mm ใช้ today เป็นวันอ้างอิง ช่องที่ขาดให้ละเว้น ห้ามเดาสถานที่หรือเวลา ห้ามเพิ่มคำสั่ง ลิงก์ หรือผู้รับ"
                    : "คุณเป็นผู้ช่วยเจ้าหน้าที่ C2T ตอบสั้นและชัดเป็นข้อความธรรมดาในภาษาที่ถาม ใช้เฉพาะยอดรวมที่ระบบส่งสำหรับรุ่นและสิทธิ์ปัจจุบัน แยกคำแนะนำออกจากข้อเท็จจริง เมื่อข้อมูลไม่พอบอกตรง ๆ ห้ามเดาชื่อ ข้อมูลบุคคล คะแนน หรือบทสนทนา คุณไม่มีสิทธิ์ส่งข้อความหรือทำรายการใด ๆ ห้ามอ้างว่าได้ทำรายการแล้ว เมื่อมียอดรวมให้ตอบด้วยตัวเลขและฐานนับตามข้อมูลเท่านั้น หากมีหลายรอบให้แยกรอบปิดแล้วกับรอบเปิด ระบุรายการด้วย [[1]] หรือ [[2]] ตรงตามเลขแถวที่ได้รับเสมอ ห้ามเขียน Markdown ห้ามสรุปว่าผลแย่ลงจากรอบที่ยังไม่ปิดเพราะเวลาตอบยังไม่ครบ รายการรายละเอียดจะแสดงใต้คำตอบอยู่แล้ว ไม่ต้องแต่งลิงก์หรือรายชื่อใหม่ เสนอสิ่งที่เจ้าหน้าที่ควรทำต่อเพียงอย่างเดียวถ้าจำเป็น"),
            },
            {
              role: "user",
              content: JSON.stringify(
                draft
                  ? {
                      question,
                      today: new Date(Date.now() + 7 * 3600000)
                        .toISOString()
                        .slice(0, 10),
                    }
                  : { question, totals },
              ),
            },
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
    const body: unknown = await response.json();
    if (route) {
      const parsed = selectedTool.safeParse(body);
      if (!parsed.success)
        return completion.safeParse(body).success
          ? local
          : fallback("โมเดลไม่ส่งคำตอบที่ใช้ได้ ลองถามใหม่อีกครั้ง");
      const call = parsed.data.choices[0]!.message.tool_calls[0].function;
      const choice = choices.find((option) => option.name === call.name);
      if (
        !choice ||
        !z.strictObject({}).safeParse(JSON.parse(call.arguments)).success
      )
        return local;
      return await resolve(choice);
    }
    const validated = completion.safeParse(body);
    if (!validated.success)
      return fallback("โมเดลไม่ส่งข้อความที่แสดงได้ ลองเปลี่ยนโมเดล");
    const parsed = validated.data;
    if (draft) {
      const fields = eventFields.safeParse(
        JSON.parse(parsed.choices[0]!.message.content),
      );
      if (!fields.success) return fallback("ข้อมูลร่างจากโมเดลไม่ครบตามรูปแบบ");
      return {
        ...local,
        model,
        proposal: { kind: "event", ...local.proposal, ...fields.data },
      };
    }
    return {
      ...local,
      title: local.title,
      model,
      // Resolve anonymous metric references locally. Sorting rows in the
      // browser must never change which activity a reference describes.
      summary:
        local.layout === "comparison"
          ? parsed.choices[0]!.message.content.replace(
              /\[\[(\d+)\]\]|แถวที่\s*(\d+)/g,
              (token, ref, row) =>
                local.items[Number(ref ?? row) - 1]?.label ?? token,
            )
          : parsed.choices[0]!.message.content,
    };
  } catch (error) {
    if (error instanceof SyntaxError)
      return fallback("รูปแบบคำตอบจากโมเดลไม่ถูกต้อง");
    if (error instanceof Error && error.name === "TimeoutError")
      return fallback("โมเดลใช้เวลานานเกิน 20 วินาที ลองอีกครั้งได้");
    return fallback("ไม่ได้รับคำตอบจาก OpenRouter ลองอีกครั้งได้");
  }
}
