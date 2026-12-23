import type { Language } from "@/api/types";

export function enrollmentWarning(language: Language, cohort: string) {
  return {
    th: `รุ่นที่ใช้งานเปลี่ยนไป ยังไม่ได้บันทึก กลับไปเลือก ${cohort} ในอีกแท็บ แล้วลองอีกครั้ง`,
    en: `Cohort changed. Nothing was saved. Select ${cohort} in the other tab and retry.`,
    zh: `班级已切换，尚未保存。请在另一标签页选回 ${cohort} 后重试。`,
  }[language];
}
