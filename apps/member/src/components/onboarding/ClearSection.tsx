import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useI18n } from "@/i18n";
import { accountCopy } from "@/i18n/account";

export function ClearSection({ onClear }: { onClear: () => void }) {
  const { t, language } = useI18n();
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant="link"
          className="self-start px-0 text-base"
        >
          {t.draft.clear}
        </Button>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="max-h-[90dvh] overflow-y-auto rounded-3xl p-6"
      >
        <DialogTitle className="text-xl text-cuw-navy">
          {t.draft.confirmClear}
        </DialogTitle>
        <DialogClose asChild>
          <Button type="button" size="lg">
            {accountCopy[language].cancel}
          </Button>
        </DialogClose>
        <DialogClose asChild>
          <Button
            type="button"
            size="lg"
            variant="ghost"
            className="text-cuw-red-text"
            onClick={onClear}
          >
            {t.draft.clear}
          </Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}
