import { careNotice } from "@c2t/types";
import type { ChatThread } from "@/api/portal";
import type { Language } from "@/api/types";
import { isMemberDemo } from "@/api/memberPreview";
import { chatTranslation, memberChatCopy } from "@/i18n/memberChat";

// Call only after applying visibility and draft preferences. In the live
// portal, members' words stay in their original language.
export function previewText(
  source: string | NonNullable<ChatThread["lastMessage"]>,
  language: Language,
) {
  if (typeof source !== "string" && source.notice)
    return careNotice(
      source.notice,
      source.senderName ?? "",
      language,
      source.text,
    );
  const text = typeof source === "string" ? source : source.text;
  if (text === "Sent a sticker") return memberChatCopy[language].quoteSticker;
  return isMemberDemo ? (chatTranslation(text, language) ?? text) : text;
}
