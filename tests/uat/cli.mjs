import { cards, actors, plan, select } from "./catalog.mjs";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import {
  current,
  folder,
  overview,
  pending,
  read,
  remaining,
  report,
  review,
  update,
} from "./queue.mjs";

async function inspect(round, seconds) {
  if (!Number.isInteger(seconds) || seconds < 0 || seconds > 300)
    throw Error("ระบุเวลารอ 0 ถึง 300 วินาที");
  const until = Date.now() + seconds * 1000;
  let r = read(round);
  if (!r.supervised) throw Error("เลือกเฉพาะรอบที่ตรวจทีละใบ");
  while (current(r) && Date.now() < until) {
    await delay(1000);
    r = read(r.id);
  }
  const proof = pending(r);
  const card = proof ? r.queue.find((c) => c.id === proof.id) : current(r);
  return {
    round: r.id,
    state: proof ? "review" : card ? "testing" : "finished",
    total: r.queue.length,
    reviewed: r.entries.filter((e) => e.review).length,
    skipped: r.entries.filter((e) => e.result === "skipped").length,
    id: card?.id,
    actor: card && actors[card.actor],
    task: card?.task,
    expect: proof && card.expect,
    after: proof && card.after,
    gap: proof && card.gap,
    proof,
    screenshot: proof?.image && resolve(folder(r.id), proof.image),
    report: resolve(folder(r.id), "report.md"),
  };
}

const [cmd, ...args] = process.argv.slice(2);
switch (cmd) {
  case "plan":
    console.log(plan());
    break;
  case "list":
    for (const c of cards)
      console.log(
        c.id,
        c.flow,
        actors[c.actor],
        c.after ? "← " + c.after : "",
        c.task,
      );
    break;
  case "progress":
    console.log(overview());
    break;
  case "status":
    console.log(report(read(args[0])));
    break;
  case "wait":
  case "next": {
    if (cmd === "wait" && !args[0]) throw Error("ระบุรหัสรอบที่รอผล");
    const snapshot = await inspect(
      args[0],
      cmd === "wait" ? Number(args[1] ?? 45) : 0,
    );
    console.log(JSON.stringify(snapshot, null, 2));
    break;
  }
  case "review": {
    const [round, id, result, ...reason] = args;
    const r = update(round, (draft) =>
      review(draft, id, result, reason.join(" ")),
    );
    console.log(r.id, id, result);
    if (r.supervised) console.log("ใบงานถัดไป", current(r)?.id ?? "จบรอบแล้ว");
    break;
  }
  case "start":
  case "supervise":
  case "pilot": {
    const piloting = cmd === "pilot";
    const ids = piloting
      ? ["Q03", "Q06", "Q07", "R14", "R15", "P19", "R30"]
      : cmd !== "supervise" || args.length
        ? args
        : remaining();
    if (cmd === "supervise" && !ids.length) {
      console.log("ตรวจผ่านครบทุกใบแล้ว");
      break;
    }
    const queue = select(
      cmd === "supervise" && ids.length === 1 && ids[0] === "all"
        ? cards.map((c) => c.id)
        : ids,
    );
    const { run } = await import("./runner.mjs");
    await run(queue, piloting ? (await import("./pilot.mjs")).pilot : null, {
      supervised: cmd !== "start",
    });
    break;
  }
  default:
    console.log(
      "npm run uat -- list | plan | supervise [all | Q03 ...] | next [รอบ] | wait <รอบ> [วินาที] | start [Q03 ...] | pilot | progress | status [รอบ] | review <รอบ> <ใบงาน> pass|fail|blocked|gap <เหตุผล>",
    );
    if (cmd) process.exitCode = 1;
}
