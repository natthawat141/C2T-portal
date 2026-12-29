import { UnstyledButton } from "@mantine/core";
import { ChevronRight } from "lucide-react";
import type { Deal } from "@c2t/types/office";
import type { WorkItem } from "@c2t/types/office-work";
import { useOffice } from "../lib/context";
import { links } from "../lib/navigation";
import { dealStep, priorities } from "../lib/workBoard";

export function WorkCards({ items }: { items: WorkItem[] }) {
  const { go } = useOffice();
  return (
    <div className="work-cards">
      {items.map((t) => {
        const Icon = links[t.to.view][1];
        return (
          <UnstyledButton
            className={"work-item priority-" + t.priority}
            key={t.label + "-" + (t.to.event || "")}
            onClick={() => go(t.to)}
          >
            <span className="work-name">
              <Icon size={17} aria-hidden />
              <strong>{t.label}</strong>
            </span>
            <small>{t.detail}</small>
            <span className="work-bottom">
              <span
                className="work-total"
                aria-label={
                  priorities[t.priority] + " " + t.count + " " + t.unit
                }
              >
                {t.count} {t.unit}
              </span>
              <span className="work-action">
                {t.action}
                <ChevronRight size={14} aria-hidden />
              </span>
            </span>
          </UnstyledButton>
        );
      })}
    </div>
  );
}

export function DealCards({ deals }: { deals: Deal[] }) {
  const { d, go } = useOffice();
  return (
    <div className="work-cards">
      {deals.map((t) => {
        const { next, due, late } = dealStep(t, d.now);
        return (
          <UnstyledButton
            className="work-item"
            key={t.id}
            onClick={() => go({ view: "deals", id: t.id })}
          >
            <strong>{t.topic}</strong>
            <small>
              {t.name} · {next}
            </small>
            <span className="work-bottom">
              <span className={late ? "work-late" : ""}>{due}</span>
              <span className="work-action">
                เปิดดีล
                <ChevronRight size={14} aria-hidden />
              </span>
            </span>
          </UnstyledButton>
        );
      })}
    </div>
  );
}
