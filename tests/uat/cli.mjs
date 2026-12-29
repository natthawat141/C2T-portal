import { cards, actors, plan, select } from "./catalog.mjs";
import { overview, read, report, review, save } from "./queue.mjs";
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
  case "review": {
    const [round, id, result, ...reason] = args;
    const r = read(round);
    review(r, id, result, reason.join(" "));
    save(r);
    console.log(r.id, id, result);
    break;
  }
  case "start":
  case "pilot": {
    const piloting = cmd === "pilot";
    const queue = select(
      piloting ? ["Q03", "Q06", "Q07", "R14", "R15", "P19"] : args,
    );
    const { run } = await import("./runner.mjs");
    await run(queue, piloting ? (await import("./pilot.mjs")).pilot : null);
    break;
  }
  default:
    console.log(
      "npm run uat -- list | plan | start [Q03 ...] | pilot | progress | status [รอบ] | review <รอบ> <ใบงาน> pass|fail|blocked|gap <เหตุผล>",
    );
    if (cmd) process.exitCode = 1;
}
