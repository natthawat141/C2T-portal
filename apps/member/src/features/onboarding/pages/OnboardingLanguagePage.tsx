import { useNavigate } from "react-router";
import { PreferencesPage } from "../components/FirstVisit";

export default function OnboardingLanguagePage() {
  const navigate = useNavigate();
  return (
    <PreferencesPage onDone={() => navigate("/welcome", { replace: true })} />
  );
}
