import { z } from "zod";

export const models = [
  "anthropic/claude-haiku-5.5",
  "openai/gpt-6-luna",
  "google/gemini-helium",
] as const;
export type Model = (typeof models)[number];
export function routerKey() {
  const env = process.env;
  if (env.NODE_ENV !== "development" || env.C2T_PUBLIC_ORIGIN) return;
  if (env.C2T_POSTGRES_URL) {
    if (
      env.C2T_OTP_DELIVERY !== "local" ||
      !["localhost", "127.0.0.1"].includes(
        new URL(env.C2T_POSTGRES_URL).hostname,
      )
    )
      return;
  } else if (env.C2T_OFFICE_REVIEW !== "local-only") return;
  return (env.OPENROUTER_API_KEY || env.open_router_api_key)?.trim();
}

const toolCall = z.object({
  id: z.string().min(1).max(256),
  type: z.literal("function"),
  function: z.object({
    name: z.string().max(80),
    arguments: z.string().max(16000),
  }),
});
const reply = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().trim().max(12000).nullish(),
          tool_calls: z.array(toolCall).max(6).nullish(),
        }),
      }),
    )
    .min(1),
});
type Call = z.infer<typeof toolCall>;
export type AgentMessage =
  | { role: "user" | "system" | "assistant"; content: string }
  | { role: "assistant"; content: null; tool_calls: Call[] }
  | { role: "tool"; tool_call_id: string; content: string };
export type AgentTool = {
  type: "function";
  function: { name: string; description: string; parameters: object };
};
export class ProviderError extends Error {}

// A single bounded hop. No SDK-side memory, retries, implicit providers or tools.
export async function complete(
  model: Model,
  messages: AgentMessage[],
  tools: AgentTool[],
  signal: AbortSignal,
  required?: string,
) {
  const key = routerKey();
  if (!key || !models.includes(model))
    throw new ProviderError("ยังไม่พร้อมเชื่อมต่อ OpenRouter");
  const response = await fetch(
    "https://openrouter.ai/api/v1/chat/completions",
    {
      method: "POST",
      redirect: "error",
      signal,
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages,
        max_completion_tokens: 2800,
        ...(tools.length && {
          tools,
          tool_choice: required
            ? { type: "function", function: { name: required } }
            : "auto",
        }),
      }),
    },
  );
  if (!response.ok) {
    await response.body?.cancel();
    throw new ProviderError(
      response.status === 429
        ? "OpenRouter จำกัดจำนวนคำขอชั่วคราว"
        : response.status === 402
          ? "เครดิต OpenRouter ไม่เพียงพอ"
          : [401, 403].includes(response.status)
            ? "OpenRouter ไม่อนุญาตให้ใช้คีย์หรือโมเดลนี้"
            : "โมเดลยังตอบไม่ได้",
    );
  }
  const parsed = reply.safeParse(await response.json());
  const message = parsed.data?.choices[0]?.message;
  if (!message || (!message.content && !message.tool_calls?.length))
    throw new ProviderError("โมเดลไม่ส่งคำตอบที่ใช้ได้ ลองถามใหม่อีกครั้ง");
  return message;
}
