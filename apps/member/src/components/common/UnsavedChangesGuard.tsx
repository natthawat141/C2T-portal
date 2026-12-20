import { useRef, useState, type ReactNode } from "react";
import { useBlocker } from "react-router";
import { LeaveChecks } from "@/hooks/useUnsavedChanges";
import { useI18n } from "@/i18n";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";

const labels = {
  th: ["ยังมีข้อมูลที่ไม่ได้บันทึก", "แก้ไขต่อ", "ทิ้งการเปลี่ยนแปลง"],
  en: ["Unsaved changes", "Keep editing", "Discard changes"],
  zh: ["还有未保存的内容", "继续编辑", "放弃更改"],
};

export function UnsavedChangesGuard({ children }: { children: ReactNode }) {
  const { language } = useI18n();
  const [title, stay, leave] = labels[language];
  const checks = useRef(new Set<(path: string) => string | undefined>());
  const [warning, setWarning] = useState("");
  const blocker = useBlocker(({ nextLocation }) => {
    for (const check of checks.current) {
      const message = check(nextLocation.pathname);
      if (!message) continue;
      setWarning(message);
      return true;
    }
    return false;
  });
  return (
    <LeaveChecks.Provider value={checks}>
      {children}
      {blocker.state === "blocked" && (
        <Dialog
          open
          onOpenChange={(open) => {
            if (!open) blocker.reset();
          }}
        >
          <DialogContent
            showCloseButton={false}
            className="rounded-3xl p-6 text-cuw-navy max-h-[90dvh] overflow-y-auto"
          >
            <DialogTitle className="text-xl font-semibold">{title}</DialogTitle>
            <DialogDescription className="text-base text-cuw-secondary">
              {warning}
            </DialogDescription>
            <div className="grid gap-2">
              <button
                type="button"
                onClick={blocker.reset}
                className="min-h-12 rounded-2xl bg-cuw-blue px-4 py-2 text-base font-semibold text-white"
              >
                {stay}
              </button>
              <button
                type="button"
                onClick={blocker.proceed}
                className="min-h-12 rounded-2xl px-4 py-2 text-base font-medium text-red-800 hover:bg-red-50"
              >
                {leave}
              </button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </LeaveChecks.Provider>
  );
}
