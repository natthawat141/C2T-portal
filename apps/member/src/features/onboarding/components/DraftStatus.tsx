import { AlertCircle, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useI18n } from "@/i18n";
import { useOnboarding } from "../state/onboarding";

function staysInSetup(path: string) {
  return path.startsWith("/onboarding/") || path === "/welcome";
}

export function DraftStatus() {
  const { t } = useI18n();
  const { draftStatus, retryDraft } = useOnboarding();
  useUnsavedChanges(
    draftStatus === "error" || draftStatus === "saving",
    t.draft.discard,
    staysInSetup,
  );
  if (draftStatus === "idle") return null;
  if (draftStatus === "error")
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center gap-2 bg-cuw-red-soft px-4 text-[15px] text-cuw-red-text md:px-8"
      >
        <AlertCircle size={18} aria-hidden />
        <span className="min-w-36 flex-1 py-2">{t.draft.error}</span>
        <Button
          type="button"
          variant="link"
          className="px-1 underline"
          onClick={retryDraft}
        >
          {t.common.retry}
        </Button>
      </div>
    );
  return (
    <p className="flex min-h-8 items-center gap-1 px-5 text-[14px] text-cuw-secondary md:px-8">
      {draftStatus === "saved" && (
        <Check size={16} className="text-cuw-green" aria-hidden />
      )}
      {t.draft[draftStatus]}
    </p>
  );
}
