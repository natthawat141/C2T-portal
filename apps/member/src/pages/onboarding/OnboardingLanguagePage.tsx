import { useNavigate } from "react-router";
import { PreferencesPage } from "../access/FirstVisit";

export default function OnboardingLanguagePage() {
  const navigate = useNavigate();
  return (
    <PreferencesPage onDone={() => navigate("/welcome", { replace: true })} />
  );
}
