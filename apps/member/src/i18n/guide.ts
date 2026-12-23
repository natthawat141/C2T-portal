import type { Language } from "@/api/types";
export const guideTitle = {
  th: "คู่มือการใช้งาน",
  en: "User guide",
  zh: "使用指南",
};
export function translateGuide(language: Language) {
  return (th: string, en: string, zh: string) =>
    language === "zh" ? zh : language === "en" ? en : th;
}
