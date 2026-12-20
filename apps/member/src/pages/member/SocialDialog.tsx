import { useState, type ReactNode } from "react";
import { communityApi, type ReportReason } from "@/api/community";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { socialCopy } from "@/i18n/social";
import { communityCopy } from "@/i18n/community";

export function SocialDialog({
  title,
  children,
  close,
  busy = false,
  cancel,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  busy?: boolean;
  cancel?: string;
}) {
  const { language } = useI18n();
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open && !busy) close();
      }}
    >
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="max-h-[88dvh] overflow-y-auto p-5 text-base text-cuw-navy [overflow-wrap:anywhere] [&_button]:min-h-11"
      >
        <DialogTitle>{title}</DialogTitle>
        {children}
        <Button disabled={busy} variant="ghost" onClick={close}>
          {cancel ?? socialCopy[language].cancel}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

export function ReportDialog({
  kind,
  id,
  name,
  close,
}: {
  kind: "feed" | "members";
  id: string;
  name: string;
  close: () => void;
}) {
  const { language } = useI18n();
  const t = socialCopy[language];
  const [reason, setReason] = useState<ReportReason>();
  const [status, setStatus] = useState<"idle" | "busy" | "error" | "done">(
    "idle",
  );
  async function submit() {
    if (!reason) return;
    setStatus("busy");
    try {
      await communityApi.report(kind, id, reason);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }
  if (status === "done")
    return (
      <SocialDialog title={t.received} close={close} cancel={t.done}>
        {t.demo}
      </SocialDialog>
    );
  if (reason)
    return (
      <SocialDialog
        title={t.confirmReport}
        busy={status === "busy"}
        close={() => {
          setReason(undefined);
          setStatus("idle");
        }}
        cancel={t.back}
      >
        <p>
          {name} · {t[reason]}
        </p>
        {status === "error" && (
          <p role="alert">{communityCopy[language].saveError}</p>
        )}
        <Button disabled={status === "busy"} onClick={submit}>
          {t.sendReport}
        </Button>
      </SocialDialog>
    );
  return (
    <SocialDialog
      title={kind === "feed" ? t.reportPost : t.reportMember}
      close={close}
    >
      <p className="text-sm text-cuw-secondary">{t.reportHint}</p>
      <div className="grid">
        {(["spam", "harassment", "privacy", "other"] as const).map((item) => (
          <Button
            key={item}
            variant="ghost"
            className="justify-start"
            onClick={() => setReason(item)}
          >
            {t[item]}
          </Button>
        ))}
      </div>
    </SocialDialog>
  );
}
