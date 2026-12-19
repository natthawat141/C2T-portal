import type { Language } from "@/api/types";
import { isMemberDemo } from "@/api/memberPreview";
import { chatTranslation, memberChatCopy } from "@/i18n/memberChat";

// Call only after applying visibility and draft preferences. In the live
// portal, members' words stay in their original language.
export function previewText(text: string, language: Language) {
  if (text === "Sent a sticker") return memberChatCopy[language].quoteSticker;
  return isMemberDemo ? (chatTranslation(text, language) ?? text) : text;
}
