import { useNavigate } from "react-router";
import { LanguagePickerContent } from "@/components/pickers/LanguagePickerContent";

export default function LoginLanguagePage() {
  const navigate = useNavigate();
  const goBack = () => navigate("/login", { replace: true });
  return (
    <main>
      <LanguagePickerContent onDone={goBack} />
    </main>
  );
}
