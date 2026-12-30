import { Progress, UnstyledButton } from "@mantine/core";
import { ArrowRight, ChevronRight } from "lucide-react";
import type { Dimension, Insight } from "@c2t/types/office";
import { Disclosure } from "@/components/ui/Disclosure";
import { Button } from "../components/Controls";
import { label, useOffice, type Query } from "../lib/context";
import { amountIds, reportTarget, openDeal, dealSlice } from "../lib/business";
import { percent, totals } from "../lib/report";
import { Outcomes, Waiting } from "./OutcomeTables";
import { Numbers } from "./Numbers";
import "./business-report.css";

const fmt = (n: number) => n.toLocaleString("th-TH");
type Work = {
  name: string;
  note: string;
  count: number;
  unit: string;
  target?: Query;
  urgent?: boolean;
};
function useWork(a: Insight) {
  const { d } = useOffice();
  const work: Work[] = [];
  const metric = (id: string) => a.business.find((r) => r.id === id);
  function add(
    key: string,
    name: string,
    note: string,
    id = key,
    urgent = false,
  ) {
    const count = metric(key)?.value;
    if (!count) return;
    const target = reportTarget(d, "business-" + id, count);
    const only =
      count === 1 && target?.filter
        ? d.deals.find(dealSlice(d, target.filter).match)
        : undefined;
    work.push({
      name,
      note:
        only?.assigned && note.startsWith("BD ")
          ? only.assigned + " · " + note.slice(3)
          : note,
      count,
      unit: "ดีล",
      urgent,
      target,
    });
  }
  add("overdue", "เกินนัดติดตาม", "BD ติดต่อและบันทึกนัดใหม่", "overdue", true);
  add(
    amountIds.income + "-unknown",
    "รอยืนยันรายรับ",
    "Root ตรวจยอดกับหลักฐานรับเงินจริง",
    "income",
  );
  for (const row of a.journey?.waiting ?? []) {
    const view = row.key === "pickup" ? "deals" : "needs";
    const note: Record<string, string> = {
      pending: "RM ติดต่อสมาชิก",
      contacted: "RM สรุปสิ่งที่สมาชิกต้องการ",
      consent: "RM ติดตามคำขออนุญาต",
      expired: "RM ขออนุญาตใหม่ก่อนส่งต่อ",
      ready: "RM เลือกผู้รับช่วง",
      pickup: "ตรวจผู้รับผิดชอบดีล",
    };
    work.push({
      name: row.name,
      count: row.count,
      unit: view === "needs" ? "เรื่อง" : "ดีล",
      note: [
        note[row.key],
        row.oldest === undefined
          ? ""
          : row.oldest < 1
            ? "รอไม่ถึง 1 ชม."
            : "รอนานสุด " + fmt(row.oldest) + " ชม.",
      ]
        .filter(Boolean)
        .join(" · "),
      target:
        d.context.pages.includes(view) && row.records?.length === row.count
          ? { view, filter: "journey-" + row.key, from: "report" }
          : undefined,
    });
  }
  add("unassigned", "ยังไม่มอบหมาย BD", "เลือกผู้ดูแลที่สมาชิกอนุญาต");
  if (!a.journey) add("new", "รอ BD รับเรื่อง", "ตรวจผู้รับผิดชอบดีล");
  add("missing", "ยังไม่นัดครั้งถัดไป", "BD ระบุขั้นตอนและวันติดตาม");
  add(
    amountIds.open + "-unknown",
    "ยังไม่ประเมินมูลค่า",
    "BD ระบุยอดเมื่อมีข้อมูล",
    "estimate",
  );
  add(
    amountIds.won + "-unknown",
    "ขาดมูลค่าดีลที่ชนะ",
    "ตรวจสอบยอดที่ตกลงกับ BD",
    "wonValue",
  );
  return work;
}

function FollowUp({ a }: { a: Insight }) {
  const { d, go } = useOffice();
  const work = useWork(a);
  const groups = work.flatMap((row) =>
    row.target?.filter?.startsWith("business-")
      ? [dealSlice(d, row.target.filter)]
      : [],
  );
  const repeated =
    groups.length > 1 &&
    d.deals.some((r) => groups.filter((g) => g.match(r)).length > 1);
  return (
    <section aria-label="งานที่ต้องติดตาม">
      <h3>งานที่ต้องติดตาม</h3>
      {!work.length && <p className="op-note">ไม่มีรายการรอติดตามในรายงานนี้</p>}
      {work.map(({ name, note, count, unit, target, urgent }) => {
        const content = (
          <>
            <span>
              {name}
              <small>{note}</small>
            </span>
            <strong className={urgent ? "op-late" : undefined}>
              {fmt(count)} {unit}
            </strong>
          </>
        );
        return target ? (
          <UnstyledButton
            className="op-follow-row"
            key={name}
            aria-label={name}
            aria-description={fmt(count) + " " + unit + " · " + note}
            onClick={() => go(target)}
          >
            {content}
            <ChevronRight size={16} aria-hidden />
          </UnstyledButton>
        ) : (
          <div className="op-follow-row" key={name}>
            {content}
          </div>
        );
      })}
      {repeated && <p className="op-note">บางดีลมีงานที่ต้องทำมากกว่าหนึ่งอย่าง</p>}
    </section>
  );
}

const stages = [
  "new",
  "contacted",
  "negotiating",
  "returned",
  "won",
  "lost",
  "withdrawn",
];
const stageColor = (stage: string) =>
  ({
    new: "var(--muted)",
    contacted: "color-mix(in srgb, var(--accent) 62%, var(--paper))",
    negotiating: "var(--accent)",
    returned: "var(--warning)",
    won: "var(--success)",
    lost: "var(--danger)",
    withdrawn: "var(--control-line)",
  })[stage] ?? "var(--muted)";
function Pipeline({ a }: { a: Insight }) {
  const { d, go } = useOffice();
  const total = totals(a.stages, (r) => r.count);
  const rows = [...a.stages].sort(
    (x, y) => stages.indexOf(x.label) - stages.indexOf(y.label),
  );
  const active = totals(
    rows.filter((r) => openDeal({ stage: r.label })),
    (r) => r.count,
  );
  const price = a.business.find((r) => r.id === amountIds.open);
  return (
    <section aria-label="สถานะดีล">
      <h3>
        ดีลทั้งหมด <span>{fmt(total)} ดีล</span>
      </h3>
      {total > 0 ? (
        <>
          <Progress.Root size={10} aria-hidden>
            {rows.map((r) => (
              <Progress.Section
                key={r.label}
                color={stageColor(r.label)}
                value={(100 * r.count) / total}
              />
            ))}
          </Progress.Root>
          {rows.map((row) => {
            const target = reportTarget(
              d,
              "business-stage-" + row.label,
              row.count,
            );
            const name = row.label === "new" ? "ยังไม่เริ่มติดต่อ" : label(row.label);
            const content = (
              <>
                <i aria-hidden style={{ background: stageColor(row.label) }} />
                <span>{name}</span>
                <strong>{fmt(row.count)} ดีล</strong>
              </>
            );
            return target ? (
              <UnstyledButton
                key={row.label}
                className="op-stage-row"
                onClick={() => go(target)}
              >
                {content}
                <ChevronRight size={16} aria-hidden />
              </UnstyledButton>
            ) : (
              <div key={row.label} className="op-stage-row">
                {content}
              </div>
            );
          })}
          {active > 0 && (
            <p className="op-note">
              ยังเปิดอยู่ {fmt(active)} ดีล
              {price && (
                <>
                  {" "}
                  · ประเมินไว้ {fmt(price.value)} บาท ({price.note})
                </>
              )}
            </p>
          )}
        </>
      ) : (
        <p className="op-note">ยังไม่มีดีลในขอบเขตนี้</p>
      )}
    </section>
  );
}

function Money({ row, title }: { row?: Dimension; title: string }) {
  return (
    <div>
      <dt>{title}</dt>
      <dd>
        {row ? (
          <>
            <strong>{fmt(row.value)}</strong> บาท
          </>
        ) : (
          "—"
        )}
      </dd>
      <dd>
        {row?.note ??
          (title === amountIds.income ? "ยังไม่มียอดยืนยัน" : "ยังไม่ระบุมูลค่า")}
      </dd>
    </div>
  );
}

export function BusinessReport({ a }: { a: Insight }) {
  const { d, go } = useOffice();
  const metric = (id: string) => a.business.find((row) => row.id === id);
  const won = metric("won");
  const people = metric("requests");
  const handed = metric("all");
  const income = metric(amountIds.income);
  const value = metric(amountIds.won);
  const details = [
    ...a.business.filter(
      (row) =>
        row.id === "cycle" ||
        (a.journey &&
          ["sources", "age", "noRm", "new", "permission"].includes(row.id)),
    ),
    ...(a.journey?.speed || []),
  ];
  return (
    <>
      <div className="op-reportline">
        <h2>{people ? "คำขอและผลดีล" : "ผลดีล"}</h2>
        {d.context.pages.includes("deals") && (
          <Button onClick={() => go({ view: "deals", from: "report" })}>
            เปิดดีลธุรกิจ <ArrowRight size={14} />
          </Button>
        )}
      </div>
      <dl className="op-business-summary">
        {(income || metric(amountIds.income + "-unknown")) && (
          <Money row={income} title={amountIds.income} />
        )}
        {(value || metric(amountIds.won + "-unknown")) && (
          <Money row={value} title="มูลค่าดีลที่ชนะ" />
        )}
        {won && (
          <div>
            <dt>ปิดสำเร็จ</dt>
            <dd>
              {won.total ? (
                <>
                  <strong>{fmt(won.value)}</strong> จาก {fmt(won.total)} ดีล
                </>
              ) : (
                "—"
              )}
            </dd>
            <dd>
              {won.total
                ? percent(won.value, won.total) + " ของดีลที่ทราบผล"
                : "ยังไม่มีดีลที่ทราบผล"}
            </dd>
          </div>
        )}
        {people ? (
          <div>
            <dt>สมาชิกขอติดต่อ</dt>
            <dd>
              <strong>{fmt(people.value)}</strong> คน
            </dd>
            <dd>{people.note}</dd>
          </div>
        ) : (
          handed && (
            <div>
              <dt>ดีลที่ได้รับ</dt>
              <dd>
                <strong>{fmt(handed.value)}</strong> ดีล
              </dd>
              <dd>{handed.note}</dd>
            </div>
          )
        )}
      </dl>
      <div className="op-business-work">
        <FollowUp a={a} />
        <Pipeline a={a} />
      </div>
      {!!a.losses.length && (
        <Disclosure className="op-method" summary="เหตุผลที่ปิดไม่สำเร็จ">
          <Numbers
            rows={a.losses.map((r) => ({
              id: r.label,
              name: r.label,
              value: r.count,
              unit: "ดีล",
            }))}
          />
        </Disclosure>
      )}
      {(a.journey || details.length > 0) && (
        <Disclosure
          className="op-method"
          summary={
            a.journey ? "ดูรายละเอียดตามเดือน ช่องทาง และระยะเวลา" : "ดูระยะเวลาปิดดีล"
          }
        >
          {a.journey && (
            <>
              <Outcomes data={a.journey} />
              <Waiting data={a.journey} />
            </>
          )}
          {people && handed && (
            <h3 className="op-wait-title">การส่งต่อและเวลาทำงาน</h3>
          )}
          <Numbers rows={people && handed ? [handed, ...details] : details} />
        </Disclosure>
      )}
    </>
  );
}
