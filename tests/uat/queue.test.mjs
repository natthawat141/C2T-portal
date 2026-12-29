import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { actors, cards, flows, select, plan } from "./catalog.mjs";
import {
  create,
  current,
  folder,
  note,
  overview,
  pending,
  read,
  record,
  remaining,
  report,
  review,
  save,
  update,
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
  assert.equal(pending(r), undefined);
  assert.equal(current(r).id, "Q02");
  assert.match(report(r), /รอตรวจ 1/);
});
test("supervision holds every submission until review, including the last card", () => {
  const r = create(select(["Q02"]), "test", { supervised: true });
  assert.equal(pending(r), undefined);
  assert.equal(current(r).id, "Q01");
  record(r, input("Q01"), { ...verified, review: { verdict: "pass" } });
  assert.equal(current(r), undefined);
  assert.equal(pending(r).id, "Q01");
  assert.throws(() => record(r, input("Q02"), verified));
  assert.throws(() => review(r, "Q02", "pass", "ยังไม่ถึงคิว"));
  assert.throws(() => review(r, "Q01", "pass", ""));
  assert.equal(pending(r).id, "Q01");
  review(r, "Q01", "pass", "ตรวจแล้ว");
  assert.equal(current(r).id, "Q02");
  record(r, input("Q02", "problem"), verified);
  assert.equal(current(r), undefined);
  assert.equal(pending(r).id, "Q02");
  assert.throws(() => review(r, "Q02", "pass", "ยังไม่ผ่าน"));
  assert.equal(pending(r).id, "Q02");
  review(r, "Q02", "fail", "ต้องแก้");
  assert.equal(pending(r), undefined);
  assert.equal(current(r), undefined);
  assert.throws(() => review(r, "Q02", "gap", "เปลี่ยนผล"));
});
test("a supervisor rejection skips the entire dependent chain after review only", () => {
  for (const verdict of ["fail", "blocked", "gap"]) {
    const r = create(select(["Q03", "Q04"]), "test", { supervised: true });
    record(
      r,
      input("Q01", verdict === "blocked" ? "blocked" : "observed"),
      verified,
    );
    assert.equal(r.entries.length, 1);
    assert.equal(current(r), undefined);
    review(r, "Q01", verdict, "หลักฐานไม่ครบ");
    assert.equal(current(r).id, "Q04");
    assert.deepEqual(
      r.entries.slice(1).map((e) => [e.id, e.result]),
      [
        ["Q02", "skipped"],
        ["Q03", "skipped"],
      ],
    );
    assert.throws(() => review(r, "Q03", "pass", "ข้าม"));
    record(r, input("Q04"), verified);
    assert.match(report(r), /รอตรวจ 1 · ข้าม 2/);
  }
});
test("rejecting one branch preserves its sibling and skips its later dependent", () => {
  const r = create(select(["Q05", "Q06", "Q07"]), "test", { supervised: true });
  for (const [id, verdict] of [
    ["Q04", "pass"],
    ["Q05", "fail"],
    ["Q06", "pass"],
  ]) {
    assert.equal(current(r).id, id);
    record(r, input(id), verified);
    review(r, id, verdict, "ตรวจแล้ว");
  }
  assert.equal(r.entries.at(-1).id, "Q07");
  assert.equal(r.entries.at(-1).result, "skipped");
  assert.equal(current(r), undefined);
  assert.equal(pending(r), undefined);
  assert.match(report(r), /รอตรวจ 0 · ข้าม 1/);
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
  const todo = remaining([first, second]);
  assert.equal(todo.length, cards.length - 1);
  assert(!todo.includes("Q01"));
  assert(todo.includes("Q02"));
  assert.equal(select(todo)[0].id, "Q01");
  record(second, input("Q01", "blocked"), verified);
  const result = overview([first, second]);
  assert.match(result, /รอตรวจ 1 · Q01/);
  assert.match(result, /ข้าม 1 · Q02/);
  assert.doesNotMatch(result, /ผ่าน 1 · Q01/);
  assert.deepEqual(
    remaining([first, second]),
    cards.map((c) => c.id),
  );
  review(second, "Q01", "blocked", "ยังติดเงื่อนไข");
  assert(remaining([first, second]).includes("Q01"));
});

test("update locks a round, preserves evidence on conflict and releases after failure", () => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "c2t-uat-"));
  try {
    process.chdir(dir);
    const r = create(select(["Q02"]), "test", { supervised: true });
    save(r);
    const submitted = update(r.id, (draft) => {
      record(draft, input("Q01"), { ...verified, image: "Q01.png" });
      assert.throws(() => update(r.id, () => {}), /กำลังบันทึก/);
    });
    assert.equal(pending(submitted).image, "Q01.png");
    assert.throws(
      () =>
        update(r.id, (draft) => {
          review(draft, "Q01", "fail", "ตรวจแล้ว");
          throw Error("หยุด");
        }),
      /หยุด/,
    );
    assert.deepEqual(read(r.id), submitted);
    const approved = update(r.id, (draft) =>
      review(draft, "Q01", "pass", "ตรวจแล้ว"),
    );
    assert.equal(current(approved).id, "Q02");
    assert.throws(() =>
      update(r.id, (draft) => record(draft, input("Q01"), verified)),
    );
    assert.deepEqual(read(r.id), approved);
    assert.equal(approved.entries[0].image, "Q01.png");
    assert(!remaining().includes("Q01"));
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
});

test("separate CLI reads the submitted evidence and releases only the next independent task", () => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), "c2t-review-"));
  const cli = fileURLToPath(new URL("./cli.mjs", import.meta.url));
  try {
    process.chdir(dir);
    const r = create(select(["Q03", "Q08"]), "test", { supervised: true });
    save(r);
    const invoke = (cmd, ...args) =>
      execFileSync(process.execPath, [cli, cmd, r.id, ...args], {
        encoding: "utf8",
      });
    assert.equal(JSON.parse(invoke("wait", "0")).state, "testing");
    update(r.id, (d) => record(d, input("Q01"), verified));
    const pendingReview = JSON.parse(invoke("wait", "1"));
    assert.equal(pendingReview.state, "review");
    assert.equal(pendingReview.expect, r.queue[0].expect);
    assert.equal(pendingReview.proof.note, input("Q01").note);
    invoke("review", "Q01", "fail", "ขาดหลักฐาน");
    const next = JSON.parse(invoke("next"));
    assert.equal(next.id, "Q08");
    assert.equal(next.skipped, 2);
    update(r.id, (d) => record(d, input("Q08", "blocked"), verified));
    assert.equal(JSON.parse(invoke("next")).state, "review");
    invoke("review", "Q08", "blocked", "ติดเงื่อนไข");
    assert.equal(JSON.parse(invoke("next")).state, "finished");
  } finally {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  }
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
