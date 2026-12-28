import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { APICallError, wrapLanguageModel } from "ai";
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
export type ModelCall = z.infer<typeof toolCall>;
export class ProviderError extends Error {}

export function providerNotice(error: unknown, deadline: AbortSignal) {
  if (deadline.aborted) return "โมเดลใช้เวลานานเกินไป ลองอีกครั้งได้";
  if (error instanceof ProviderError) return error.message;
  if (APICallError.isInstance(error)) {
    switch (error.statusCode) {
      case 429:
        return "OpenRouter จำกัดจำนวนคำขอชั่วคราว";
      case 402:
        return "เครดิต OpenRouter ไม่เพียงพอ";
      case 401:
      case 403:
        return "OpenRouter ไม่อนุญาตให้ใช้คีย์หรือโมเดลนี้";
    }
  }
  return "ไม่ได้รับคำตอบที่ใช้ได้จาก OpenRouter ลองอีกครั้งได้";
}

export function openRouterModel(
  model: Model,
  trace: { steps: number },
  validateBatch: (calls: ModelCall[]) => void,
) {
  const key = routerKey();
  if (!key || !models.includes(model))
    throw new ProviderError("ยังไม่พร้อมเชื่อมต่อ OpenRouter");
  const router = createOpenRouter({
    apiKey: key,
    compatibility: "strict",
    fetch: (url, options) => {
      trace.steps++;
      return fetch(url, { ...options, redirect: "error" });
    },
  });
  return wrapLanguageModel({
    model: router.chat(model),
    middleware: {
      specificationVersion: "v4",
      async wrapGenerate({ doGenerate, params }) {
        const output = await doGenerate();
        // The adapter can synthesize missing or duplicate call IDs. Validate
        // the original batch before the SDK can execute even its first read.
        const parsed = reply.safeParse(output.response?.body);
        const message = parsed.data?.choices[0]?.message;
        if (!message || (!message.content && !message.tool_calls?.length))
          throw new ProviderError("โมเดลไม่ส่งคำตอบที่ใช้ได้ ลองถามใหม่อีกครั้ง");
        const calls = message.tool_calls ?? [];
        const active = new Set(params.tools?.map((t) => t.name));
        if (
          new Set(calls.map((c) => c.id)).size !== calls.length ||
          calls.some((c) => !active.has(c.function.name))
        )
          throw new Error();
        validateBatch(calls);
        return output;
      },
    },
  });
}
