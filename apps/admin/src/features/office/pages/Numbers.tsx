import type { Dimension } from "@c2t/types/office";
import { ChevronRight } from "lucide-react";
import { Button } from "../components/Controls";
import { percent } from "../lib/report";
const fmt = (n: number) => n.toLocaleString("th-TH");
export function Numbers({
  rows,
  onOpen,
}: {
  rows: Dimension[];
  onOpen?: (r: Dimension) => void;
}) {
  return (
    <div className="op-numbers">
      {rows.map((r) => (
        <div className="op-measure" key={r.id}>
          <span>
            {r.name}
            {r.note && <small>{r.note}</small>}
          </span>
          <strong>
            {r.total === 0 ? "—" : fmt(r.value)}
            {r.total !== undefined && r.total > 0 && (
              <small> / {fmt(r.total)}</small>
            )}
          </strong>
          <span>
            {r.total === 0 ? "ยังไม่มีฐาน" : r.unit}
            {r.total ? " · " + percent(r.value, r.total) : ""}
          </span>
          {onOpen && (
            <Button
              kind="flat"
              onClick={() => onOpen(r)}
              aria-label={"เปิด " + r.name}
            >
              <ChevronRight size={16} />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}
