import type { Journey, Need, OutcomeRow } from "@c2t/types/office";
import { type Facts, extra, now } from "./facts.js";
import {
  awaitingAcceptance,
  contactAllowed,
  type DealMeta,
} from "./deal-access.js";

type Mark =
  | "reached"
  | "confirmed"
  | "approved"
  | "referred"
  | "bdAccepted"
  | "declined"
  | "closed";
type Timeline = Partial<Record<Mark, string>> & { entered?: string };
export function markRequest(f: Facts, id: string, key: Mark) {
  const path = f.get<Timeline>("needProgress", id) || {};
  const entered = now();
  f.set<Timeline>("needProgress", id, {
    ...path,
    [key]: path[key] || entered,
    entered,
  });
}
type Deal = {
  ownerId?: string | null;
  id: string;
  enrollmentId: string;
  stage: string;
  createdAt: Date;
  meta?: DealMeta;
};
const hours = (from: string | undefined, to: number) => {
  const time = from ? Date.parse(from) : NaN;
  return Number.isFinite(time) && time <= to
    ? (to - time) / 3600000
    : undefined;
};
const median = (values: number[]) => {
  if (!values.length) return undefined;
  const ordered = [...values].sort((x, y) => x - y);
  const a = ordered[Math.floor((ordered.length - 1) / 2)]!;
  const b = ordered[Math.floor(ordered.length / 2)]!;
  return Math.round((a + b) * 5) / 10;
};

export function journeys(
  f: Facts,
  needs: Need[],
  deals: Deal[],
  time: number,
  restricted: boolean,
): Journey {
  const index = new Map(deals.map((d) => [d.id, d]));
  const series = needs.map((n) => {
    const previous = f.get<Timeline>("needProgress", n.id) || {};
    const related = n.deal ? index.get(n.deal) : undefined;
    const deal =
      related?.enrollmentId === n.person && related.meta?.need === n.id
        ? related
        : undefined;
    const referred = deal?.createdAt.toISOString();
    const started = Date.parse(n.at);
    const month = Number.isFinite(started)
      ? new Date(started + 7 * 3600000).toISOString().slice(0, 7)
      : "ไม่ระบุเดือน";
    const source =
      n.source === "member"
        ? "สมาชิกแจ้งเอง"
        : n.source === "survey"
          ? "จากแบบสำรวจ"
          : n.source === "rm"
            ? "ทีม RM บันทึก"
            : "ช่องทางอื่น";
    return { n, deal, month, source, previous, referred };
  });
  let limited = false;
  function aggregate(key: "month" | "source"): OutcomeRow[] {
    const tallies = new Map<string, typeof series>();
    for (const item of series) {
      const label = item[key];
      const group = tallies.get(label) || [];
      group.push(item);
      tallies.set(label, group);
    }
    const output: OutcomeRow[] = [];
    for (const [name, group] of tallies) {
      const people = new Set(group.map((r) => r.n.person)).size;
      if (restricted && people < 5) {
        limited = true;
        continue;
      }
      output.push({
        name,
        people,
        requests: group.length,
        callback: group.filter((r) => r.n.callback).length,
        confirmed: group.filter(
          (r) =>
            r.previous.confirmed ||
            r.deal ||
            r.n.status === "consent" ||
            r.n.status === "ready" ||
            r.n.status === "declined",
        ).length,
        consent: group.filter(
          (r) => r.previous.approved || r.deal || r.n.consent,
        ).length,
        referred: group.filter((r) => r.deal).length,
        // Legacy "accepted" was stamped by referral itself. Count a real BD
        // action, falling back only to a legacy record already in progress.
        pickedUp: group.filter(
          (r) =>
            r.previous.bdAccepted ||
            (r.deal &&
              !r.deal.meta?.assignment &&
              !["new", "withdrawn"].includes(r.deal.stage)),
        ).length,
        won: group.filter((r) => r.deal?.stage === "won").length,
        lost: group.filter((r) => r.deal?.stage === "lost").length,
        withdrawn: group.filter(
          (r) => r.deal?.stage === "withdrawn" || r.n.status === "withdrawn",
        ).length,
      });
    }
    return output.sort((x, y) =>
      key === "month" ? y.name.localeCompare(x.name) : y.requests - x.requests,
    );
  }
  const waiting: Journey["waiting"] = [];
  function bucket(
    key: string,
    name: string,
    candidates: typeof series,
    date: (s: (typeof series)[number]) => string | undefined,
  ) {
    const rows = candidates.filter((r) => !extra(f, r.n.person).paused);
    if (!rows.length) return;
    const times = rows.flatMap((r) => hours(date(r), time) ?? []);
    waiting.push({
      key,
      records: restricted
        ? undefined
        : rows.map((x) => (key === "pickup" ? x.deal!.id : x.n.id)),
      name,
      count: rows.length,
      timed: times.length,
      oldest: times.length
        ? Math.round(Math.max(...times) * 10) / 10
        : undefined,
      median: median(times),
    });
  }
  bucket(
    "pending",
    "รอ RM ติดต่อ",
    series.filter((r) => r.n.status === "pending" && r.n.callback),
    (r) => r.n.at,
  );
  bucket(
    "contacted",
    "คุยแล้ว รอสรุปโจทย์",
    series.filter((r) => r.n.status === "contacted"),
    (r) => r.previous.entered,
  );
  bucket(
    "consent",
    "รอสมาชิกอนุญาต",
    series.filter((r) => r.n.status === "consent"),
    (r) => r.previous.entered,
  );
  bucket(
    "ready",
    "อนุญาตแล้ว รอส่งให้ BD",
    series.filter(
      (r) =>
        r.n.status === "ready" &&
        (r.n.until ? Date.parse(r.n.until) > time : !!r.n.recipient),
    ),
    (r) => r.previous.entered,
  );
  bucket(
    "expired",
    "การอนุญาตหมดอายุ",
    series.filter(
      (r) =>
        ["ready", "referred"].includes(r.n.status) &&
        !["won", "lost", "withdrawn"].includes(r.deal?.stage || "") &&
        !(r.n.until ? Date.parse(r.n.until) > time : !!r.n.recipient),
    ),
    (r) => r.n.until,
  );
  bucket(
    "pickup",
    "BD ยังไม่รับเรื่อง",
    series.filter(
      (r) =>
        r.deal?.meta &&
        awaitingAcceptance(r.deal.meta, r.deal.ownerId, r.deal.stage) &&
        contactAllowed(
          r.n,
          r.deal.meta,
          r.deal.ownerId ?? null,
          r.deal.stage,
          time,
        ),
    ),
    (r) => r.deal?.meta?.assignment?.at ?? r.referred,
  );
  const speed: Journey["speed"] = [];
  function span(
    id: string,
    name: string,
    pair: (
      r: (typeof series)[number],
    ) => [string | undefined, string | undefined],
  ) {
    const values = series.flatMap((r) => {
      const [start, end] = pair(r);
      return end ? (hours(start, Date.parse(end)) ?? []) : [];
    });
    const value = median(values);
    if (value !== undefined)
      speed.push({
        id,
        name,
        value,
        unit: "ชม.",
        note: "มัธยฐานจาก " + values.length + " เรื่องที่มีเวลาครบ",
      });
  }
  span("relay", "เปิดคำขอถึงส่งต่อ", (r) => [r.n.at, r.referred]);
  span("pickup", "ส่งต่อถึง BD รับ", (r) => [r.referred, r.previous.bdAccepted]);
  span("complete", "BD รับถึงทราบผล", (r) => [
    r.previous.bdAccepted,
    r.deal?.meta?.closedAt,
  ]);
  return {
    months: aggregate("month"),
    channels: aggregate("source"),
    waiting,
    speed,
    limited,
  };
}
