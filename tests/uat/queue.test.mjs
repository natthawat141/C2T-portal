import test from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { actors, cards, flows, select, plan } from "./catalog.mjs";
import {
  create,
  current,
  folder,
  note,
  overview,
  record,
  report,
  review,
} from "./queue.mjs";

test("short GUI cards have real source files, ordered dependencies and every process covered", () => {
  const ids = new Set();
  for (const c of cards) {
    assert.match(c.id, /^[A-Z]\d{2}$/);
    assert(!ids.has(c.id));
    assert(flows.has(c.flow) && actors[c.actor] && existsSync(c.source), c.id);
    assert(!c.after || ids.has(c.after), c.id);
    assert(
      c.task.length > 0 &&
        c.task.length <= 160 &&
        c.expect.length > 0 &&
        c.expect.length <= 160,
      c.id,
    );
    assert.match(
      c.start,
      c.actor.startsWith("c1-") ? /^\/[a-z/-]+$/ : /^[a-z]+$/,
    );
    ids.add(c.id);
  }
  for (const id of flows.keys())
    assert(
      cards.some((c) => c.flow === id),
      id,
    );
  assert(plan().includes("ขอเป็นเพื่อน"));
});
const input = (id, result = "observed") => ({
  id,
  result,
  ux: "ต้องเดา",
  note: "พบข้อความจำลอง",
});
const verified = { actorVerified: true, seconds: 42 };
test("a recipient includes only required work and cannot bypass actor or submit twice", () => {
  const r = create(select(["Q03", "Q01"]), "test");
  assert.deepEqual(
    r.queue.map((c) => c.id),
    ["Q01", "Q02", "Q03"],
  );
  assert.throws(() => select(["bad"]));
  assert.throws(() => record(r, input("Q01"), {}));
  assert.throws(() => record(r, input("Q02"), verified));
  record(r, input("Q01"), verified);
  assert.throws(() => record(r, input("Q01"), verified));
  assert.equal(current(r).id, "Q02");
  assert.match(report(r), /รอตรวจ 1/);
});
test("a blocked or failed handoff skips descendants only", () => {
  for (const status of ["problem", "blocked"]) {
    const r = create(select(["P12", "P05", "R03"]), "test");
    record(r, input("P01", status), verified);
    assert.equal(current(r).id, "R03");
    assert(r.entries.slice(1).every((e) => e.result === "skipped"));
    assert.throws(() => review(r, "P01", "pass", "ok"));
    assert.throws(() => review(r, "P02", "pass", "ok"));
  }
});
test("review requires a recorded result and accepted predecessor, never passes exploration", () => {
  const r = create(select(["Q02", "M07"]), "test");
  for (const c of r.queue) record(r, input(c.id), verified);
  assert.throws(() => review(r, "Q02", "pass", "ok"));
  review(r, "Q01", "pass", "ตรวจแล้ว");
  review(r, "Q02", "pass", "พบคำตอบ");
  assert.throws(() => review(r, "M07", "pass", "ok"));
  review(r, "M07", "gap", "ไม่มีปุ่ม");
  assert.throws(() => review(r, "Q01", "fail", "เปลี่ยนผล"));
  assert.match(report(r), /ตรวจผ่าน 2 จาก 3/);
});
test("progress uses last submission per task and keeps human acceptance separate", () => {
  const first = create(select(["Q01"]), "pilot");
  record(first, input("Q01"), verified);
  review(first, "Q01", "pass", "ครบ");
  const second = create(select(["Q02"]), "GUI");
  assert.match(overview([first, second]), /ผ่าน 1 · Q01/);
  record(second, input("Q01", "blocked"), verified);
  const result = overview([first, second]);
  assert.match(result, /รอตรวจ 1 · Q01/);
  assert.match(result, /ข้าม 1 · Q02/);
  assert.doesNotMatch(result, /ผ่าน 1 · Q01/);
});

test("reject sensitive notes and invalid run identifiers", () => {
  for (const x of [
    "",
    "http://test.invalid",
    "a@b.test",
    "0987654321",
    "123456",
    "X".repeat(43),
  ])
    assert.throws(() => note(x));
  assert.throws(() => folder("../../"));
});
