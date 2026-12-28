const models: Record<string, string> = {
  "anthropic/claude-haiku-5.5": "Claude Haiku 5.5",
  "openai/gpt-6-luna": "GPT-6 Luna",
  "google/gemini-helium": "Gemini Helium",
  "": "ค้นในระบบเท่านั้น",
};

export function modelName(id: string) {
  return models[id] ?? id;
}

export function pickerLabel(id: string) {
  return id ? modelName(id).replace(/^Claude /, "") : "ค้นในระบบ";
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
