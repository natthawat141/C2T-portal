import type { DirectoryMember } from "@/api/community";
import type { CareerOption } from "@/api/types";
import { useI18n } from "@/i18n";

// Translate the preview profiles only. Preserve members' own text verbatim.
const profiles: Record<string, { th: string[]; zh: string[] }> = {
  "narin-s": {
    th: [
      "หุ้นส่วนผู้จัดการ",
      "ธุรกิจสุขภาพ",
      "กรุงเทพฯ ไทย",
      "สนใจความร่วมมือด้านสุขภาพ เทคโนโลยี และการลงทุนระหว่างจีน–ไทย",
    ],
    zh: [
      "管理合伙人",
      "医疗健康",
      "泰国曼谷",
      "关注中泰两国在医疗、科技与投资方面的合作。",
    ],
  },
  "wang-li": {
    th: [
      "ผู้ก่อตั้ง",
      "เจ้าของกิจการ",
      "เซี่ยงไฮ้ จีน",
      "ทำธุรกิจด้านการผลิตและการค้าระหว่างประเทศ",
    ],
    zh: ["创始人", "企业主", "中国上海", "从事制造业与国际贸易。"],
  },
  "lin-mei": {
    th: ["ผู้ก่อตั้ง", "เจ้าของกิจการ", "เซี่ยงไฮ้ จีน", "ลงทุนในธุรกิจสุขภาพที่กำลังเติบโต"],
    zh: ["创始人", "企业主", "中国上海", "投资成长中的医疗健康企业。"],
  },
};
export function useMemberDetails() {
  const { language, t } = useI18n();
  return (item: DirectoryMember) => {
    const copy = language === "en" ? undefined : profiles[item.id]?.[language];
    const career =
      item.career && Object.hasOwn(t.careerPicker.options, item.career)
        ? t.careerPicker.options[item.career as CareerOption]
        : item.career;
    return {
      position: item.position && (copy?.[0] ?? item.position),
      career: career && (copy?.[1] ?? career),
      location: item.location && (copy?.[2] ?? item.location),
      profileBio: item.profileBio && (copy?.[3] ?? item.profileBio),
    };
  };
}
