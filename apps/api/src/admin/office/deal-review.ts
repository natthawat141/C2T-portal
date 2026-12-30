import type { HandoffReview, Need, OfficeAttachment } from "@c2t/types/office";
import { check, fresh, now, uid, type Ctx, type Facts } from "./facts.js";
import type { Input } from "./input.js";

// Keep manager comments outside MemberNeed. Both the member and the eventual
// BD see only the separately confirmed summary, never this conversation.
export function readReview(f: Facts, id: string) {
  return f.get<HandoffReview>("needReview", id);
}
export function finishReview(f: Facts, id: string) {
  const review = readReview(f, id);
  if (review && review.waitingFor !== "none")
    f.set<HandoffReview>("needReview", id, { ...review, waitingFor: "none" });
}

export function reviewNeed(
  c: Ctx,
  n: Need,
  rmGrantId: string | null,
  p: Input,
  file?: OfficeAttachment,
) {
  const { a, f } = c;
  const previous = readReview(f, n.id);
  const action = p.one("action", ["submit", "ask", "reply", "finish"]);
  fresh(!["withdrawn", "closed", "declined"].includes(n.status), "เรื่องนี้ปิดแล้ว");
  const manager = ["X", "L", "H"].includes(a.role);
  const rm = a.role === "R" && a.grant === rmGrantId;
  check(manager || rm);
  if (action === "submit") {
    check(rm);
    fresh(!previous || previous.waitingFor === "none", "มีเรื่องที่รอทีมพิจารณาอยู่แล้ว");
  } else if (action === "ask") {
    check(manager);
    fresh(
      !!rmGrantId && c.staff.some((s) => s.id === rmGrantId && s.role === "R"),
      "มอบหมาย RM ที่ดูแลสมาชิกก่อนสอบถาม",
    );
    fresh(previous?.waitingFor !== "rm", "ส่งคำถามถึง RM แล้ว");
  } else if (action === "reply") {
    check(rm);
    fresh(previous?.waitingFor === "rm", "ไม่พบคำถามที่รอคำตอบ");
  } else {
    check(manager);
    fresh(previous && previous.waitingFor !== "none", "ไม่มีเรื่องรอพิจารณา");
  }
  const text = p.text("text", action === "submit" ? 6000 : 1200);
  const message = { action, text, id: uid(), by: a.name, at: now(), file };
  // The internal title belongs to the review, never to the member's Need record.
  const internalTitle =
    action === "submit"
      ? Array.from(text.split(/\r?\n/)[0]!.trim()).slice(0, 120).join("")
      : previous?.internalTitle;
  if (action === "submit" && n.followUp)
    f.set<Need>("need", n.id, { ...n, followUp: false, due: undefined });
  f.set<HandoffReview>("needReview", n.id, {
    internalTitle,
    waitingFor:
      action === "ask" ? "rm" : action === "finish" ? "none" : "manager",
    messages: [...(previous?.messages ?? []), message],
  });
  return {
    id: n.id,
    message: {
      submit: "ส่งสรุปให้หัวหน้าทีมแล้ว",
      ask: "ส่งคำถามให้ RM แล้ว",
      reply: "ส่งคำตอบให้หัวหน้าทีมแล้ว",
      finish: "บันทึกผลการพิจารณาแล้ว",
    }[action],
  };
}
