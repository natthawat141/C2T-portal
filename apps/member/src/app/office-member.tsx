import { createRoot } from "react-dom/client";
import { AppearanceProvider } from "@/appearance/AppearanceProvider";
import { MemberUIProvider } from "@/shared/ui/MemberUIProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LanguageProvider } from "@/i18n";
import { OfficeInbox } from "@/features/chat/office/OfficeInbox";
import "@/styles/index.css";
import "@/features/chat/components/ChatRoom.css";
import "@/features/chat/office/member.css";

const entry = document.getElementById("root")!;
if (
  import.meta.env.MODE === "office" &&
  location.hostname === "127.0.0.1" &&
  ["8919", "8920"].includes(location.port)
) {
  if (!localStorage.getItem("cuw.lang")) localStorage.setItem("cuw.lang", "th");
  createRoot(entry).render(
    <LanguageProvider>
      <AppearanceProvider memberId="office-review">
        <MemberUIProvider>
          <TooltipProvider>
            <OfficeInbox />
          </TooltipProvider>
        </MemberUIProvider>
      </AppearanceProvider>
    </LanguageProvider>,
  );
} else {
  entry.textContent = "เปิดโหมดทดสอบสมาชิกผ่าน dev:office บนเครื่องนี้";
}
