import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  renameSync,
  readdirSync,
  unlinkSync,
} from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { actors, cards, flows } from "./catalog.mjs";

export const base = ".local/uat";
const results = {
  observed: "ทำได้",
  problem: "ผลต่างจากที่ต้องการ",
  blocked: "ติดเงื่อนไข",
  skipped: "ข้ามตามงานก่อนหน้า",
};
const verdicts = {
  pass: "ผ่าน",
  fail: "ต้องแก้",
  blocked: "รอเงื่อนไข",
  gap: "ช่องว่าง",
};
export function note(text) {
  if (
    typeof text !== "string" ||
    !text.trim() ||
    text.length > 220 ||
    /https?:|www\.|@|[0-9]{6}|\b[A-Za-z0-9_-]{32,}\b/i.test(text)
  )
    throw Error("จดผลสั้น ๆ ไม่เกิน 220 ตัวอักษร งดลิงก์ รหัสและข้อมูลติดต่อ");
  return text.trim().replace(/[\r\n|<>]/g, " ");
}
export function folder(id) {
  if (!/^\d{8}-\d{6}-[a-f0-9]{6}$/.test(id)) throw Error("รหัสรอบไม่ถูกต้อง");
  return join(base, id);
}
export function create(queue, mode, { supervised = false } = {}) {
  const now = new Date().toISOString();
  const id =
    now.slice(0, 19).replace(/[-:]/g, "").replace("T", "-") +
    "-" +
    randomUUID().slice(0, 6);
  return { id, mode, now, supervised, queue, entries: [] };
}
function needsReview(entry) {
  return !entry.review && entry.result !== "skipped";
}
export function pending(r) {
  return r.supervised ? r.entries.find(needsReview) : undefined;
}
export function current(r) {
  return pending(r) ? undefined : r.queue[r.entries.length];
}
export function record(r, input, proof = {}) {
  if (pending(r)) throw Error("รอหัวหน้าตรวจใบงานก่อนส่งผลถัดไป");
  const card = current(r);
  if (
    !card ||
    input.id !== card.id ||
    !["observed", "problem", "blocked"].includes(input.result) ||
    !["ชัดเจน", "ต้องเดา", "ติดขัด", "ไม่ได้ประเมิน"].includes(input.ux)
  )
    throw Error("ตรวจรหัสใบงานและเลือกผลกับ UX");
  if (input.result === "observed" && proof.actorVerified !== true)
    throw Error("ยืนยันบัญชีไม่ได้ ให้รายงานว่าติดเงื่อนไข");
  const entry = {
    id: card.id,
    result: input.result,
    ux: input.ux,
    note: note(input.note),
    actorVerified: proof.actorVerified === true,
    seconds: proof.seconds ?? null,
    ...(proof.image && { image: proof.image }),
  };
  r.entries.push(entry);
  if (!r.supervised) skipDependents(r);
}
function skipDependents(r) {
  for (;;) {
    const next = current(r);
    if (!next?.after) break;
    const parent = r.entries.find((t) => t.id === next.after);
    const ready = r.supervised
      ? parent?.review?.verdict === "pass"
      : parent?.result === "observed";
    if (ready) break;
    r.entries.push({
      id: next.id,
      result: "skipped",
      note: "ยังไม่ยืนยันผลจาก " + next.after,
    });
  }
}
export function review(r, id, verdict, reason) {
  const entry = r.entries.find((e) => e.id === id);
  if (!entry || entry.result === "skipped" || !Object.hasOwn(verdicts, verdict))
    throw Error("ต้องมีผลจริงและระบุ pass, fail, blocked หรือ gap");
  if (entry.review) throw Error("ตรวจรับแล้ว หากต้องการทดสอบอีกครั้งให้เริ่มรอบใหม่");
  if (r.supervised && entry !== pending(r))
    throw Error("ตรวจเฉพาะใบงานที่กำลังรอตรวจ");
  const c = r.queue.find((c) => c.id === id);
  if (
    verdict === "pass" &&
    (entry.result !== "observed" ||
      !entry.actorVerified ||
      c.gap ||
      (c.after &&
        r.entries.find((e) => e.id === c.after)?.review?.verdict !== "pass"))
  )
    throw Error("ยังผ่านไม่ได้ ตรวจหลักฐาน งานก่อนหน้า หรือสถานะสำรวจก่อน");
  entry.review = {
    verdict,
    reason: note(reason),
    at: new Date().toISOString(),
  };
  if (r.supervised) skipDependents(r);
}

function latestEntries(runs) {
  const latest = new Map();
  for (const run of runs) {
    for (const e of run.entries)
      latest.set(e.id, { ...e, round: run.id, mode: run.mode });
  }
  return latest;
}
export function remaining(runs = rounds().map(read)) {
  const latest = latestEntries(runs);
  return cards
    .filter((c) => latest.get(c.id)?.review?.verdict !== "pass")
    .map((c) => c.id);
}
export function overview(runs = rounds().map(read)) {
  const latest = latestEntries(runs);
  const groups = new Map();
  const review = [];
  for (const c of cards) {
    const entry = latest.get(c.id);
    const stage = !entry
      ? "ยังไม่ได้ทำ"
      : entry.result === "skipped"
        ? "ข้าม"
        : entry.review
          ? verdicts[entry.review.verdict]
          : "รอตรวจ";
    if (!groups.has(stage)) groups.set(stage, []);
    groups.get(stage).push(c.id);
    if (entry && needsReview(entry))
      review.push(
        entry.round +
          " · " +
          entry.mode +
          " · " +
          c.id +
          " · " +
          results[entry.result],
      );
  }
  return [
    "ผลส่งล่าสุดต่อใบงานจากหลายรอบ · " + cards.length + " ใบ",
    ...[...groups].map(
      ([stage, ids]) => stage + " " + ids.length + " · " + ids.join(" "),
    ),
    ...review,
  ].join("\n");
}
export function report(r) {
  const count = (verdict) =>
    r.entries.filter((e) => e.review?.verdict === verdict).length;
  const summary = [
    `ตรวจผ่าน ${count("pass")} จาก ${r.queue.length} ใบ`,
    `รอตรวจ ${r.entries.filter(needsReview).length}`,
    `ข้าม ${r.entries.filter((e) => e.result === "skipped").length}`,
    ...["fail", "blocked", "gap"].map((v) => verdicts[v] + " " + count(v)),
    `ยังไม่ได้ทำ ${r.queue.length - r.entries.length}`,
  ];
  const rows = [
    "# C2T · ผลการซ้อม " + r.id,
    "",
    r.mode + " · " + r.now + " · Office SQLite ชั่วคราว",
    "",
    summary.join(" · "),
    "",
    "ผลที่ผู้ทดลองรายงานแยกจากคำตัดสินของผู้ตรวจ เวลารวมการโหลดหน้าและการจดผล ใช้เปรียบเทียบความเร็วพนักงานไม่ได้",
    "",
  ];
  for (const c of r.queue) {
    const e = r.entries.find((e) => e.id === c.id);
    rows.push(
      "## " + c.id + " · " + flows.get(c.flow).name + " · " + actors[c.actor],
      "",
      c.task,
      "",
      "**เกณฑ์** " + c.expect,
      "",
    );
    if (!e) {
      rows.push("ยังไม่ได้ทำ", "");
      continue;
    }
    rows.push("**ผลที่รายงาน** " + results[e.result] + " · " + e.note, "");
    if (e.result === "skipped") continue;
    rows.push(
      "UX " +
        e.ux +
        " · " +
        (e.seconds == null ? "ไม่ได้จับเวลา" : e.seconds + " วินาที") +
        " · " +
        (e.actorVerified ? "ตรวจบัญชีแล้ว" : "ยังยืนยันบัญชีไม่ได้") +
        " · " +
        (e.image ? "[ดูภาพหน้าจอ](" + e.image + ")" : "ไม่มีภาพ"),
      "",
      e.review
        ? "**" + verdicts[e.review.verdict] + "** " + e.review.reason
        : "**รอหัวหน้าตรวจ**",
      "",
      "อ้างอิง `" + c.source + "`",
      "",
    );
  }
  return rows.join("\n");
}
export function save(r) {
  const dir = folder(r.id);
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (const [file, text] of [
    ["report.json", JSON.stringify(r, null, 2)],
    ["report.md", report(r)],
  ]) {
    const path = join(dir, file);
    writeFileSync(path + ".tmp", text, { mode: 0o600 });
    renameSync(path + ".tmp", path);
  }
}
export function update(id, mutate) {
  const lock = join(folder(id), "report.lock");
  try {
    writeFileSync(lock, String(process.pid), { flag: "wx", mode: 0o600 });
  } catch (error) {
    if (error.code === "EEXIST") throw Error("กำลังบันทึกผลรอบนี้ กรุณาลองอีกครั้ง");
    throw error;
  }
  try {
    const r = read(id);
    if (mutate(r)?.then) throw Error("ต้องบันทึกผลแบบ synchronous");
    save(r);
    return r;
  } finally {
    unlinkSync(lock);
  }
}
function rounds() {
  return existsSync(base)
    ? readdirSync(base)
        .filter(
          (x) =>
            /^\d{8}-\d{6}-[a-f0-9]{6}$/.test(x) &&
            existsSync(join(folder(x), "report.json")),
        )
        .sort()
    : [];
}
export function read(id) {
  const selected = id || rounds().at(-1);
  if (!selected) throw Error("ยังไม่มีผลซ้อม ใช้ npm run uat -- start");
  return JSON.parse(
    readFileSync(join(folder(selected), "report.json"), "utf8"),
  );
}
