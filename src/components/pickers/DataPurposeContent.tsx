import { Button } from "@/components/ui/button";
import { useI18n } from "@/i18n";

export function DataPurposeContent({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();

  const cards = [
    { title: t.dataPurpose.card1Title, body: t.dataPurpose.card1Body },
    { title: t.dataPurpose.card2Title, body: t.dataPurpose.card2Body },
    { title: t.dataPurpose.card3Title, body: t.dataPurpose.card3Body },
  ];

  return (
    <div className="flex flex-col gap-3 w-full">
      <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
        {t.dataPurpose.subtitle}
      </p>

      {cards.map((card) => (
        <div
          key={card.title}
          className="bg-muted p-3.5 rounded-xl flex flex-col gap-1.5"
        >
          <p className="m-0 text-[15px] leading-[22px] font-medium text-cuw-navy">
            {card.title}
          </p>
          <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
            {card.body}
          </p>
        </div>
      ))}

      <p className="m-0 text-[13px] leading-[19px] text-muted-foreground">
        {t.dataPurpose.footerNote}
      </p>

      <Button
        size="lg"
        className="h-12 rounded-xl w-full mt-1 text-[16px]"
        onClick={onClose}
      >
        {t.dataPurpose.backButton}
      </Button>
    </div>
  );
}
