// These commands do not invalidate other open editors. Network writes
// and the shared handbook use their own revision or pending request.
const independent = new Set([
  "call.begin",
  "call.end",
  "chat.read",
  "chat.send",
  "conversation.open",
  "conversation.read",
  "conversation.send",
  "internal.create",
  "internal.group",
  "internal.move",
  "internal.read",
  "internal.send",
  "knowledge.publish",
  "network.archive",
  "network.central",
  "network.contribute",
  "network.gap",
  "network.import",
  "network.link",
  "network.log",
  "network.outcome",
  "network.reply",
  "network.request",
  "network.restore",
  "network.save",
  "room.mute",
  "room.read",
  "room.send",
]);

// Accept changes elsewhere in the cohort but invalidate stale editors
// after committing. The deal handlers still check the deal's own version.
const mergeable = new Set([
  "call.defer",
  "call.log",
  "case.reply",
  "deal.accept",
  "deal.income",
  "deal.more",
  "deal.return",
  "deal.transfer",
  "deal.work",
  "member.message",
  "member.note",
  "member.read",
  "member.respond",
  "member.rsvp",
  "poll.respond",
  "report.export",
  "room.appeal",
  "room.decide",
  "room.reply",
  "room.report",
  "task.accept",
  "task.assign",
  "task.cancel",
  "task.close",
  "task.defer",
  "task.move",
  "task.progress",
  "task.remind",
  "task.reopen",
  "task.return",
]);

export function commandRevision(action: string) {
  const editsPlan = action === "plan.save" || action === "plan.discard";
  const separate = independent.has(action);
  // Default to checking and advancing the revision for any new action.
  // Draft confirmation and task reconciliation add checks in the transaction.
  return {
    editsPlan,
    requiresCurrent: !separate && !mergeable.has(action),
    advances: !separate && !editsPlan,
  };
}
