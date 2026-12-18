import { HelpCircle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

export function LoginHelpContent({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();

  return (
    <div className="flex flex-col gap-4 w-full">
      <div className="flex flex-col gap-2">
        <h3 className="m-0 text-[20px] leading-[28px] font-medium text-cuw-navy">
          {t.loginHelp.title}
        </h3>
        <p className="m-0 text-[15px] leading-[23px] text-muted-foreground">
          {t.loginHelp.body}
        </p>
      </div>

      <Alert className="bg-muted border-border">
        <HelpCircle />
        <AlertTitle>{t.loginHelp.navTitle}</AlertTitle>
        <AlertDescription>{t.loginHelp.note}</AlertDescription>
      </Alert>

      <Button
        size="lg"
        className="h-12 rounded-xl w-full text-[16px]"
        onClick={onClose}
      >
        {t.loginHelp.backAction}
      </Button>
    </div>
  );
}
