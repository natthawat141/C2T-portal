import { useRef, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { isLocalDemo } from "@/api/portal";
import { ResponsiveOverlay } from "@/components/common/ResponsiveOverlay";
import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";
import { cn } from "@/lib/utils";
import { publicLink } from "@/pages/access/contact";

const noticeUrl = publicLink(import.meta.env.VITE_PRIVACY_NOTICE_URL);

export function DataPurposeButton({ className }: { className?: string }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={trigger}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cn(
          "inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md text-[15px] font-medium text-cuw-blue underline decoration-cuw-blue/40 underline-offset-4 hover:decoration-current",
          className,
        )}
        onClick={() => setOpen(true)}
      >
        <ShieldCheck className="size-4 shrink-0" aria-hidden="true" />
        {t.dataPurpose.title}
      </button>
      <ResponsiveOverlay
        open={open}
        onOpenChange={setOpen}
        title={t.dataPurpose.title}
        returnFocusRef={trigger}
      >
        <DataPurposeContent onClose={() => setOpen(false)} />
      </ResponsiveOverlay>
    </>
  );
}

export function DataPurposeContent({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  const copy = t.dataPurpose;
  const sections = [
    [copy.accessTitle, copy.accessBody],
    [copy.profileTitle, copy.profileBody],
    [copy.sharingTitle, copy.sharingBody],
    [copy.rightsTitle, copy.rightsBody],
  ];
  return (
    <div className="flex w-full flex-col gap-3">
      <div
        className="flex max-h-[min(65dvh,calc(88dvh-11rem))] flex-col gap-4 overflow-y-auto overscroll-contain pr-1 text-base leading-relaxed text-cuw-secondary"
        tabIndex={0}
        role="region"
        aria-label={copy.navTitle}
        data-vaul-no-drag
      >
        {isLocalDemo && <p className="text-[15px]">{copy.preview}</p>}
        {sections.map(([title, body]) => (
          <section key={title}>
            <h3 className="font-semibold text-cuw-navy">{title}</h3>
            <p>{body}</p>
          </section>
        ))}
        {noticeUrl && (
          <a
            href={noticeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center font-medium text-cuw-blue underline underline-offset-4"
          >
            {copy.fullNotice}
          </a>
        )}
      </div>
      <Button
        type="button"
        size="lg"
        className="h-12 w-full rounded-xl text-base"
        onClick={onClose}
      >
        {t.common.close}
      </Button>
    </div>
  );
}
