import { z } from "zod";

const email = z.email();

export function normalizeContact(value: string): string | undefined {
  const trimmed = value.trim();
  if (email.safeParse(trimmed).success) return trimmed;
  const number = trimmed.replace(/[\s()-]/g, "");
  if (/^\+?\d{8,15}$/.test(number)) return number;
}

export function publicLink(value?: string) {
  if (!value?.trim()) return;
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" && !url.username && !url.password)
      return url.href;
  } catch {
    return;
  }
}
